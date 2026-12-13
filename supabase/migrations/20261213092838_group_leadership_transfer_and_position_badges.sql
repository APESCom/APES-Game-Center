alter table public.apes_special_group_roles
  add column if not exists badge_key text not null default 'group_red';

alter table public.apes_special_group_roles
  drop constraint if exists apes_special_group_roles_badge_key_check;
alter table public.apes_special_group_roles
  add constraint apes_special_group_roles_badge_key_check
  check (badge_key in (
    'group_silver','group_red','group_aso','group_chorb',
    'group_finance','group_kitchen','group_store'
  ));

create or replace function apes_internal.transfer_community_group_ownership(
  p_group_id uuid,
  p_successor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_current_owner uuid;
  v_group_name text;
begin
  if v_actor is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน';
  end if;
  if p_successor_user_id is null or p_successor_user_id = v_actor then
    raise exception 'กรุณาเลือกสมาชิกคนอื่นเพื่อรับช่วงต่อ';
  end if;

  select g.created_by, g.name
    into v_current_owner, v_group_name
  from public.community_groups g
  where g.id = p_group_id
  for update;

  if not found then
    raise exception 'ไม่พบกลุ่มนี้';
  end if;
  if v_current_owner <> v_actor then
    raise exception 'เฉพาะผู้นำกลุ่มปัจจุบันเท่านั้นที่ถ่ายโอนอำนาจได้';
  end if;
  if not exists (
    select 1 from public.community_group_members m
    where m.group_id = p_group_id and m.user_id = p_successor_user_id
  ) then
    raise exception 'ผู้รับช่วงต่อต้องเป็นสมาชิกกลุ่มก่อน';
  end if;

  delete from public.apes_special_group_roles r
  where r.group_id = p_group_id and r.user_id = p_successor_user_id;

  update public.community_groups
  set created_by = p_successor_user_id, updated_at = now()
  where id = p_group_id;

  update public.community_group_members
  set role = 'member'
  where group_id = p_group_id and user_id = v_actor;

  update public.community_group_members
  set role = 'owner'
  where group_id = p_group_id and user_id = p_successor_user_id;

  insert into public.apes_special_group_role_audit
    (group_id, target_user_id, action, crown_tier, position_title, actor_id)
  values
    (p_group_id, v_actor, 'transferred_out', 'gold', 'ผู้นำกลุ่ม', v_actor),
    (p_group_id, p_successor_user_id, 'transferred_in', 'gold', 'ผู้นำกลุ่ม', v_actor);

  return jsonb_build_object(
    'success', true,
    'group_id', p_group_id,
    'previous_owner_id', v_actor,
    'new_owner_id', p_successor_user_id,
    'message', 'ถ่ายโอนอำนาจเรียบร้อยแล้ว'
  );
end;
$function$;

revoke all on function apes_internal.transfer_community_group_ownership(uuid,uuid) from public, anon;
grant execute on function apes_internal.transfer_community_group_ownership(uuid,uuid) to authenticated;

create or replace function public.transfer_community_group_ownership(
  p_group_id uuid,
  p_successor_user_id uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select apes_internal.transfer_community_group_ownership(p_group_id, p_successor_user_id);
$function$;

revoke all on function public.transfer_community_group_ownership(uuid,uuid) from public, anon;
grant execute on function public.transfer_community_group_ownership(uuid,uuid) to authenticated;
