create or replace function apes_internal.can_manage_special_group_role(
  p_group_id uuid,
  p_target_user_id uuid,
  p_target_tier text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    p_target_tier in ('silver','red')
    and p_target_user_id is distinct from auth.uid()
    and exists (
      select 1 from public.community_group_members m
      where m.group_id=p_group_id and m.user_id=p_target_user_id
    )
    and not exists (
      select 1 from public.community_groups g
      where g.id=p_group_id and g.created_by=p_target_user_id
    )
    and (
      apes_internal.is_special_group_owner(p_group_id)
      or (
        apes_internal.special_group_tier(p_group_id,auth.uid())='silver'
        and p_target_tier='red'
      )
    );
$function$;