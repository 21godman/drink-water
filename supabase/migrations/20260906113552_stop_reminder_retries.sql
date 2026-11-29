-- Cron stays at */30; each slot gets at most one outbound send attempt.
alter table public.notification_deliveries add column send_started_at timestamptz;

-- Do not carry work from the previous retry policy into the new worker.
update public.notification_deliveries
set status = 'failed', locked_at = null, error_message = 'retry_policy_removed'
where status in ('pending', 'processing');

create or replace function public.upsert_reminder_preferences(
  preference_user_id uuid,
  preference_enabled boolean,
  preference_start time,
  preference_end time,
  preference_interval_minutes integer,
  preference_time_zone text
)
returns public.reminder_preferences
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  saved public.reminder_preferences;
begin
  if not private.is_active_member(preference_user_id) then
    raise exception 'active_member_required';
  end if;

  perform now() at time zone preference_time_zone;

  insert into public.reminder_preferences (
    user_id,
    enabled,
    start_time,
    end_time,
    interval_minutes,
    time_zone,
    next_reminder_at,
    updated_at
  )
  values (
    preference_user_id,
    preference_enabled,
    preference_start,
    preference_end,
    preference_interval_minutes,
    preference_time_zone,
    case
      when preference_enabled then public.next_reminder_after(
        preference_start,
        preference_end,
        preference_interval_minutes,
        preference_time_zone,
        now()
      )
      else null
    end,
    now()
  )
  on conflict (user_id) do update
  set enabled = excluded.enabled,
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      interval_minutes = excluded.interval_minutes,
      time_zone = excluded.time_zone,
      next_reminder_at = excluded.next_reminder_at,
      updated_at = now()
  returning * into saved;

  if not preference_enabled then
    update public.notification_deliveries
    set status = 'failed', locked_at = null, error_message = 'reminders_disabled'
    where user_id = preference_user_id
      and status in ('pending', 'processing')
      and send_started_at is null;
  end if;

  return saved;
end;
$$;

revoke all on function public.upsert_reminder_preferences(
  uuid, boolean, time, time, integer, text
) from public, anon, authenticated;
grant execute on function public.upsert_reminder_preferences(
  uuid, boolean, time, time, integer, text
) to service_role;

create or replace function public.disable_push_subscriptions(subscription_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.reminder_preferences
  set enabled = false,
      next_reminder_at = null,
      updated_at = now()
  where user_id = subscription_user_id;

  update public.push_subscriptions
  set disabled_at = now(),
      updated_at = now()
  where user_id = subscription_user_id
    and disabled_at is null;
  update public.notification_deliveries
  set status = 'failed', locked_at = null, error_message = 'subscription_disabled'
  where user_id = subscription_user_id
    and status in ('pending', 'processing')
    and send_started_at is null;
end;
$$;

revoke all on function public.disable_push_subscriptions(uuid)
  from public, anon, authenticated;
grant execute on function public.disable_push_subscriptions(uuid)
  to service_role;

create or replace function public.claim_due_deliveries(
  claim_time timestamptz default now(),
  claim_limit integer default 100
)
returns table(
  delivery_id bigint,
  endpoint text,
  p256dh text,
  auth text,
  attempt_count smallint,
  language text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  with due as (
    select preferences.user_id, preferences.next_reminder_at as scheduled_for
    from public.reminder_preferences preferences
    join public.members
      on members.user_id = preferences.user_id
      and members.revoked_at is null
    where preferences.enabled
      and preferences.next_reminder_at <= claim_time
    order by preferences.next_reminder_at
    for update of preferences skip locked
    limit claim_limit
  ),
  advanced as (
    update public.reminder_preferences preferences
    set next_reminder_at = public.next_reminder_after(
          preferences.start_time,
          preferences.end_time,
          preferences.interval_minutes,
          preferences.time_zone,
          greatest(claim_time, due.scheduled_for)
        ),
        updated_at = now()
    from due
    where preferences.user_id = due.user_id
    returning preferences.user_id, due.scheduled_for
  )
  insert into public.notification_deliveries (
    user_id,
    subscription_id,
    scheduled_for,
    next_attempt_at
  )
  select
    advanced.user_id,
    subscriptions.id,
    advanced.scheduled_for,
    claim_time
  from advanced
  join public.push_subscriptions subscriptions
    on subscriptions.user_id = advanced.user_id
    and subscriptions.disabled_at is null
  where advanced.scheduled_for >= claim_time - interval '2 minutes'
  on conflict (subscription_id, scheduled_for) do nothing;

  -- Acquire preference locks above before delivery locks below, matching the
  -- order used by disable/begin so concurrent calls do not invert lock order.
  -- End abandoned work; never return it to pending or send it again.
  update public.notification_deliveries d
  set status = 'failed', locked_at = null,
      error_message = case when d.attempt_count > 0 then 'attempt_not_retried'
                           else 'delivery_expired_or_disabled' end
  where (d.status = 'processing' and d.locked_at <= claim_time - interval '5 minutes')
     or (d.status = 'pending' and (
       d.attempt_count > 0
       or d.scheduled_for < claim_time - interval '2 minutes'
       or not exists (
         select 1 from public.reminder_preferences p
         join public.members m on m.user_id = p.user_id and m.revoked_at is null
         join public.push_subscriptions s on s.user_id = p.user_id and s.disabled_at is null
         where p.user_id = d.user_id and p.enabled and s.id = d.subscription_id
       )
     ));

  return query
  with candidates as (
    select deliveries.id
    from public.notification_deliveries deliveries
    join public.push_subscriptions active_subscriptions
      on active_subscriptions.id = deliveries.subscription_id
      and active_subscriptions.user_id = deliveries.user_id
      and active_subscriptions.disabled_at is null
    join public.reminder_preferences p on p.user_id = deliveries.user_id and p.enabled
    join public.members m on m.user_id = deliveries.user_id and m.revoked_at is null
    where deliveries.status = 'pending'
      and deliveries.attempt_count = 0
      and deliveries.next_attempt_at <= claim_time
      and deliveries.scheduled_for between claim_time - interval '2 minutes' and claim_time
    order by deliveries.created_at, deliveries.id
    for update of deliveries skip locked
    limit claim_limit
  ),
  claimed as (
    update public.notification_deliveries deliveries
    set status = 'processing',
        locked_at = claim_time,
        attempt_count = deliveries.attempt_count + 1
    from candidates
    where deliveries.id = candidates.id
    returning deliveries.*
  )
  select
    claimed.id,
    subscriptions.endpoint,
    subscriptions.p256dh,
    subscriptions.auth,
    claimed.attempt_count,
    subscriptions.language
  from claimed
  join public.push_subscriptions subscriptions
    on subscriptions.id = claimed.subscription_id
  where subscriptions.disabled_at is null;
end;
$$;

revoke all on function public.claim_due_deliveries(timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.claim_due_deliveries(timestamptz, integer)
  to service_role;

-- Called immediately before the outbound request. The marker makes this
-- transition one-shot even if the same claimed batch is accidentally replayed.
create function public.begin_notification_delivery(starting_delivery_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  eligible_user_id uuid;
  started_id bigint;
begin
  -- Serialize with disabling the preference, then lock the delivery below.
  select p.user_id into eligible_user_id
  from public.reminder_preferences p
  join public.notification_deliveries d on d.user_id = p.user_id
  join public.members m on m.user_id = p.user_id and m.revoked_at is null
  join public.push_subscriptions s on s.id = d.subscription_id
    and s.user_id = p.user_id and s.disabled_at is null
  where d.id = starting_delivery_id and p.enabled
  for update of p;

  if eligible_user_id is not null then
    update public.notification_deliveries
    set send_started_at = clock_timestamp()
    where id = starting_delivery_id
      and status = 'processing'
      and attempt_count = 1
      and send_started_at is null
      and scheduled_for between clock_timestamp() - interval '2 minutes' and clock_timestamp()
    returning id into started_id;
  end if;

  if started_id is null then
    update public.notification_deliveries
    set status = 'failed', locked_at = null, error_message = 'delivery_no_longer_eligible'
    where id = starting_delivery_id and status = 'processing' and send_started_at is null;
  end if;
  return started_id is not null;
end;
$$;

revoke all on function public.begin_notification_delivery(bigint) from public, anon, authenticated;
grant execute on function public.begin_notification_delivery(bigint) to service_role;

create or replace function public.finish_notification_delivery(
  finished_delivery_id bigint,
  delivery_success boolean,
  delivery_permanent_failure boolean,
  delivery_response_status integer default null,
  delivery_error_message text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  finished_subscription_id uuid;
begin
  update public.notification_deliveries
  set status = case when delivery_success then 'sent' else 'failed' end,
      sent_at = case when delivery_success then now() else null end,
      locked_at = null,
      response_status = delivery_response_status,
      error_message = case when delivery_success then null
                           else left(coalesce(delivery_error_message, 'send_failed'), 500) end
  where id = finished_delivery_id
    and status = 'processing'
    and (not delivery_success or send_started_at is not null)
  returning subscription_id into finished_subscription_id;

  if finished_subscription_id is not null and delivery_permanent_failure and not delivery_success then
    update public.push_subscriptions
    set disabled_at = now(), updated_at = now()
    where id = finished_subscription_id;
  end if;
end;
$$;

revoke all on function public.finish_notification_delivery(bigint, boolean, boolean, integer, text)
  from public, anon, authenticated;
grant execute on function public.finish_notification_delivery(bigint, boolean, boolean, integer, text)
  to service_role;
