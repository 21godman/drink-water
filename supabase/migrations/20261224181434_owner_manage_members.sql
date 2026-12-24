-- Lets the owner see the joined devices and remove a single one, for example a
-- lost phone, without resetting everybody through recover_owner_invite().
create function public.list_member_devices(requesting_user_id uuid)
returns table(
  member_id uuid,
  role text,
  joined_at timestamptz,
  reminders_enabled boolean,
  push_host text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.members as m
    where m.user_id = requesting_user_id
      and m.role = 'owner'
      and m.revoked_at is null
  ) then
    raise exception 'owner_required';
  end if;

  -- Only the push service host leaves the database, never the full endpoint.
  return query
    select m.user_id, m.role, m.joined_at, coalesce(p.enabled, false), s.host
    from public.members as m
    left join public.reminder_preferences as p on p.user_id = m.user_id
    left join lateral (
      select pg_catalog.split_part(ps.endpoint, '/', 3) as host
      from public.push_subscriptions as ps
      where ps.user_id = m.user_id and ps.disabled_at is null
      order by ps.updated_at desc
      limit 1
    ) as s on true
    where m.revoked_at is null
    order by m.joined_at, m.user_id;
end;
$$;

create function public.remove_member_device(
  requesting_user_id uuid,
  target_user_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.members as m
    where m.user_id = requesting_user_id
      and m.role = 'owner'
      and m.revoked_at is null
  ) then
    raise exception 'owner_required';
  end if;

  -- The owner cannot be removed here; clearing the app data does that.
  if not exists (
    select 1 from public.members as m
    where m.user_id = target_user_id
      and m.role = 'member'
      and m.revoked_at is null
  ) then
    raise exception 'member_not_found';
  end if;

  perform public.delete_member_cloud_data(target_user_id);
end;
$$;

revoke all on function public.list_member_devices(uuid),
  public.remove_member_device(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.list_member_devices(uuid),
  public.remove_member_device(uuid, uuid)
  to service_role;
