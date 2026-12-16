
-- APES ONE website role foundation: preserve legacy rows, add scoped crown keys,
-- enforce owner + accepted-friend assignment in RLS, and audit role changes.
alter table public.apes_web_roles
  drop constraint if exists apes_web_roles_role_key_check;

alter table public.apes_web_roles
  add constraint apes_web_roles_role_key_check
  check (role_key = any (array[
    'executive',
    'web_auditor',
    'web_marketing',
    'web_accounting',
    'web_developer'
  ]::text[]));

drop policy if exists "Only APES owner can appoint executive or auditor roles" on public.apes_web_roles;
drop policy if exists "Only APES owner can change executive or auditor roles" on public.apes_web_roles;
drop policy if exists "Only APES owner can remove executive roles" on public.apes_web_roles;

create policy "APES owner appoints website crowns to accepted friends"
on public.apes_web_roles
for insert
to authenticated
with check (
  (select auth.uid()) = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
  and assigned_by = (select auth.uid())
  and user_id <> '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
  and role_key = any (array[
    'executive','web_auditor','web_marketing','web_accounting','web_developer'
  ]::text[])
  and exists (
    select 1
    from public.profile_friendships f
    where f.status = 'accepted'
      and (
        (f.user_low = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid and f.user_high = apes_web_roles.user_id)
        or
        (f.user_high = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid and f.user_low = apes_web_roles.user_id)
      )
  )
);

create policy "APES owner removes website crowns"
on public.apes_web_roles
for delete
to authenticated
using (
  (select auth.uid()) = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
  and user_id <> '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);

create table if not exists public.apes_web_role_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  target_user_id uuid not null,
  role_key text not null,
  action text not null check (action in ('assigned','removed')),
  created_at timestamptz not null default now()
);

alter table public.apes_web_role_audit enable row level security;
revoke all on public.apes_web_role_audit from anon, authenticated;
grant select on public.apes_web_role_audit to authenticated;
drop policy if exists "Only APES owner can read website role audit" on public.apes_web_role_audit;
create policy "Only APES owner can read website role audit"
on public.apes_web_role_audit
for select
to authenticated
using ((select auth.uid()) = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid);

create or replace function public.audit_apes_web_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    insert into public.apes_web_role_audit(actor_user_id,target_user_id,role_key,action)
    values (auth.uid(),new.user_id,new.role_key,'assigned');
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.apes_web_role_audit(actor_user_id,target_user_id,role_key,action)
    values (auth.uid(),old.user_id,old.role_key,'removed');
    return old;
  end if;
  return null;
end;
$function$;

revoke all on function public.audit_apes_web_role_change() from public, anon, authenticated;

drop trigger if exists apes_web_roles_audit_change on public.apes_web_roles;
create trigger apes_web_roles_audit_change
after insert or delete on public.apes_web_roles
for each row execute function public.audit_apes_web_role_change();
