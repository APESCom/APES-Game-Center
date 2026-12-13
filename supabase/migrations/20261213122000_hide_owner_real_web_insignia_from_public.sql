create or replace view public.apes_web_insignias
with (security_invoker = true)
as
select
  '619d5c69-c170-485b-917e-3fbdab96db39'::uuid as user_id,
  'web_owner'::text as role_key,
  null::uuid as assigned_by,
  '2026-12-10 00:00:00+00'::timestamptz as created_at
where (select auth.uid()) = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
union all
select
  apes_web_roles.user_id,
  apes_web_roles.role_key,
  apes_web_roles.assigned_by,
  apes_web_roles.created_at
from public.apes_web_roles;
