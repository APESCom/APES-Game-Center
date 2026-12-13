alter table public.apes_special_group_role_audit
  drop constraint if exists apes_special_group_role_audit_action_check;
alter table public.apes_special_group_role_audit
  add constraint apes_special_group_role_audit_action_check
  check (action in ('appointed','dismissed','transferred_out','transferred_in'));

alter table public.apes_special_group_role_audit
  drop constraint if exists apes_special_group_role_audit_crown_tier_check;
alter table public.apes_special_group_role_audit
  add constraint apes_special_group_role_audit_crown_tier_check
  check (crown_tier in ('gold','silver','red'));
