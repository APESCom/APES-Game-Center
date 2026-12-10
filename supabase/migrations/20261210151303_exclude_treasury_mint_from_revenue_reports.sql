create or replace function public.owner_treasury_source_report(p_start_date date,p_end_date date,p_group_by text default 'day')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_summary jsonb; v_series jsonb; v_inflow numeric; v_outflow numeric; v_net numeric; v_minted numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.coin_admins a where a.user_id=auth.uid() and a.admin_role='owner') then
  raise exception 'owner_access_required';
 end if;
 if p_start_date is null or p_end_date is null or p_end_date<p_start_date or p_end_date-p_start_date>3660
  or p_group_by not in ('day','month','year') then raise exception 'invalid_report_range'; end if;
 with filtered as (
  select l.amount_gold,l.entry_type,l.source_category,pg_catalog.date_trunc(p_group_by,l.created_at at time zone 'Asia/Bangkok') period
  from public.coin_treasury_ledger l
  where l.created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
   and l.created_at < ((p_end_date+1)::timestamp at time zone 'Asia/Bangkok')
 )
 select coalesce(sum(amount_gold) filter(where amount_gold>0 and entry_type<>'treasury_mint'),0),
  coalesce(abs(sum(amount_gold) filter(where amount_gold<0)),0),coalesce(sum(amount_gold),0),
  coalesce(sum(amount_gold) filter(where entry_type='treasury_mint'),0)
 into v_inflow,v_outflow,v_net,v_minted from filtered;
 with categories(category,sort_order) as (
  values ('game_general'::text,1),('item_purchase'::text,2),('store_sales'::text,3),('hidden_realm'::text,4),('other'::text,5)
 ), totals as (
  select source_category,sum(amount_gold) amount_gold from public.coin_treasury_ledger
  where amount_gold>0 and entry_type<>'treasury_mint'
   and created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
   and created_at < ((p_end_date+1)::timestamp at time zone 'Asia/Bangkok')
  group by source_category
 )
 select coalesce(jsonb_agg(jsonb_build_object('source_category',c.category,'amount_gold',coalesce(t.amount_gold,0)) order by c.sort_order),'[]'::jsonb)
 into v_summary from categories c left join totals t on t.source_category=c.category;
 with grouped as (
  select pg_catalog.date_trunc(p_group_by,l.created_at at time zone 'Asia/Bangkok') period,
   l.source_category,sum(l.amount_gold) amount_gold
  from public.coin_treasury_ledger l
  where l.amount_gold>0 and l.entry_type<>'treasury_mint'
   and l.created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
   and l.created_at < ((p_end_date+1)::timestamp at time zone 'Asia/Bangkok')
  group by 1,2
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'period',case p_group_by when 'day' then to_char(period,'YYYY-MM-DD') when 'month' then to_char(period,'YYYY-MM') else to_char(period,'YYYY') end,
  'source_category',source_category,'amount_gold',amount_gold
 ) order by period,source_category),'[]'::jsonb)
 into v_series from grouped;
 return jsonb_build_object('start_date',p_start_date,'end_date',p_end_date,'group_by',p_group_by,
  'summary',coalesce(v_summary,'[]'::jsonb),'series',coalesce(v_series,'[]'::jsonb),
  'total_inflow_gold',v_inflow,'total_outflow_gold',v_outflow,'net_gold',v_net,'treasury_minted_gold',v_minted);
end;
$$;
