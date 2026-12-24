-- A push endpoint already registered by someone else can only move to another
-- member when the caller also holds its keys, which proves it is the same
-- browser (for example after the app data was cleared and a new invite used).
create or replace function public.register_push_subscription(
  subscription_user_id uuid,
  subscription_endpoint text,
  subscription_p256dh text,
  subscription_auth text,
  subscription_expiration_time bigint default null,
  subscription_language text default 'zh-TW'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  subscription_id uuid;
begin
  if not private.is_active_member(subscription_user_id) then
    raise exception 'active_member_required';
  end if;

  if subscription_language not in ('en', 'zh-TW', 'th') then
    raise exception 'invalid_notification_language';
  end if;

  -- Concurrent registrations by one member must not each miss the other's row.
  perform pg_advisory_xact_lock(hashtextextended(subscription_user_id::text, 0));

  insert into public.push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    expiration_time,
    language
  )
  values (
    subscription_user_id,
    subscription_endpoint,
    subscription_p256dh,
    subscription_auth,
    subscription_expiration_time,
    subscription_language
  )
  on conflict (endpoint) do update
  set user_id = excluded.user_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      expiration_time = excluded.expiration_time,
      language = excluded.language,
      disabled_at = null,
      updated_at = now()
  where push_subscriptions.user_id = excluded.user_id
     or (push_subscriptions.p256dh = excluded.p256dh
         and push_subscriptions.auth = excluded.auth)
  returning id into subscription_id;

  if subscription_id is null then
    raise exception 'push_endpoint_already_registered';
  end if;

  -- The new subscription always stays; keep the two most recent others.
  update public.push_subscriptions
  set disabled_at = now(),
      updated_at = now()
  where id in (
    select others.id
    from public.push_subscriptions others
    where others.user_id = subscription_user_id
      and others.disabled_at is null
      and others.id <> subscription_id
    order by others.updated_at desc, others.id
    offset 2
  );

  return subscription_id;
end;
$$;

revoke all on function public.register_push_subscription(
  uuid, text, text, text, bigint, text
) from public, anon, authenticated;
grant execute on function public.register_push_subscription(
  uuid, text, text, text, bigint, text
) to service_role;
