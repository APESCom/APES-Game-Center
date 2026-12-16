-- APES ONE website role workspaces: marketing promotions and aggregate-only accounting reports.
create table if not exists public.apes_site_promotions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  image_url text,
  target_url text,
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  created_by uuid not null references auth.users(id),
  updated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_site_promotions_valid_window check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists apes_site_promotions_active_order_idx
  on public.apes_site_promotions (is_active, sort_order, starts_at, ends_at);
alter table public.apes_site_promotions enable row level security;
revoke all on public.apes_site_promotions from anon, authenticated;
grant all on public.apes_site_promotions to service_role;

create or replace view public.apes_web_accounting_coin_summary
with (security_invoker = true) as
select
  (created_at at time zone 'Asia/Bangkok')::date as report_date,
  bucket,
  entry_type,
  count(*)::bigint as entries,
  coalesce(sum(amount), 0)::numeric(20,2) as net_amount,
  coalesce(sum(case when amount > 0 then amount else 0 end), 0)::numeric(20,2) as credit_amount,
  coalesce(sum(case when amount < 0 then -amount else 0 end), 0)::numeric(20,2) as debit_amount
from public.coin_ledger
group by 1, 2, 3;

create or replace view public.apes_web_accounting_treasury_summary
with (security_invoker = true) as
select
  (created_at at time zone 'Asia/Bangkok')::date as report_date,
  source_category,
  entry_type,
  count(*)::bigint as entries,
  coalesce(sum(amount_gold), 0)::numeric(20,2) as net_gold,
  coalesce(sum(amount_silver), 0)::numeric(20,2) as net_silver
from public.coin_treasury_ledger
group by 1, 2, 3;

create or replace view public.apes_web_accounting_topup_summary
with (security_invoker = true) as
select
  (created_at at time zone 'Asia/Bangkok')::date as report_date,
  status,
  count(*)::bigint as orders,
  coalesce(sum(amount_thb), 0)::numeric(20,2) as amount_thb,
  coalesce(sum(total_gold), 0)::numeric(20,2) as total_gold
from public.coin_topup_orders
group by 1, 2;

revoke all on public.apes_web_accounting_coin_summary from anon, authenticated;
revoke all on public.apes_web_accounting_treasury_summary from anon, authenticated;
revoke all on public.apes_web_accounting_topup_summary from anon, authenticated;
grant select on public.apes_web_accounting_coin_summary to service_role;
grant select on public.apes_web_accounting_treasury_summary to service_role;
grant select on public.apes_web_accounting_topup_summary to service_role;

comment on table public.apes_site_promotions is 'Website marketing campaigns. Managed only through the authenticated apes-admin Edge Function.';
comment on view public.apes_web_accounting_coin_summary is 'Aggregate-only accounting summary; excludes user identifiers and transaction-level details.';
comment on view public.apes_web_accounting_treasury_summary is 'Aggregate-only treasury summary; excludes user identifiers and transaction-level details.';
comment on view public.apes_web_accounting_topup_summary is 'Aggregate-only top-up summary; excludes user identifiers, slips and payment references.';
