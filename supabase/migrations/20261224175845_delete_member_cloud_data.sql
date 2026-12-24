-- Clearing data in the app deletes the member's reminder data instead of only
-- disabling it. disable_push_subscriptions stays in place because the Edge
-- Function deployed before this migration still calls it.
create function public.delete_member_cloud_data(member_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- Same lock order as claim/begin (preferences, then deliveries), so clearing
  -- data while reminders are being sent does not deadlock.
  delete from public.reminder_preferences where user_id = member_user_id;
  delete from public.notification_deliveries where user_id = member_user_id;
  delete from public.push_subscriptions where user_id = member_user_id;
  -- invite_redemption_limits is kept on purpose: deleting it would let anyone
  -- reset their own limit on wrong invite codes.
  delete from public.members where user_id = member_user_id;
end;
$$;

revoke all on function public.delete_member_cloud_data(uuid)
  from public, anon, authenticated;
grant execute on function public.delete_member_cloud_data(uuid)
  to service_role;

create function private.prune_notification_deliveries()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.notification_deliveries
  where created_at < now() - interval '30 days';
$$;

revoke all on function private.prune_notification_deliveries()
  from public, anon, authenticated, service_role;

-- Daily, away from the reminder slots at minutes 0 and 30.
select cron.schedule(
  'drink-water-prune-deliveries',
  '17 19 * * *',
  'select private.prune_notification_deliveries()'
);
