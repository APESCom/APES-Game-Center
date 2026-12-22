create or replace function public.apes_dragon_tiger_access()
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and (
   exists(select 1 from public.hidden_realm_passes p where p.user_id=auth.uid() and p.is_active=true)
   or apes_internal.is_hidden_realm_admin()
 )
$$;
revoke all on function public.apes_dragon_tiger_access() from public,anon;
