create or replace function public.get_my_sticker_creator_sales_summary()
returns table(
  sales_count bigint,
  gross_gold bigint,
  creator_earnings_gold bigint,
  latest_sale_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    count(*)::bigint,
    coalesce(sum(s.total_gold),0)::bigint,
    coalesce(sum(s.creator_share_gold),0)::bigint,
    max(s.created_at)
  from public.sticker_purchases s
  where s.creator_id = auth.uid()
    and s.status = 'paid';
$function$;

revoke all on function public.get_my_sticker_creator_sales_summary() from public, anon;
grant execute on function public.get_my_sticker_creator_sales_summary() to authenticated;
