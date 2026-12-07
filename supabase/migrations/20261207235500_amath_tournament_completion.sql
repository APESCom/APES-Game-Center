-- APES A-Math Cup: online match linkage, bracket progression, third-place match and owner-funded Silver payouts.
-- This migration mirrors the DDL already applied and verified in the production database.

alter table public.amath_online_matches
  add column if not exists tournament_id uuid references public.amath_tournaments(id) on delete set null,
  add column if not exists tournament_match_id uuid references public.amath_tournament_matches(id) on delete set null;

create unique index if not exists amath_online_tournament_match_unique
  on public.amath_online_matches(tournament_match_id) where tournament_match_id is not null;

create index if not exists amath_tournament_matches_pending_idx
  on public.amath_tournament_matches(tournament_id,status,round_number,match_number);

create or replace function public.amath_generate_bracket(p_tournament_id uuid, p_entry_ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_tournament public.amath_tournaments%rowtype;
  v_count integer;
  v_i integer;
  v_round integer := 1;
  v_match_count integer;
begin
  select * into v_tournament from public.amath_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status <> 'registration_closed' then raise exception 'tournament_not_ready_for_bracket'; end if;
  if p_entry_ids is null or cardinality(p_entry_ids) <> v_tournament.capacity then raise exception 'tournament_requires_full_bracket'; end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) <> v_tournament.capacity then raise exception 'duplicate_bracket_entry'; end if;
  select count(*)::integer into v_count from public.amath_tournament_entries
   where tournament_id=p_tournament_id and status='registered' and id=any(p_entry_ids);
  if v_count <> v_tournament.capacity then raise exception 'bracket_entries_mismatch'; end if;
  if exists(select 1 from public.amath_tournament_matches where tournament_id=p_tournament_id) then raise exception 'bracket_already_generated'; end if;

  v_match_count := v_tournament.capacity / 2;
  for v_i in 1..v_match_count loop
    insert into public.amath_tournament_matches(tournament_id,round_number,match_number,player1_entry_id,player2_entry_id,status)
    values(p_tournament_id,1,v_i,p_entry_ids[(v_i*2)-1],p_entry_ids[v_i*2],'pending');
  end loop;
  while v_match_count > 1 loop
    v_round := v_round + 1;
    v_match_count := v_match_count / 2;
    for v_i in 1..v_match_count loop
      insert into public.amath_tournament_matches(tournament_id,round_number,match_number,status)
      values(p_tournament_id,v_round,v_i,'pending');
    end loop;
  end loop;

  -- Match #2 in the final round is the bronze-medal match.
  insert into public.amath_tournament_matches(tournament_id,round_number,match_number,status)
  values(p_tournament_id,v_round,2,'pending');

  update public.amath_tournaments set status='bracket_ready',bracket_generated_at=now(),updated_at=now()
   where id=p_tournament_id;
  return jsonb_build_object('ok',true,'rounds',v_round,'capacity',v_tournament.capacity,'third_place_match',true);
end;
$function$;

create or replace function public.amath_start_tournament_match(p_tournament_match_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_tm public.amath_tournament_matches%rowtype;
  v_t public.amath_tournaments%rowtype;
  v_player1 uuid;
  v_player2 uuid;
  v_active uuid;
  v_tiles text[];
  v_board jsonb;
  v_state jsonb;
  v_match uuid;
begin
  select * into v_tm from public.amath_tournament_matches where id=p_tournament_match_id for update;
  if not found then raise exception 'tournament_match_not_found'; end if;
  select * into v_t from public.amath_tournaments where id=v_tm.tournament_id for update;
  if v_t.status <> 'in_progress' then raise exception 'tournament_not_in_progress'; end if;
  select user_id into v_player1 from public.amath_tournament_entries where id=v_tm.player1_entry_id and tournament_id=v_tm.tournament_id;
  select user_id into v_player2 from public.amath_tournament_entries where id=v_tm.player2_entry_id and tournament_id=v_tm.tournament_id;
  if v_player1 is null or v_player2 is null then raise exception 'tournament_match_players_missing'; end if;
  if p_user_id not in (v_player1,v_player2) then raise exception 'tournament_match_access_denied'; end if;

  if v_tm.status='active' and v_tm.source_match_id is not null then
    select id into v_active from public.amath_online_matches where id=v_tm.source_match_id and status='active';
    if v_active is not null then return jsonb_build_object('ok',true,'match_id',v_active,'existing',true); end if;
  end if;
  if v_tm.status <> 'pending' then raise exception 'tournament_match_not_startable'; end if;
  if exists(select 1 from public.amath_online_player_locks where user_id in (v_player1,v_player2)) then
    raise exception 'tournament_player_already_in_match';
  end if;

  select array_agg(tile order by random()) into v_tiles
  from (
    select t.tile from
      (values ('0',5),('1',8),('2',7),('3',6),('4',6),('5',6),('6',5),('7',5),('8',5),('9',5),
              ('+',7),('-',7),('×',6),('÷',6),('=',10)) as t(tile,tile_count)
    cross join lateral generate_series(1,t.tile_count)
  ) bag;

  select jsonb_agg(row_data order by row_number) into v_board
  from (
    select row_number,
      (select jsonb_agg(null::jsonb order by col_number) from generate_series(1,15) as c(col_number)) as row_data
    from generate_series(1,15) as r(row_number)
  ) board_rows;

  v_state := jsonb_build_object(
    'board',v_board,'bag',to_jsonb(v_tiles[17:cardinality(v_tiles)]),
    'player1_rack',to_jsonb(v_tiles[1:8]),'player2_rack',to_jsonb(v_tiles[9:16]),
    'consecutive_passes',0,'history','[]'::jsonb
  );
  insert into public.amath_online_matches(
    player1_user_id,player2_user_id,status,current_turn_user_id,game_state,tournament_id,tournament_match_id
  ) values(v_player1,v_player2,'active',v_player1,v_state,v_tm.tournament_id,v_tm.id)
  returning id into v_match;

  insert into public.amath_online_player_locks(user_id,match_id) values(v_player1,v_match),(v_player2,v_match);
  update public.amath_tournament_matches set status='active',source_match_id=v_match,starts_at=now(),updated_at=now()
   where id=v_tm.id;
  return jsonb_build_object('ok',true,'match_id',v_match,'existing',false);
end;
$function$;

create or replace function public.amath_finish_tournament_match(p_online_match_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_game public.amath_online_matches%rowtype;
  v_tm public.amath_tournament_matches%rowtype;
  v_t public.amath_tournaments%rowtype;
  v_p1_entry uuid;
  v_p2_entry uuid;
  v_winner_entry uuid;
  v_loser_entry uuid;
  v_winner uuid;
  v_final_round integer;
  v_next_id uuid;
  v_place1 uuid;
  v_place2 uuid;
  v_place3 uuid;
  v_placements jsonb;
begin
  select * into v_game from public.amath_online_matches where id=p_online_match_id for update;
  if not found then raise exception 'online_match_not_found'; end if;
  if v_game.tournament_match_id is null then return jsonb_build_object('ok',true,'tournament_match',false); end if;
  if v_game.status <> 'completed' then raise exception 'online_match_not_completed'; end if;

  select * into v_tm from public.amath_tournament_matches where id=v_game.tournament_match_id for update;
  if not found then raise exception 'tournament_match_not_found'; end if;
  if v_tm.status='completed' then return jsonb_build_object('ok',true,'already_recorded',true); end if;
  if v_tm.status <> 'active' then raise exception 'tournament_match_not_active'; end if;
  select * into v_t from public.amath_tournaments where id=v_tm.tournament_id for update;

  select id into v_p1_entry from public.amath_tournament_entries
   where tournament_id=v_tm.tournament_id and user_id=v_game.player1_user_id;
  select id into v_p2_entry from public.amath_tournament_entries
   where tournament_id=v_tm.tournament_id and user_id=v_game.player2_user_id;
  if v_p1_entry is null or v_p2_entry is null then raise exception 'tournament_entry_missing'; end if;

  v_winner := v_game.winner_user_id;
  if v_winner is null then
    v_winner := case when v_game.player1_score >= v_game.player2_score then v_game.player1_user_id else v_game.player2_user_id end;
    update public.amath_online_matches set winner_user_id=v_winner where id=v_game.id;
  end if;
  v_winner_entry := case when v_winner=v_game.player1_user_id then v_p1_entry else v_p2_entry end;
  v_loser_entry := case when v_winner=v_game.player1_user_id then v_p2_entry else v_p1_entry end;

  update public.amath_tournament_matches set status='completed',winner_entry_id=v_winner_entry,
    player1_score=v_game.player1_score,player2_score=v_game.player2_score,
    finished_at=coalesce(v_game.finished_at,now()),updated_at=now()
   where id=v_tm.id;

  v_final_round := (ln(v_t.capacity::numeric)/ln(2::numeric))::integer;
  if v_tm.round_number < v_final_round then
    select id into v_next_id from public.amath_tournament_matches
     where tournament_id=v_tm.tournament_id and round_number=v_tm.round_number+1
       and match_number=(v_tm.match_number+1)/2 for update;
    if v_next_id is null then raise exception 'next_bracket_match_missing'; end if;
    update public.amath_tournament_matches set
      player1_entry_id=case when v_tm.match_number%2=1 then v_winner_entry else player1_entry_id end,
      player2_entry_id=case when v_tm.match_number%2=0 then v_winner_entry else player2_entry_id end,updated_at=now()
     where id=v_next_id;
    if v_tm.round_number=v_final_round-1 then
      update public.amath_tournament_matches set
        player1_entry_id=case when v_tm.match_number=1 then v_loser_entry else player1_entry_id end,
        player2_entry_id=case when v_tm.match_number=2 then v_loser_entry else player2_entry_id end,updated_at=now()
       where tournament_id=v_tm.tournament_id and round_number=v_final_round and match_number=2;
    end if;
  else
    select winner_entry_id into v_place1 from public.amath_tournament_matches
     where tournament_id=v_tm.tournament_id and round_number=v_final_round and match_number=1;
    select case when winner_entry_id=player1_entry_id then player2_entry_id else player1_entry_id end
      into v_place2 from public.amath_tournament_matches
     where tournament_id=v_tm.tournament_id and round_number=v_final_round and match_number=1;
    select winner_entry_id into v_place3 from public.amath_tournament_matches
     where tournament_id=v_tm.tournament_id and round_number=v_final_round and match_number=2;

    if exists(select 1 from public.amath_tournament_matches
       where tournament_id=v_tm.tournament_id and round_number=v_final_round and match_number in (1,2)
         and status <> 'completed') then
      return jsonb_build_object('ok',true,'tournament_match',true,'awaiting_final_or_bronze',true);
    end if;
    if v_place1 is null or v_place2 is null or v_place3 is null then raise exception 'tournament_final_placements_missing'; end if;

    update public.amath_tournaments set status='completed',updated_at=now() where id=v_tm.tournament_id;
    v_placements := jsonb_build_object('1',v_place1,'2',v_place2,'3',v_place3);
    insert into public.amath_tournament_payouts(tournament_id,entry_id,user_id,placement,amount_silver,idempotency_key,status)
    select v_tm.tournament_id,e.id,e.user_id,(p.value->>'place')::integer,(p.value->>'silver')::bigint,
      'amath:'||v_tm.tournament_id::text||':prize:'||(p.value->>'place'),'pending'
    from public.amath_tournaments t
    cross join lateral jsonb_array_elements(t.prize_distribution) p(value)
    join public.amath_tournament_entries e on e.id=(v_placements->>(p.value->>'place'))::uuid
    where t.id=v_tm.tournament_id and (p.value->>'silver')::bigint > 0
    on conflict (idempotency_key) do nothing;
  end if;

  return jsonb_build_object('ok',true,'tournament_match',true,'tournament_id',v_tm.tournament_id,
    'tournament_status',(select status from public.amath_tournaments where id=v_tm.tournament_id));
end;
$function$;

create or replace function public.amath_pay_tournament_prizes(p_tournament_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_t public.amath_tournaments%rowtype;
  v_sponsor_balance bigint;
  v_total bigint;
  v_p public.amath_tournament_payouts%rowtype;
  v_group uuid;
  v_debit_id uuid;
  v_credit_id uuid;
  v_paid integer := 0;
begin
  select * into v_t from public.amath_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_t.status <> 'completed' then raise exception 'tournament_not_completed'; end if;
  select coalesce(sum(amount_silver),0) into v_total from public.amath_tournament_payouts
   where tournament_id=p_tournament_id and status='pending';
  if v_total=0 then return jsonb_build_object('ok',true,'paid',0,'already_paid',true); end if;
  select earned_balance into v_sponsor_balance from public.wallets where user_id=v_t.owner_user_id for update;
  if coalesce(v_sponsor_balance,0)<v_total then raise exception 'owner_silver_insufficient'; end if;

  for v_p in select * from public.amath_tournament_payouts
    where tournament_id=p_tournament_id and status='pending' order by placement for update
  loop
    perform 1 from public.wallets where user_id=v_p.user_id for update;
    if not found then raise exception 'winner_wallet_missing'; end if;
    v_group := gen_random_uuid();
    update public.wallets set earned_balance=earned_balance-v_p.amount_silver,
      balance=balance-v_p.amount_silver,updated_at=now() where user_id=v_t.owner_user_id;
    update public.wallets set earned_balance=earned_balance+v_p.amount_silver,
      balance=balance+v_p.amount_silver,updated_at=now() where user_id=v_p.user_id;

    insert into public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
    values(v_group,v_t.owner_user_id,'earned',-v_p.amount_silver,'tournament_prize','amath_tournament',p_tournament_id::text,
      'amath:'||p_tournament_id::text||':sponsor:'||v_p.placement,'สนับสนุนรางวัล APES A-Math Tournament',
      jsonb_build_object('placement',v_p.placement,'winner_user_id',v_p.user_id)) returning id into v_debit_id;
    insert into public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
    values(v_group,v_p.user_id,'earned',v_p.amount_silver,'tournament_prize','amath_tournament',p_tournament_id::text,
      'amath:'||p_tournament_id::text||':winner:'||v_p.placement,'รับรางวัล APES A-Math Tournament อันดับ '||v_p.placement,
      jsonb_build_object('placement',v_p.placement,'sponsor_user_id',v_t.owner_user_id)) returning id into v_credit_id;
    insert into public.coin_transactions(user_id,amount,transaction_type,description)
    values(v_t.owner_user_id,-v_p.amount_silver,'tournament_prize','มอบรางวัล A-Math อันดับ '||v_p.placement),
          (v_p.user_id,v_p.amount_silver,'tournament_prize','รับรางวัล A-Math อันดับ '||v_p.placement);
    update public.amath_tournament_payouts set status='paid',paid_at=now(),coin_ledger_id=v_credit_id where id=v_p.id;
    v_paid:=v_paid+1;
  end loop;
  return jsonb_build_object('ok',true,'paid',v_paid,'total_silver',v_total);
end;
$function$;

revoke all on function public.amath_generate_bracket(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.amath_start_tournament_match(uuid,uuid) from public,anon,authenticated;
revoke all on function public.amath_finish_tournament_match(uuid) from public,anon,authenticated;
revoke all on function public.amath_pay_tournament_prizes(uuid) from public,anon,authenticated;
revoke all on function public.amath_register_tournament(uuid,uuid) from public,anon,authenticated;
grant execute on function public.amath_generate_bracket(uuid,uuid[]) to service_role;
grant execute on function public.amath_start_tournament_match(uuid,uuid) to service_role;
grant execute on function public.amath_finish_tournament_match(uuid) to service_role;
grant execute on function public.amath_pay_tournament_prizes(uuid) to service_role;
grant execute on function public.amath_register_tournament(uuid,uuid) to service_role;
