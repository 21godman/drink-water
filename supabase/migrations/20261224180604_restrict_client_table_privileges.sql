-- Supabase grants every privilege on new public tables by default. RLS already
-- blocks client writes; this removes the write privileges as well, so one wrong
-- policy cannot open them. Clients also have no use for their stored push keys.
revoke all on public.members, public.reminder_preferences, public.push_subscriptions
  from public, anon, authenticated;

grant select on public.members, public.reminder_preferences to authenticated;
grant select (endpoint, disabled_at) on public.push_subscriptions to authenticated;
