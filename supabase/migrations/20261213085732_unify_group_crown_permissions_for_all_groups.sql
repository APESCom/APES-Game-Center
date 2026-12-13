-- Use one gold/silver/red hierarchy for normal and special community groups.
-- Keep the historical helper name so existing policies and RPCs remain compatible.
create or replace function apes_internal.special_group_tier(
  p_group_id uuid,
  p_user_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when exists (
      select 1
      from public.community_groups g
      where g.id = p_group_id and g.created_by = p_user_id
    ) then 'gold'
    else coalesce(
      (
        select r.crown_tier
        from public.apes_special_group_roles r
        where r.group_id = p_group_id and r.user_id = p_user_id
      ),
      (
        select case when m.role = 'moderator' then 'silver' end
        from public.community_group_members m
        where m.group_id = p_group_id and m.user_id = p_user_id
      )
    )
  end;
$function$;

-- Gold owners and silver executives are group managers for every group type.
-- Legacy moderators remain compatible as silver until their roles are migrated.
create or replace function apes_internal.is_community_group_manager(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and (
    apes_internal.special_group_tier(p_group_id, auth.uid()) in ('gold', 'silver')
    or exists (
      select 1
      from public.community_group_members m
      where m.group_id = p_group_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'moderator')
    )
  );
$function$;

-- A silver executive can remove a member, another silver executive, or a red
-- position holder from the group roster; only gold can remove the group owner.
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
    and apes_internal.is_community_group_manager(group_id)
  )
  or (
    user_id <> (select auth.uid())
    and role = 'moderator'
    and (
      apes_internal.is_community_group_owner(group_id)
      or apes_internal.special_group_tier(group_id, (select auth.uid())) = 'silver'
    )
  )
);
