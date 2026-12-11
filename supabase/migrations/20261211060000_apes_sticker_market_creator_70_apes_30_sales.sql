-- APES Sticker Market: atomic 70/30 Gold settlement
-- Creator prices are multiples of 10 so the 70/30 split is exact in whole Gold.

alter table public.sticker_packs
  drop constraint if exists sticker_packs_creator_price_multiple_of_ten;
alter table public.sticker_packs
  add constraint sticker_packs_creator_price_multiple_of_ten
  check (source <> 'creator' or (price_gold >= 10 and mod(price_gold, 10) = 0));

alter table public.sticker_purchases
  add column if not exists creator_share_gold bigint,
  add column if not exists apes_share_gold bigint;

alter table public.sticker_purchases
  drop constraint if exists sticker_purchases_share_split_check;
alter table public.sticker_purchases
  add constraint sticker_purchases_share_split_check
  check (
    creator_share_gold is null and apes_share_gold is null
    or (
      creator_share_gold >= 0
      and apes_share_gold >= 0
      and creator_share_gold + apes_share_gold = total_gold
      and creator_share_gold * 10 = total_gold * 7
      and apes_share_gold * 10 = total_gold * 3
    )
  );

create unique index if not exists sticker_purchases_one_paid_per_pack
  on public.sticker_purchases (buyer_id, pack_id)
  where status = 'paid';

alter table public.coin_ledger
  drop constraint if exists coin_ledger_entry_type_check;
alter table public.coin_ledger
  add constraint coin_ledger_entry_type_check
  check (entry_type = any (array[
    'game_reward','purchase_credit','purchase_bonus','reward_redemption',
    'reward_refund','purchase_reversal','admin_adjustment','product_purchase',
    'p2p_transfer','coin_conversion','othello_stake','othello_refund',
    'othello_prize','tournament_prize','amath_duel_stake','amath_duel_refund',
    'amath_duel_prize','gold_buyback','crossword_duel_stake',
    'crossword_duel_refund','crossword_duel_prize','gold_buyback_hold',
    'gold_buyback_refund','pokdeng_real_stake','pokdeng_real_refund',
    'pokdeng_real_prize','hidden_realm_pass_fee',
    'sticker_market_purchase','sticker_market_sale'
  ]));

create or replace function public.purchase_creator_sticker_pack(
  p_pack_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_buyer uuid := auth.uid();
  v_pack public.sticker_packs%rowtype;
  v_existing public.sticker_purchases%rowtype;
  v_purchase public.sticker_purchases%rowtype;
  v_buyer_wallet public.wallets%rowtype;
  v_creator_wallet public.wallets%rowtype;
  v_creator_share bigint;
  v_apes_share bigint;
  v_group uuid := pg_catalog.gen_random_uuid();
begin
  if v_buyer is null then raise exception 'authentication_required'; end if;
  if p_pack_id is null or p_idempotency_key is null
     or pg_catalog.length(p_idempotency_key) < 12
     or pg_catalog.length(p_idempotency_key) > 128 then
    raise exception 'invalid_sticker_purchase_request';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_buyer::text || ':' || p_idempotency_key, 0)
  );

  select * into v_existing from public.sticker_purchases
  where buyer_id = v_buyer and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.pack_id <> p_pack_id then raise exception 'sticker_idempotency_key_conflict'; end if;
    return pg_catalog.jsonb_build_object(
      'ok',true,'purchase_id',v_existing.id,'pack_id',v_existing.pack_id,
      'total_gold',v_existing.total_gold,
      'creator_share_gold',coalesce(v_existing.creator_share_gold,0),
      'apes_share_gold',coalesce(v_existing.apes_share_gold,0),'reused',true
    );
  end if;

  select * into v_pack from public.sticker_packs
  where id = p_pack_id and source = 'creator' and status = 'approved'
  for update;
  if not found then raise exception 'sticker_pack_unavailable'; end if;
  if v_pack.creator_id is null or v_pack.creator_id = v_buyer then
    raise exception 'cannot_purchase_own_sticker_pack';
  end if;
  if v_pack.price_gold < 10 or mod(v_pack.price_gold,10) <> 0 then
    raise exception 'invalid_sticker_pack_price';
  end if;
  if not exists (
    select 1 from public.sticker_creator_applications a
    where a.user_id = v_pack.creator_id and a.status = 'approved'
  ) then raise exception 'sticker_creator_not_approved'; end if;
  if exists (
    select 1 from public.sticker_purchases s
    where s.buyer_id = v_buyer and s.pack_id = v_pack.id and s.status = 'paid'
  ) then raise exception 'sticker_already_owned'; end if;

  v_creator_share := (v_pack.price_gold * 70) / 100;
  v_apes_share := v_pack.price_gold - v_creator_share;

  perform w.user_id from public.wallets w
  where w.user_id in (v_buyer,v_pack.creator_id)
  order by w.user_id for update;

  select * into v_buyer_wallet from public.wallets where user_id = v_buyer;
  if not found then raise exception 'buyer_wallet_not_found'; end if;
  select * into v_creator_wallet from public.wallets where user_id = v_pack.creator_id;
  if not found then raise exception 'creator_wallet_not_found'; end if;
  if v_buyer_wallet.paid_balance < v_pack.price_gold then raise exception 'insufficient_gold'; end if;
  if not exists (select 1 from public.coin_treasury where id = 1) then
    raise exception 'coin_treasury_not_initialized';
  end if;

  insert into public.sticker_purchases(
    buyer_id,pack_id,creator_id,pack_title,unit_price_gold,total_gold,
    creator_share_gold,apes_share_gold,status,idempotency_key
  ) values (
    v_buyer,v_pack.id,v_pack.creator_id,v_pack.title,v_pack.price_gold,
    v_pack.price_gold,v_creator_share,v_apes_share,'paid',p_idempotency_key
  ) returning * into v_purchase;

  update public.wallets set paid_balance = paid_balance - v_pack.price_gold,
    balance = balance - v_pack.price_gold,updated_at = pg_catalog.clock_timestamp()
  where user_id = v_buyer;
  update public.wallets set paid_balance = paid_balance + v_creator_share,
    balance = balance + v_creator_share,updated_at = pg_catalog.clock_timestamp()
  where user_id = v_pack.creator_id;

  insert into public.coin_ledger(
    transaction_group_id,user_id,bucket,amount,entry_type,reference_type,
    reference_id,idempotency_key,description,metadata
  ) values
  (v_group,v_buyer,'paid',-v_pack.price_gold,'sticker_market_purchase',
   'sticker_purchase',v_purchase.id::text,p_idempotency_key||':buyer',
   'ซื้อชุดสติกเกอร์: '||v_pack.title,
   pg_catalog.jsonb_build_object('pack_id',v_pack.id,'creator_id',v_pack.creator_id)),
  (v_group,v_pack.creator_id,'paid',v_creator_share,'sticker_market_sale',
   'sticker_purchase',v_purchase.id::text,p_idempotency_key||':creator',
   'รายได้จากการขายสติกเกอร์: '||v_pack.title,
   pg_catalog.jsonb_build_object('pack_id',v_pack.id,'buyer_id',v_buyer,
     'gross_gold',v_pack.price_gold,'creator_percent',70));

  insert into public.coin_transactions(user_id,amount,transaction_type,description)
  values
  (v_buyer,-v_pack.price_gold,'sticker_market_purchase','ซื้อชุดสติกเกอร์: '||v_pack.title),
  (v_pack.creator_id,v_creator_share,'sticker_market_sale','รายได้ 70% จากชุดสติกเกอร์: '||v_pack.title);

  update public.coin_treasury set gold_balance = gold_balance + v_apes_share,
    updated_at = pg_catalog.clock_timestamp() where id = 1;

  insert into public.coin_treasury_ledger(
    amount_gold,entry_type,reference_type,reference_id,idempotency_key,
    description,metadata,source_category
  ) values (
    v_apes_share,'sticker_market_commission','sticker_purchase',v_purchase.id::text,
    p_idempotency_key||':apes','ส่วนแบ่ง APES 30% จากการขายสติกเกอร์: '||v_pack.title,
    pg_catalog.jsonb_build_object('purchase_id',v_purchase.id,'pack_id',v_pack.id,
      'buyer_id',v_buyer,'creator_id',v_pack.creator_id,'gross_gold',v_pack.price_gold,
      'creator_share_gold',v_creator_share,'apes_percent',30),
    'store_sales'
  );

  return pg_catalog.jsonb_build_object(
    'ok',true,'purchase_id',v_purchase.id,'pack_id',v_pack.id,
    'total_gold',v_pack.price_gold,'creator_share_gold',v_creator_share,
    'apes_share_gold',v_apes_share,
    'buyer_gold_balance',v_buyer_wallet.paid_balance-v_pack.price_gold,'reused',false
  );
end;
$function$;

revoke all on function public.purchase_creator_sticker_pack(uuid,text) from public, anon;
grant execute on function public.purchase_creator_sticker_pack(uuid,text) to authenticated;
