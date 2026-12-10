-- Hidden Realm lifetime passes and single-treasury source accounting.
-- Depends on the existing APES core schema (wallets, coin_treasury, coin_ledger,
-- coin_treasury_ledger, profiles, member_private_details and APES Messenger).

create schema if not exists apes_internal;

alter table public.coin_treasury_ledger add column if not exists source_category text not null default 'other';
alter table public.coin_treasury_ledger drop constraint if exists coin_treasury_ledger_source_category_check;
alter table public.coin_treasury_ledger add constraint coin_treasury_ledger_source_category_check
  check (source_category in ('game_general','item_purchase','store_sales','hidden_realm','other'));
create index if not exists coin_treasury_ledger_source_created_at_idx
  on public.coin_treasury_ledger(source_category, created_at desc);

alter table public.coin_ledger drop constraint if exists coin_ledger_entry_type_check;
alter table public.coin_ledger add constraint coin_ledger_entry_type_check check (entry_type = any (array[
'game_reward','purchase_credit','purchase_bonus','reward_redemption','reward_refund','purchase_reversal',
'admin_adjustment','product_purchase','p2p_transfer','coin_conversion','othello_stake','othello_refund',
'othello_prize','tournament_prize','amath_duel_stake','amath_duel_refund','amath_duel_prize','gold_buyback',
'crossword_duel_stake','crossword_duel_refund','crossword_duel_prize','gold_buyback_hold','gold_buyback_refund',
'pokdeng_real_stake','pokdeng_real_refund','pokdeng_real_prize','hidden_realm_pass_fee'
]));

create table if not exists public.hidden_realm_admins (
 user_id uuid primary key references auth.users(id) on delete restrict,
 granted_by uuid references auth.users(id) on delete set null,
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
insert into public.hidden_realm_admins(user_id,granted_by,is_active)
select user_id,user_id,true from public.coin_admins where admin_role='owner'
on conflict(user_id) do update set is_active=true;

create table if not exists public.hidden_realm_access_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 conversation_id uuid not null references public.apes_conversations(id) on delete restrict,
 applicant_name text not null default 'สมาชิก APES',
 applicant_age integer,
 purpose text,
 status text not null default 'requested' check(status in ('requested','info_collected','terms_sent','approved','rejected')),
 terms_sent_at timestamptz,
 terms_acknowledged_at timestamptz,
 terms_acknowledged_by uuid references auth.users(id) on delete set null,
 approved_by uuid references auth.users(id) on delete set null,
 approved_at timestamptz,
 admin_note text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint hidden_realm_request_name_length check(char_length(applicant_name) between 2 and 120),
 constraint hidden_realm_request_age_range check(applicant_age is null or applicant_age between 0 and 120),
 constraint hidden_realm_request_purpose_length check(purpose is null or char_length(purpose)<=500)
);
create unique index if not exists hidden_realm_one_open_request_per_user
 on public.hidden_realm_access_requests(user_id)
 where status in ('requested','info_collected','terms_sent');
create index if not exists hidden_realm_requests_status_created_idx
 on public.hidden_realm_access_requests(status,created_at desc);

create table if not exists public.hidden_realm_passes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 request_id uuid not null unique references public.hidden_realm_access_requests(id) on delete restrict,
 fee_gold numeric(12,2) not null default 20 check(fee_gold=20),
 issued_by uuid not null references auth.users(id) on delete restrict,
 issued_at timestamptz not null default now(),
 is_active boolean not null default true
);

alter table public.hidden_realm_admins enable row level security;
alter table public.hidden_realm_access_requests enable row level security;
alter table public.hidden_realm_passes enable row level security;

create or replace function apes_internal.is_hidden_realm_admin()
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and exists(
  select 1 from public.hidden_realm_admins a where a.user_id=auth.uid() and a.is_active=true
 );
$$;
grant usage on schema apes_internal to authenticated;
grant execute on function apes_internal.is_hidden_realm_admin() to authenticated;

drop policy if exists "Members view own hidden realm requests or admins view all" on public.hidden_realm_access_requests;
create policy "Members view own hidden realm requests or admins view all"
on public.hidden_realm_access_requests for select to authenticated
using(user_id=(select auth.uid()) or apes_internal.is_hidden_realm_admin());

drop policy if exists "Members view own hidden realm pass or admins view all" on public.hidden_realm_passes;
create policy "Members view own hidden realm pass or admins view all"
on public.hidden_realm_passes for select to authenticated
using(user_id=(select auth.uid()) or apes_internal.is_hidden_realm_admin());

create or replace function apes_internal.set_treasury_source_category()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.source_category is null or new.source_category='other' then
  new.source_category:=case new.entry_type
   when 'pokdeng_room_fee' then 'game_general'
   when 'item_purchase' then 'item_purchase'
   when 'game_item_purchase' then 'item_purchase'
   when 'store_sale' then 'store_sales'
   when 'store_product_sale' then 'store_sales'
   when 'hidden_realm_pass_fee' then 'hidden_realm'
   else 'other'
  end;
 end if;
 return new;
end;
$$;
drop trigger if exists coin_treasury_source_category_before_insert on public.coin_treasury_ledger;
create trigger coin_treasury_source_category_before_insert before insert on public.coin_treasury_ledger
for each row execute function apes_internal.set_treasury_source_category();

create or replace function apes_internal.credit_store_purchase_to_treasury()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_treasury public.coin_treasury%rowtype;
begin
 if new.status<>'paid' then return new; end if;
 select * into v_treasury from public.coin_treasury where id=1 for update;
 if not found then raise exception 'treasury_not_initialized'; end if;
 update public.coin_treasury set gold_balance=gold_balance+new.total_gold,updated_at=pg_catalog.clock_timestamp() where id=1;
 insert into public.coin_treasury_ledger(amount_gold,entry_type,source_category,reference_type,reference_id,idempotency_key,description,metadata)
 values(new.total_gold,'store_sale','store_sales','store_purchase',new.id::text,'store-sale:'||new.id::text,
 'รายรับจากการขายสินค้า: '||new.product_title,
 pg_catalog.jsonb_build_object('user_id',new.user_id,'product_id',new.product_id,'quantity',new.quantity,
 'unit_price_gold',new.unit_price_gold,'store_purchase_id',new.id));
 return new;
end;
$$;
drop trigger if exists store_purchase_credit_treasury on public.store_purchases;
create trigger store_purchase_credit_treasury after insert on public.store_purchases
for each row execute function apes_internal.credit_store_purchase_to_treasury();

create or replace function public.create_hidden_realm_access_request()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_user_id uuid:=auth.uid(); v_birth_date date; v_age integer; v_admin_id uuid;
 v_conversation_id uuid; v_request public.hidden_realm_access_requests%rowtype; v_name text;
begin
 if v_user_id is null then raise exception 'authentication_required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text,884211));
 if exists(select 1 from public.hidden_realm_passes p where p.user_id=v_user_id and p.is_active=true) then
  return pg_catalog.jsonb_build_object('ok',true,'pass_granted',true);
 end if;
 select d.birth_date into v_birth_date from public.member_private_details d where d.user_id=v_user_id;
 if v_birth_date is null then raise exception 'birth_date_required'; end if;
 v_age:=extract(year from pg_catalog.age((pg_catalog.timezone('Asia/Bangkok',pg_catalog.clock_timestamp()))::date,v_birth_date))::integer;
 if v_age<35 then raise exception 'minimum_age_35_required'; end if;
 select * into v_request from public.hidden_realm_access_requests r
 where r.user_id=v_user_id and r.status in ('requested','info_collected','terms_sent')
 order by r.created_at desc limit 1;
 if found then
  return pg_catalog.jsonb_build_object('ok',true,'request_id',v_request.id,'conversation_id',v_request.conversation_id,'status',v_request.status,'reused',true);
 end if;
 select a.user_id into v_admin_id from public.hidden_realm_admins a where a.is_active=true order by a.created_at asc limit 1;
 if v_admin_id is null then raise exception 'hidden_realm_admin_not_configured'; end if;
 v_conversation_id:=public.apes_get_or_create_direct_conversation(v_admin_id);
 select coalesce(nullif(pg_catalog.btrim(p.display_name),''),nullif(p.username,''),'สมาชิก APES')
 into v_name from public.profiles p where p.id=v_user_id;
 v_name:=coalesce(v_name,'สมาชิก APES');
 insert into public.hidden_realm_access_requests(user_id,conversation_id,applicant_name,applicant_age,status)
 values(v_user_id,v_conversation_id,left(v_name,120),v_age,'requested') returning * into v_request;
 insert into public.apes_messages(conversation_id,sender_id,body)
 values(v_conversation_id,v_user_id,'สวัสดีครับ ผมต้องการขอบัตรผ่านเข้าแดนลับแล');
 return pg_catalog.jsonb_build_object('ok',true,'request_id',v_request.id,'conversation_id',v_conversation_id,'status',v_request.status,'reused',false);
end;
$$;

create or replace function public.update_hidden_realm_request_info(p_request_id uuid,p_applicant_name text,p_applicant_age integer,p_purpose text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_admin_id uuid:=auth.uid(); v_request public.hidden_realm_access_requests%rowtype;
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 if p_request_id is null or p_applicant_name is null
  or char_length(pg_catalog.btrim(p_applicant_name)) not between 2 and 120
  or p_applicant_age is null or p_applicant_age<35 or p_applicant_age>120
  or p_purpose is null or char_length(pg_catalog.btrim(p_purpose)) not between 2 and 500 then
  raise exception 'invalid_hidden_realm_applicant_info';
 end if;
 select * into v_request from public.hidden_realm_access_requests where id=p_request_id for update;
 if not found then raise exception 'hidden_realm_request_not_found'; end if;
 if v_request.status not in ('requested','info_collected') then raise exception 'hidden_realm_request_not_editable'; end if;
 update public.hidden_realm_access_requests set applicant_name=pg_catalog.btrim(p_applicant_name),
  applicant_age=p_applicant_age,purpose=pg_catalog.btrim(p_purpose),status='info_collected',
  updated_at=pg_catalog.clock_timestamp() where id=p_request_id;
 return pg_catalog.jsonb_build_object('ok',true,'request_id',p_request_id,'status','info_collected');
end;
$$;

create or replace function public.send_hidden_realm_terms(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_admin_id uuid:=auth.uid(); v_request public.hidden_realm_access_requests%rowtype;
 v_terms text:=
 '🌌 ยินดีต้อนรับสู่แดนลับแล' || E'\n\n' ||
 'แดนลับแลสร้างขึ้นเพื่อความบันเทิงและการพักผ่อนหย่อนใจ เราเก็บเพียงค่าเช่าสถานที่ตามระยะเวลาการใช้งานเท่านั้น' || E'\n\n' ||
 'เราไม่มีการเก็บเงินเดิมพันของผู้เล่น เงินเดิมพันเป็นเรื่องระหว่างเพื่อนร่วมวง เมื่อเลิกเล่นแล้ว ผู้เล่นตกลงคืนหรือแบ่งปันเงินให้กันเองตามความสมัครใจ' || E'\n\n' ||
 'เราเน้นความสนุก คลายเครียด และมิตรภาพ อย่าเล่นจนเพื่อนหมดตัว หากได้มากกว่าเพื่อนก็แบ่งปันคืนให้เพื่อนบ้าง เพื่อให้ทุกคนมีความสุข' || E'\n\n' ||
 'กรุณาอ่านและทำความเข้าใจ หากเข้าใจแล้วโปรดตอบกลับแอดมินว่า “อ่านและเข้าใจแล้ว”';
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select * into v_request from public.hidden_realm_access_requests where id=p_request_id for update;
 if not found then raise exception 'hidden_realm_request_not_found'; end if;
 if v_request.status='terms_sent' then return pg_catalog.jsonb_build_object('ok',true,'status','terms_sent','reused',true); end if;
 if v_request.status<>'info_collected' or v_request.applicant_age<35 or v_request.purpose is null or char_length(v_request.purpose)<2 then
  raise exception 'hidden_realm_applicant_info_incomplete';
 end if;
 insert into public.apes_messages(conversation_id,sender_id,body) values(v_request.conversation_id,v_admin_id,v_terms);
 update public.hidden_realm_access_requests set status='terms_sent',terms_sent_at=pg_catalog.clock_timestamp(),
  updated_at=pg_catalog.clock_timestamp() where id=p_request_id;
 return pg_catalog.jsonb_build_object('ok',true,'status','terms_sent','reused',false);
end;
$$;

create or replace function public.issue_hidden_realm_pass(p_request_id uuid,p_confirmed_read boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_admin_id uuid:=auth.uid(); v_request public.hidden_realm_access_requests%rowtype;
 v_existing public.hidden_realm_passes%rowtype; v_birth_date date; v_actual_age integer;
 v_wallet public.wallets%rowtype; v_treasury public.coin_treasury%rowtype;
 v_pass_id uuid; v_wallet_balance numeric; v_treasury_balance numeric; v_key text;
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select * into v_request from public.hidden_realm_access_requests where id=p_request_id for update;
 if not found then raise exception 'hidden_realm_request_not_found'; end if;
 select * into v_existing from public.hidden_realm_passes where user_id=v_request.user_id for update;
 if found then
  if not v_existing.is_active then update public.hidden_realm_passes set is_active=true where id=v_existing.id; end if;
  update public.hidden_realm_access_requests set status='approved',approved_by=v_admin_id,
   approved_at=coalesce(approved_at,pg_catalog.clock_timestamp()),terms_acknowledged_by=v_admin_id,
   terms_acknowledged_at=coalesce(terms_acknowledged_at,pg_catalog.clock_timestamp()),updated_at=pg_catalog.clock_timestamp()
   where id=p_request_id;
  return pg_catalog.jsonb_build_object('ok',true,'already_issued',true,'pass_id',v_existing.id,'fee_gold',0);
 end if;
 if v_request.status<>'terms_sent' or coalesce(p_confirmed_read,false) is not true then raise exception 'terms_acknowledgement_required'; end if;
 if v_request.applicant_name is null or v_request.applicant_age is null or v_request.applicant_age<35
  or v_request.purpose is null or char_length(v_request.purpose)<2 then raise exception 'hidden_realm_applicant_info_incomplete'; end if;
 select d.birth_date into v_birth_date from public.member_private_details d where d.user_id=v_request.user_id;
 if v_birth_date is null then raise exception 'birth_date_required'; end if;
 v_actual_age:=extract(year from pg_catalog.age((pg_catalog.timezone('Asia/Bangkok',pg_catalog.clock_timestamp()))::date,v_birth_date))::integer;
 if v_actual_age<35 then raise exception 'minimum_age_35_required'; end if;
 select * into v_wallet from public.wallets where user_id=v_request.user_id for update;
 if not found then raise exception 'wallet_not_found'; end if;
 if v_wallet.paid_balance<20 then raise exception 'insufficient_gold'; end if;
 select * into v_treasury from public.coin_treasury where id=1 for update;
 if not found then raise exception 'treasury_not_initialized'; end if;
 v_key:='hidden-realm-pass:'||p_request_id::text;
 update public.wallets set paid_balance=paid_balance-20,balance=balance-20,updated_at=pg_catalog.clock_timestamp()
 where user_id=v_request.user_id;
 insert into public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
 values(p_request_id,v_request.user_id,'paid',-20,'hidden_realm_pass_fee','hidden_realm_access_request',p_request_id::text,
  v_key||':member-debit','ค่าธรรมเนียมบัตรผ่านแดนลับแลตลอดชีพ',
  pg_catalog.jsonb_build_object('request_id',p_request_id,'admin_user_id',v_admin_id,'fee_gold',20));
 update public.coin_treasury set gold_balance=gold_balance+20,updated_at=pg_catalog.clock_timestamp()
 where id=1 returning gold_balance into v_treasury_balance;
 insert into public.coin_treasury_ledger(amount_gold,entry_type,source_category,reference_type,reference_id,idempotency_key,description,metadata)
 values(20,'hidden_realm_pass_fee','hidden_realm','hidden_realm_access_request',p_request_id::text,v_key||':treasury-credit',
  'ค่าธรรมเนียมออกบัตรผ่านแดนลับแล',
  pg_catalog.jsonb_build_object('request_id',p_request_id,'user_id',v_request.user_id,'admin_user_id',v_admin_id,
   'applicant_name',v_request.applicant_name,'applicant_age',v_request.applicant_age,'purpose',v_request.purpose));
 insert into public.hidden_realm_passes(user_id,request_id,fee_gold,issued_by)
 values(v_request.user_id,p_request_id,20,v_admin_id) returning id into v_pass_id;
 update public.hidden_realm_access_requests set status='approved',terms_acknowledged_at=pg_catalog.clock_timestamp(),
  terms_acknowledged_by=v_admin_id,approved_by=v_admin_id,approved_at=pg_catalog.clock_timestamp(),
  updated_at=pg_catalog.clock_timestamp() where id=p_request_id;
 insert into public.coin_admin_audit_logs(actor_user_id,action,target_type,target_id,details)
 values(v_admin_id,'hidden_realm_pass_issued','hidden_realm_access_request',p_request_id::text,
  pg_catalog.jsonb_build_object('user_id',v_request.user_id,'pass_id',v_pass_id,'fee_gold',20));
 select paid_balance into v_wallet_balance from public.wallets where user_id=v_request.user_id;
 return pg_catalog.jsonb_build_object('ok',true,'already_issued',false,'pass_id',v_pass_id,'fee_gold',20,
  'wallet_balance',v_wallet_balance,'treasury_balance',v_treasury_balance);
end;
$$;

create or replace function public.reject_hidden_realm_request(p_request_id uuid,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_admin_id uuid:=auth.uid();
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 update public.hidden_realm_access_requests set status='rejected',admin_note=left(coalesce(p_admin_note,''),500),
  updated_at=pg_catalog.clock_timestamp()
 where id=p_request_id and status in ('requested','info_collected','terms_sent');
 if not found then raise exception 'hidden_realm_request_not_found_or_closed'; end if;
 return pg_catalog.jsonb_build_object('ok',true,'status','rejected');
end;
$$;

create or replace function public.owner_treasury_source_report(p_start_date date,p_end_date date,p_group_by text default 'day')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_summary jsonb; v_series jsonb; v_inflow numeric; v_outflow numeric; v_net numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.coin_admins a where a.user_id=auth.uid() and a.admin_role='owner') then
  raise exception 'owner_access_required';
 end if;
 if p_start_date is null or p_end_date is null or p_end_date<p_start_date or p_end_date-p_start_date>3660
  or p_group_by not in ('day','month','year') then raise exception 'invalid_report_range'; end if;
 with filtered as (
  select l.amount_gold,l.source_category,pg_catalog.date_trunc(p_group_by,l.created_at at time zone 'Asia/Bangkok') period
  from public.coin_treasury_ledger l
  where l.created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
   and l.created_at < ((p_end_date+1)::timestamp at time zone 'Asia/Bangkok')
 )
 select coalesce(sum(amount_gold) filter(where amount_gold>0),0),
  coalesce(abs(sum(amount_gold) filter(where amount_gold<0)),0),coalesce(sum(amount_gold),0)
 into v_inflow,v_outflow,v_net from filtered;
 with categories(category,sort_order) as (
  values ('game_general'::text,1),('item_purchase'::text,2),('store_sales'::text,3),('hidden_realm'::text,4),('other'::text,5)
 ), totals as (
  select source_category,sum(amount_gold) amount_gold from public.coin_treasury_ledger
  where amount_gold>0 and created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
   and created_at < ((p_end_date+1)::timestamp at time zone 'Asia/Bangkok')
  group by source_category
 )
 select coalesce(jsonb_agg(jsonb_build_object('source_category',c.category,'amount_gold',coalesce(t.amount_gold,0)) order by c.sort_order),'[]'::jsonb)
 into v_summary from categories c left join totals t on t.source_category=c.category;
 with grouped as (
  select pg_catalog.date_trunc(p_group_by,l.created_at at time zone 'Asia/Bangkok') period,
   l.source_category,sum(l.amount_gold) amount_gold
  from public.coin_treasury_ledger l
  where l.amount_gold>0 and l.created_at >= (p_start_date::timestamp at time zone 'Asia/Bangkok')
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
  'total_inflow_gold',v_inflow,'total_outflow_gold',v_outflow,'net_gold',v_net);
end;
$$;

revoke all on function public.create_hidden_realm_access_request() from public,anon;
revoke all on function public.update_hidden_realm_request_info(uuid,text,integer,text) from public,anon;
revoke all on function public.send_hidden_realm_terms(uuid) from public,anon;
revoke all on function public.issue_hidden_realm_pass(uuid,boolean) from public,anon;
revoke all on function public.reject_hidden_realm_request(uuid,text) from public,anon;
revoke all on function public.owner_treasury_source_report(date,date,text) from public,anon;
grant execute on function public.create_hidden_realm_access_request() to authenticated;
grant execute on function public.update_hidden_realm_request_info(uuid,text,integer,text) to authenticated;
grant execute on function public.send_hidden_realm_terms(uuid) to authenticated;
grant execute on function public.issue_hidden_realm_pass(uuid,boolean) to authenticated;
grant execute on function public.reject_hidden_realm_request(uuid,text) to authenticated;
grant execute on function public.owner_treasury_source_report(date,date,text) to authenticated;
