create or replace function public.get_active_apes_site_promotions()
returns table (
  id uuid,
  title text,
  description text,
  image_url text,
  target_url text,
  sort_order integer
)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.title, p.description, p.image_url, p.target_url, p.sort_order
  from public.apes_site_promotions p
  where p.is_active = true
    and (p.starts_at is null or p.starts_at <= now())
    and (p.ends_at is null or p.ends_at > now())
  order by p.sort_order asc, p.created_at desc
  limit 8;
$function$;
revoke all on function public.get_active_apes_site_promotions() from public;
grant execute on function public.get_active_apes_site_promotions() to anon, authenticated;
comment on function public.get_active_apes_site_promotions() is 'Returns only currently active public campaign fields; never exposes management metadata or user identifiers.';
