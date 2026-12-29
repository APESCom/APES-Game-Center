-- Enable member-to-member transfers for paid Gold while keeping promo/legacy
-- balances non-transferable. Gold is integer-valued and capped at 1,000 per transfer.

alter table public.coin_transfers
  drop constraint if exists coin_transfers_peer_transfer_silver_only;

alter table public.world_chat_messages
  drop constraint if exists world_chat_help_requests_silver_only;

create or replace function public.transfer_member_coins(
  p_sender_user_id uuid,
  p_recipient_username text,
  p_coin_bucket text,
  p_amount bigint,
  p_note text,
  p_idempotency_key text,
  p_request_message_id uuid default null
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_recipient_user_id uuid;
  v_sender_wallet public.wallets%rowtype;
  v_recipient_wallet public.wallets%rowtype;
  v_request public.world_chat_messages%rowtype;
  v_existing public.coin_transfers%rowtype;
  v_transfer public.coin_transfers%rowtype;
  v_sender_name text;
  v_recipient_name text;
  v_currency_label text;
  v_message text;
  v_recent_count integer;
  v_group uuid := pg_catalog.gen_random_uuid();
  v_username text;
begin
  if p_sender_user_id is null
     or p_coin_bucket is null
     or p_coin_bucket not in ('earned','paid')
     or p_amount is null or p_amount < 1
     or (p_coin_bucket = 'earned' and p_amount > 100000)
     or (p_coin_bucket = 'paid' and p_amount > 1000)
     or p_idempotency_key is null
     or pg_catalog.length(p_idempotency_key) < 12
     or pg_catalog.length(p_idempotency_key) > 128 then
    raise exception 'invalid_transfer_request';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_sender_user_id::text || ':' || p_idempotency_key, 0)
  );

  if p_request_message_id is not null then
    select * into v_request
    from public.world_chat_messages
    where id = p_request_message_id
      and message_type = 'help_request'
    for update;
    if not found then raise exception 'request_not_open'; end if;
    v_recipient_user_id := v_request.user_id;
  else
    v_username := pg_catalog.lower(
      pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_recipient_username,'')), '^@', '')
    );
    if v_username !~ '^[a-z0-9_]{3,20}$' then
      raise exception 'invalid_recipient_username';
    end if;
    select id into v_recipient_user_id
    from public.profiles
    where pg_catalog.lower(username) = v_username
    limit 1;
    if v_recipient_user_id is null then raise exception 'recipient_not_found'; end if;
  end if;

  if v_recipient_user_id = p_sender_user_id then
    raise exception 'self_transfer_not_allowed';
  end if;

  select * into v_existing
  from public.coin_transfers
  where sender_user_id = p_sender_user_id and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.recipient_user_id is distinct from v_recipient_user_id
       or v_existing.coin_bucket is distinct from p_coin_bucket
       or v_existing.amount is distinct from p_amount
       or v_existing.request_message_id is distinct from p_request_message_id then
      raise exception 'idempotency_key_conflict';
    end if;
    return pg_catalog.jsonb_build_object(
      'ok',true,'transfer_id',v_existing.id,'recipient_user_id',v_existing.recipient_user_id,
      'coin_bucket',v_existing.coin_bucket,'amount',v_existing.amount,'reused',true
    );
  end if;

  select count(*)::integer into v_recent_count
  from public.coin_transfers
  where sender_user_id = p_sender_user_id
    and created_at >= pg_catalog.clock_timestamp() - interval '1 minute';
  if v_recent_count >= 10 then raise exception 'transfer_rate_limited'; end if;

  if p_request_message_id is not null then
    if v_request.request_status <> 'open' then
      raise exception 'request_not_open';
    end if;
    if v_request.coin_bucket <> p_coin_bucket then
      raise exception 'request_bucket_mismatch';
    end if;
    if p_amount > (v_request.coin_amount - v_request.amount_received) then
      raise exception 'amount_exceeds_request';
    end if;
  end if;

  perform w.user_id
  from public.wallets as w
  where w.user_id in (p_sender_user_id,v_recipient_user_id)
  order by w.user_id
  for update;

  select * into v_sender_wallet from public.wallets where user_id = p_sender_user_id;
  if not found then raise exception 'wallet_not_found'; end if;
  select * into v_recipient_wallet from public.wallets where user_id = v_recipient_user_id;
  if not found then raise exception 'wallet_not_found'; end if;

  if p_coin_bucket = 'earned' and v_sender_wallet.earned_balance < p_amount then
    raise exception 'insufficient_silver';
  elsif p_coin_bucket = 'paid' and v_sender_wallet.paid_balance < p_amount then
    raise exception 'insufficient_gold';
  end if;

  v_currency_label := case when p_coin_bucket = 'paid' then 'เหรียญทอง' else 'เหรียญเงิน' end;

  insert into public.coin_transfers(
    sender_user_id,recipient_user_id,coin_bucket,amount,note,request_message_id,idempotency_key
  ) values (
    p_sender_user_id,v_recipient_user_id,p_coin_bucket,p_amount,
    nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_note,'')),160),''),
    p_request_message_id,p_idempotency_key
  ) returning * into v_transfer;

  if p_coin_bucket = 'earned' then
    update public.wallets
    set earned_balance = earned_balance - p_amount, balance = balance - p_amount,
        updated_at = pg_catalog.clock_timestamp()
    where user_id = p_sender_user_id;
    update public.wallets
    set earned_balance = earned_balance + p_amount, balance = balance + p_amount,
        updated_at = pg_catalog.clock_timestamp()
    where user_id = v_recipient_user_id;
  else
    update public.wallets
    set paid_balance = paid_balance - p_amount, balance = balance - p_amount,
        updated_at = pg_catalog.clock_timestamp()
    where user_id = p_sender_user_id;
    update public.wallets
    set paid_balance = paid_balance + p_amount, balance = balance + p_amount,
        updated_at = pg_catalog.clock_timestamp()
    where user_id = v_recipient_user_id;
  end if;

  insert into public.coin_ledger(
    transaction_group_id,user_id,bucket,amount,entry_type,reference_type,
    reference_id,idempotency_key,description,metadata
  ) values
  (v_group,p_sender_user_id,p_coin_bucket,-p_amount,'p2p_transfer','coin_transfer',
   v_transfer.id::text,p_idempotency_key || ':debit',
   'ส่ง ' || v_currency_label || ' ให้สมาชิก',
   pg_catalog.jsonb_build_object('counterparty_user_id',v_recipient_user_id)),
  (v_group,v_recipient_user_id,p_coin_bucket,p_amount,'p2p_transfer','coin_transfer',
   v_transfer.id::text,p_idempotency_key || ':credit',
   'ได้รับ ' || v_currency_label || ' จากสมาชิก',
   pg_catalog.jsonb_build_object('counterparty_user_id',p_sender_user_id));

  insert into public.coin_transactions(user_id,amount,transaction_type,description)
  values
  (p_sender_user_id,-p_amount,'p2p_transfer','ส่ง ' || v_currency_label || ' ให้สมาชิก'),
  (v_recipient_user_id,p_amount,'p2p_transfer','ได้รับ ' || v_currency_label || ' จากสมาชิก');

  if p_request_message_id is not null then
    update public.world_chat_messages
    set amount_received = amount_received + p_amount,
        request_status = case when amount_received + p_amount >= coin_amount
          then 'fulfilled' else 'open' end,
        updated_at = pg_catalog.clock_timestamp()
    where id = p_request_message_id;
  end if;

  select coalesce(nullif(btrim(display_name),''),nullif(username,''),'สมาชิก')
    into v_sender_name from public.profiles where id = p_sender_user_id;
  select coalesce(nullif(btrim(display_name),''),nullif(username,''),'สมาชิก')
    into v_recipient_name from public.profiles where id = v_recipient_user_id;

  if p_request_message_id is not null then
    v_message := v_sender_name || ' ช่วยเหลือ ' || v_recipient_name ||
      ' ด้วย ' || p_amount::text || ' ' || v_currency_label;
  else
    v_message := v_sender_name || ' ส่ง ' || p_amount::text ||
      ' ' || v_currency_label || ' ให้ ' || v_recipient_name;
  end if;

  insert into public.world_chat_messages(
    user_id,recipient_user_id,coin_transfer_id,content,message_type
  ) values (p_sender_user_id,v_recipient_user_id,v_transfer.id,v_message,'transfer_notice');

  return pg_catalog.jsonb_build_object(
    'ok',true,'transfer_id',v_transfer.id,'recipient_user_id',v_recipient_user_id,
    'coin_bucket',p_coin_bucket,'amount',p_amount,
    'sender_balance',case when p_coin_bucket='earned'
      then v_sender_wallet.earned_balance-p_amount else v_sender_wallet.paid_balance-p_amount end,
    'recipient_balance',case when p_coin_bucket='earned'
      then v_recipient_wallet.earned_balance+p_amount else v_recipient_wallet.paid_balance+p_amount end,
    'request_message_id',p_request_message_id,'reused',false
  );
end;
$function$;

revoke all on function public.transfer_member_coins(uuid,text,text,bigint,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.transfer_member_coins(uuid,text,text,bigint,text,text,uuid)
  to service_role, postgres;
