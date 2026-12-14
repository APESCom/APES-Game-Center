-- Remove the deprecated green test-coin economy.
-- The Pok Deng test arena remains available as a zero-cost practice game.
begin;

-- Stop issuing green test coins to every newly registered account.
drop trigger if exists on_auth_user_created_green_test on auth.users;
drop function if exists public.handle_green_test_user_created();

-- Test matches are now always free. Normalize any retained match rows before
-- tightening the constraint so no historical match advertises a coin fee.
alter table public.pokdeng_test_matches
  drop constraint if exists pokdeng_test_matches_entry_fee_check;
update public.pokdeng_test_matches set entry_fee = 0 where entry_fee <> 0;
alter table public.pokdeng_test_matches
  add constraint pokdeng_test_matches_entry_fee_check check (entry_fee = 0);

-- Join a free practice room. No wallet reads, debits, credits, or ledger writes.
create or replace function public.pokdeng_test_join_room(p_user_id uuid, p_tier text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_match public.pokdeng_test_matches%rowtype;
  v_match_id uuid;
begin
  if p_user_id is null or p_tier not in ('bronze','silver','gold') then
    raise exception 'invalid_room_request';
  end if;

  update public.pokdeng_test_matches
    set status='cancelled', updated_at=pg_catalog.clock_timestamp()
    where status='waiting'
      and created_at < pg_catalog.clock_timestamp() - interval '3 minutes';

  delete from public.pokdeng_test_player_locks l
    where not exists (
      select 1 from public.pokdeng_test_matches m
      where m.id=l.match_id and m.status in ('waiting','active')
    );

  if exists (
    select 1 from public.pokdeng_test_player_locks where user_id=p_user_id
  ) then
    raise exception 'player_already_in_test_match';
  end if;

  select * into v_match
  from public.pokdeng_test_matches
  where status='waiting' and room_tier=p_tier and player1_id<>p_user_id
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    insert into public.pokdeng_test_matches(room_tier,entry_fee,player1_id)
    values(p_tier,0,p_user_id)
    returning id into v_match_id;

    insert into public.pokdeng_test_player_locks(user_id,match_id)
    values(p_user_id,v_match_id);

    return pg_catalog.jsonb_build_object(
      'ok',true,'status','waiting','match_id',v_match_id,'entry_fee',0
    );
  end if;

  insert into public.pokdeng_test_player_locks(user_id,match_id)
  values(p_user_id,v_match.id);

  update public.pokdeng_test_matches
    set player2_id=p_user_id,status='active',entry_fee=0,
        updated_at=pg_catalog.clock_timestamp()
    where id=v_match.id
    returning * into v_match;

  return pg_catalog.jsonb_build_object(
    'ok',true,'status','active','match_id',v_match.id,
    'player1_id',v_match.player1_id,'player2_id',v_match.player2_id,'entry_fee',0
  );
end;
$function$;

-- Settle the game result only; no virtual or real currency is awarded or taken.
create or replace function public.pokdeng_test_settle(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  m public.pokdeng_test_matches%rowtype;
  v_cmp integer;
  v_winner uuid;
  v_p1 jsonb;
  v_p2 jsonb;
begin
  select * into m
  from public.pokdeng_test_matches
  where id=p_match_id
  for update;

  if not found or m.status<>'active' then
    raise exception 'test_match_not_active';
  end if;

  v_cmp:=public.pokdeng_test_compare(m.player1_hand,m.player2_hand);
  if v_cmp>0 then
    v_winner:=m.player1_id;
  elsif v_cmp<0 then
    v_winner:=m.player2_id;
  end if;

  v_p1:=public.pokdeng_test_hand_info(m.player1_hand);
  v_p2:=public.pokdeng_test_hand_info(m.player2_hand);

  update public.pokdeng_test_matches
    set status='completed',
        winner_user_id=v_winner,
        entry_fee=0,
        result=pg_catalog.jsonb_build_object(
          'draw',v_winner is null,
          'winner_user_id',v_winner,
          'player1',v_p1,
          'player2',v_p2,
          'entry_fee',0,
          'winner_payout',0
        ),
        current_turn_user_id=null,
        finished_at=pg_catalog.clock_timestamp(),
        updated_at=pg_catalog.clock_timestamp()
    where id=m.id;

  delete from public.pokdeng_test_player_locks where match_id=m.id;
  return (select result from public.pokdeng_test_matches where id=m.id);
end;
$function$;

-- The old wallet and ledger contain only disposable green test coins.
-- Drop both tables entirely, including all balances and historical entries.
drop table if exists public.green_test_ledger;
drop table if exists public.green_test_wallets;

commit;
