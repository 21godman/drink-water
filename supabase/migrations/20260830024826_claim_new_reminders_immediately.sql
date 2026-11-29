create or replace function public.claim_due_deliveries(
  claim_time timestamptz default now(),
  claim_limit integer default 100
)
returns table(
  delivery_id bigint,
  endpoint text,
  p256dh text,
  auth text,
  attempt_count smallint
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

  return query
  with candidates as (
    select deliveries.id
    from public.notification_deliveries deliveries
    join public.push_subscriptions active_subscriptions
      on active_subscriptions.id = deliveries.subscription_id
      and active_subscriptions.disabled_at is null
    where (
      deliveries.status = 'pending'
      and deliveries.next_attempt_at <= claim_time
    ) or (
      deliveries.status = 'processing'
      and deliveries.locked_at <= claim_time - interval '5 minutes'
    )
    order by deliveries.created_at
    for update skip locked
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
    claimed.attempt_count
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
