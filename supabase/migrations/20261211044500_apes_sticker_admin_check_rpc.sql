create or replace function public.is_sticker_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select apes_internal.is_coin_admin();
$$;
revoke all on function public.is_sticker_admin() from public, anon;
grant execute on function public.is_sticker_admin() to authenticated;
