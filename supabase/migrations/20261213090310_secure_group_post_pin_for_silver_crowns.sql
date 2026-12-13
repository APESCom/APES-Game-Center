create or replace function apes_internal.set_group_post_pinned(
  p_post_id uuid,
  p_pinned boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  select p.group_id into v_group_id
  from public.community_group_posts p
  where p.id = p_post_id;

  if v_group_id is null then
    raise exception 'group_post_not_found';
  end if;

  if not (
    apes_internal.is_community_group_manager(v_group_id)
    or apes_internal.special_group_tier(v_group_id, auth.uid()) = 'silver'
  ) then
    raise exception 'not_authorized_to_pin_group_posts';
  end if;

  update public.community_group_posts
  set is_pinned = coalesce(p_pinned, false)
  where id = p_post_id;

  if not found then
    raise exception 'group_post_not_found';
  end if;
end;
$function$;

revoke all on function apes_internal.set_group_post_pinned(uuid, boolean)
  from public, anon, authenticated;
grant execute on function apes_internal.set_group_post_pinned(uuid, boolean)
  to authenticated;

create or replace function public.set_community_group_post_pinned(
  p_post_id uuid,
  p_pinned boolean
)
returns void
language plpgsql
set search_path = ''
as $function$
begin
  perform apes_internal.set_group_post_pinned(p_post_id, p_pinned);
end;
$function$;

revoke all on function public.set_community_group_post_pinned(uuid, boolean)
  from public, anon;
grant execute on function public.set_community_group_post_pinned(uuid, boolean)
  to authenticated;
