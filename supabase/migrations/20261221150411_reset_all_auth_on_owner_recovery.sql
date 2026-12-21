-- Owner recovery performs a full authorization reset:
-- disables all reminders and push subscriptions, cancels unsent deliveries,
-- revokes all active members (owner and regular members), deletes all old
-- invite codes, and issues one new 24-hour single-use owner invite code.
create or replace function private.recover_owner_invite()
returns table(code text, expires_at timestamptz)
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
  where enabled is true
     or next_reminder_at is not null;

  update public.push_subscriptions
  set disabled_at = now(),
      updated_at = now()
  where disabled_at is null;

  update public.notification_deliveries
  set status = 'failed',
      locked_at = null,
      error_message = 'owner_recovered'
  where status in ('pending', 'processing')
    and send_started_at is null;

  update public.members
  set revoked_at = now()
  where revoked_at is null;

  delete from public.invite_codes;

  return query select * from private.insert_invite('owner', null);
end;
$$;

revoke all on function private.recover_owner_invite()
  from public, anon, authenticated, service_role;
