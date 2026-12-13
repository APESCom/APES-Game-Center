-- Keep removal of a group membership distinct from removal of a crown appointment.
-- Legacy moderators retain their historical member-management permission.
create or replace function apes_internal.is_legacy_community_group_moderator(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and exists (
    select 1
    from public.community_group_members m
    where m.group_id = p_group_id
      and m.user_id = auth.uid()
      and m.role = 'moderator'
  );
$function$;

drop policy if exists "Members and group managers can remove memberships"
  on public.community_group_members;

create policy "Members and group managers can remove memberships"
on public.community_group_members
for delete
to authenticated
using (
  (user_id = (select auth.uid()) and role = 'member')
  or (
    user_id <> (select auth.uid())
    and role = 'member'
    and (
      apes_internal.is_community_group_owner(group_id)
      or apes_internal.is_legacy_community_group_moderator(group_id)
    )
  )
  or (
    user_id <> (select auth.uid())
    and role = 'moderator'
    and apes_internal.is_community_group_owner(group_id)
  )
);
