-- Keep the original content-management boundary: gold owners and legacy
-- moderators are general group managers. Silver crown holders manage crowns,
-- and receive the separately permitted pin action only.
create or replace function apes_internal.is_community_group_manager(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and (
    exists (
      select 1
      from public.community_groups g
      where g.id = p_group_id and g.created_by = auth.uid()
    )
    or exists (
      select 1
      from public.community_group_members m
      where m.group_id = p_group_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'moderator')
    )
  );
$function$;

create or replace function public.set_community_group_post_pinned(
  p_post_id uuid,
  p_pinned boolean
)
returns void
language plpgsql
set search_path = ''
as $function$
declare
  v_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  select group_id into v_group_id
  from public.community_group_posts
  where id = p_post_id;

  if v_group_id is null
     or not (
       apes_internal.is_community_group_manager(v_group_id)
       or apes_internal.special_group_tier(v_group_id, auth.uid()) = 'silver'
     ) then
    raise exception 'not_authorized_to_pin_group_posts';
  end if;

  update public.community_group_posts
  set is_pinned = coalesce(p_pinned, false)
  where id = p_post_id;
end;
$function$;
