-- APES Pok Deng Gold rooms: enforce natural Pok 8/9 before third-card draws.
-- No stake, fee, payout, access, or wallet rules are changed.
CREATE OR REPLACE FUNCTION public.pokdeng_real_action(p_user_id uuid, p_match_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 m public.pokdeng_real_matches%ROWTYPE;
 p public.pokdeng_real_players%ROWTYPE;
 v_card jsonb;
 v_info jsonb;
 v_next integer;
 v_all_stood boolean;
 v_fee numeric(20,2);
 v_gross numeric(20,2);
 v_net numeric(20,2);
 v_group uuid:=pg_catalog.gen_random_uuid();
 v_paid numeric(20,2);
 v_total_paid numeric(20,2);
 v_row record;
 v_priority integer;
 v_place integer;
 v_tie_count integer;
 v_weight numeric;
 v_payout numeric(20,2);
 v_first_user uuid;
 v_results jsonb;
BEGIN
 IF p_action NOT IN ('draw','stand') THEN RAISE EXCEPTION 'invalid_game_action'; END IF;
 SELECT * INTO m FROM public.pokdeng_real_matches WHERE id=p_match_id FOR UPDATE;
 IF NOT FOUND OR m.status<>'active' THEN RAISE EXCEPTION 'match_not_active'; END IF;
 SELECT * INTO p FROM public.pokdeng_real_players WHERE match_id=p_match_id AND user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'player_not_in_match'; END IF;
 IF p.seat_no<>m.current_turn THEN RAISE EXCEPTION 'not_your_turn'; END IF;
 IF p.stood THEN RAISE EXCEPTION 'player_already_stood'; END IF;

 IF p_action='draw' THEN
   IF pg_catalog.jsonb_array_length(p.hand)>=3 THEN RAISE EXCEPTION 'hand_already_full'; END IF;
   IF pg_catalog.jsonb_array_length(p.hand)=2
      AND public.pokdeng_test_hand_info(p.hand)->>'type'='pok' THEN
     RAISE EXCEPTION 'pok_hand_cannot_draw';
   END IF;
   IF pg_catalog.jsonb_array_length(m.deck)=0 THEN RAISE EXCEPTION 'deck_empty'; END IF;
   v_card:=m.deck->0;
   UPDATE public.pokdeng_real_players
   SET hand=hand||pg_catalog.jsonb_build_array(v_card),
       stood=(pg_catalog.jsonb_array_length(hand)+1>=3),
       hand_info=public.pokdeng_test_hand_info(p.hand||pg_catalog.jsonb_build_array(v_card))
   WHERE match_id=p_match_id AND user_id=p_user_id;
   UPDATE public.pokdeng_real_matches SET deck=deck-0 WHERE id=p_match_id;
 ELSE
   UPDATE public.pokdeng_real_players
   SET stood=true,hand_info=public.pokdeng_test_hand_info(p.hand)
   WHERE match_id=p_match_id AND user_id=p_user_id;
 END IF;

 SELECT bool_and(stood) INTO v_all_stood FROM public.pokdeng_real_players WHERE match_id=p_match_id;
 IF NOT v_all_stood THEN
   SELECT seat_no INTO v_next FROM public.pokdeng_real_players
   WHERE match_id=p_match_id AND stood=false AND seat_no>p.seat_no
   ORDER BY seat_no LIMIT 1;
   IF v_next IS NULL THEN
     SELECT seat_no INTO v_next FROM public.pokdeng_real_players
     WHERE match_id=p_match_id AND stood=false ORDER BY seat_no LIMIT 1;
   END IF;
   UPDATE public.pokdeng_real_matches SET current_turn=v_next,updated_at=pg_catalog.clock_timestamp() WHERE id=p_match_id;
   RETURN pg_catalog.jsonb_build_object('ok',true,'status','active','current_turn',v_next);
 END IF;

 -- Server-side hand ranking and payout. Tied places share the combined prize weights.
 WITH scored AS (
   SELECT pl.user_id,pl.seat_no,pl.hand,
     public.pokdeng_test_hand_info(pl.hand) AS info,
     CASE public.pokdeng_test_hand_info(pl.hand)->>'type'
       WHEN 'pok' THEN 8 WHEN 'triple' THEN 7 WHEN 'straightFlush' THEN 6
       WHEN 'double' THEN 5 WHEN 'flush' THEN 4 WHEN 'straight' THEN 3
       WHEN 'face' THEN 2 ELSE 1 END AS priority,
     (public.pokdeng_test_hand_info(pl.hand)->>'rank')::integer AS strength
   FROM public.pokdeng_real_players pl WHERE pl.match_id=p_match_id
 ), ranked AS (
   SELECT *,rank() OVER(ORDER BY priority DESC,strength DESC) AS place,
     count(*) OVER(PARTITION BY priority,strength) AS tied
   FROM scored
 ), shares AS (
   SELECT *,(
     SELECT coalesce(sum(CASE
       WHEN match_stats.player_count=2 THEN CASE pos WHEN 1 THEN 100 ELSE 0 END
       WHEN match_stats.player_count=3 THEN CASE pos WHEN 1 THEN 70 WHEN 2 THEN 30 ELSE 0 END
       ELSE CASE pos WHEN 1 THEN 60 WHEN 2 THEN 30 WHEN 3 THEN 10 ELSE 0 END END),0)
     FROM generate_series(place,place+tied-1) pos
   )/tied AS weight
   FROM ranked CROSS JOIN (SELECT player_count FROM public.pokdeng_real_matches WHERE id=p_match_id) match_stats
 ), payouts AS (
   SELECT user_id,seat_no,hand,info,place,
     round(match_pool.net_pool*weight/100,2) AS payout
   FROM shares CROSS JOIN (SELECT net_pool FROM public.pokdeng_real_matches WHERE id=p_match_id) match_pool
 )
 SELECT coalesce(sum(payout),0) INTO v_total_paid FROM payouts;

 -- Assign any fractional-cent rounding remainder to the highest-ranked seat.
 WITH scored AS (
   SELECT pl.user_id,pl.seat_no,pl.hand,public.pokdeng_test_hand_info(pl.hand) info,
     CASE public.pokdeng_test_hand_info(pl.hand)->>'type'
       WHEN 'pok' THEN 8 WHEN 'triple' THEN 7 WHEN 'straightFlush' THEN 6
       WHEN 'double' THEN 5 WHEN 'flush' THEN 4 WHEN 'straight' THEN 3
       WHEN 'face' THEN 2 ELSE 1 END priority,
     (public.pokdeng_test_hand_info(pl.hand)->>'rank')::integer strength
   FROM public.pokdeng_real_players pl WHERE pl.match_id=p_match_id
 ), ranked AS (
   SELECT *,rank() OVER(ORDER BY priority DESC,strength DESC) place,
     count(*) OVER(PARTITION BY priority,strength) tied FROM scored
 ), shares AS (
   SELECT *,(
     SELECT coalesce(sum(CASE
       WHEN match_stats.player_count=2 THEN CASE pos WHEN 1 THEN 100 ELSE 0 END
       WHEN match_stats.player_count=3 THEN CASE pos WHEN 1 THEN 70 WHEN 2 THEN 30 ELSE 0 END
       ELSE CASE pos WHEN 1 THEN 60 WHEN 2 THEN 30 WHEN 3 THEN 10 ELSE 0 END END),0)
     FROM generate_series(place,place+tied-1) pos
   )/tied AS weight
   FROM ranked CROSS JOIN (SELECT player_count FROM public.pokdeng_real_matches WHERE id=p_match_id) match_stats
 ), payouts AS (
   SELECT *,round(match_pool.net_pool*weight/100,2) payout
   FROM shares CROSS JOIN (SELECT net_pool FROM public.pokdeng_real_matches WHERE id=p_match_id) match_pool
 )
 SELECT * INTO v_row FROM payouts ORDER BY priority DESC,strength DESC,seat_no LIMIT 1; v_first_user:=v_row.user_id;

 FOR v_row IN
   WITH scored AS (
     SELECT pl.user_id,pl.seat_no,pl.hand,public.pokdeng_test_hand_info(pl.hand) info,
       CASE public.pokdeng_test_hand_info(pl.hand)->>'type'
         WHEN 'pok' THEN 8 WHEN 'triple' THEN 7 WHEN 'straightFlush' THEN 6
         WHEN 'double' THEN 5 WHEN 'flush' THEN 4 WHEN 'straight' THEN 3
         WHEN 'face' THEN 2 ELSE 1 END priority,
       (public.pokdeng_test_hand_info(pl.hand)->>'rank')::integer strength
     FROM public.pokdeng_real_players pl WHERE pl.match_id=p_match_id
   ), ranked AS (
     SELECT *,rank() OVER(ORDER BY priority DESC,strength DESC) place,
       count(*) OVER(PARTITION BY priority,strength) tied FROM scored
   ), shares AS (
     SELECT *,(
       SELECT coalesce(sum(CASE
         WHEN match_stats.player_count=2 THEN CASE pos WHEN 1 THEN 100 ELSE 0 END
         WHEN match_stats.player_count=3 THEN CASE pos WHEN 1 THEN 70 WHEN 2 THEN 30 ELSE 0 END
         ELSE CASE pos WHEN 1 THEN 60 WHEN 2 THEN 30 WHEN 3 THEN 10 ELSE 0 END END),0)
       FROM generate_series(place,place+tied-1) pos
     )/tied AS weight
     FROM ranked CROSS JOIN (SELECT player_count FROM public.pokdeng_real_matches WHERE id=p_match_id) match_stats
   )
   SELECT user_id,seat_no,hand,info,place,round(match_pool.net_pool*weight/100,2) payout,
     priority,strength
   FROM shares CROSS JOIN (SELECT net_pool FROM public.pokdeng_real_matches WHERE id=p_match_id) match_pool
   ORDER BY priority DESC,strength DESC,seat_no
 LOOP
   v_payout:=v_row.payout;
   IF v_row.user_id=v_first_user THEN
     v_payout:=v_payout+(m.net_pool-v_total_paid);
   END IF;
   UPDATE public.pokdeng_real_players SET payout_gold=v_payout,place_no=v_row.place,hand_info=v_row.info
    WHERE match_id=p_match_id AND user_id=v_row.user_id;
   IF v_payout>0 THEN
     UPDATE public.wallets SET paid_balance=paid_balance+v_payout,balance=balance+v_payout,updated_at=pg_catalog.clock_timestamp()
      WHERE user_id=v_row.user_id;
     INSERT INTO public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
     VALUES(v_group,v_row.user_id,'paid',v_payout,'pokdeng_real_prize','pokdeng_real_match',p_match_id::text,
       'pokdeng-real:'||p_match_id::text||':'||v_row.user_id::text||':prize',
       'รับรางวัลจากห้องป๊อกเด้งเงินจริง',
       pg_catalog.jsonb_build_object('place',v_row.place,'hand_info',v_row.info,'payout',v_payout));
   END IF;
 END LOOP;

 IF m.fee_gold>0 THEN
   UPDATE public.coin_treasury SET gold_balance=gold_balance+m.fee_gold,updated_at=pg_catalog.clock_timestamp() WHERE id=1;
   INSERT INTO public.coin_treasury_ledger(amount_gold,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
   VALUES(m.fee_gold,'pokdeng_room_fee','pokdeng_real_match',p_match_id::text,
    'pokdeng-real:'||p_match_id::text||':fee','ค่าธรรมเนียมห้องป๊อกเด้ง',
    pg_catalog.jsonb_build_object('stake',m.stake,'players',m.player_count,'gross_pool',m.gross_pool,'net_pool',m.net_pool));
 END IF;

 SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'user_id',user_id,'seat_no',seat_no,'hand',hand,'hand_info',hand_info,
   'place',place_no,'payout_gold',payout_gold
 ) ORDER BY place_no,seat_no) INTO v_results
 FROM public.pokdeng_real_players WHERE match_id=p_match_id;

 UPDATE public.pokdeng_real_matches
 SET status='completed',result=v_results,finished_at=pg_catalog.clock_timestamp(),updated_at=pg_catalog.clock_timestamp()
 WHERE id=p_match_id;
 DELETE FROM public.pokdeng_real_player_locks WHERE match_id=p_match_id;

 RETURN pg_catalog.jsonb_build_object('ok',true,'status','completed','results',v_results,'fee_gold',m.fee_gold,'gross_pool',m.gross_pool,'net_pool',m.net_pool);
END;
$function$

CREATE OR REPLACE FUNCTION public.pokdeng_real_join(p_user_id uuid, p_room_key text, p_custom_stake numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_room public.pokdeng_real_rooms%ROWTYPE;
 v_match public.pokdeng_real_matches%ROWTYPE;
 v_wallet public.wallets%ROWTYPE;
 v_stake numeric(20,2);
 v_seat integer;
 v_count integer;
 v_deck jsonb;
 v_card1 jsonb;
 v_card2 jsonb;
 v_group uuid:=pg_catalog.gen_random_uuid();
BEGIN
 IF p_user_id IS NULL OR p_room_key NOT IN ('custom','gold10','gold50','gold100') THEN RAISE EXCEPTION 'invalid_room_request'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,44721));
 PERFORM public.pokdeng_real_expire_waiting();
 SELECT * INTO v_room FROM public.pokdeng_real_rooms WHERE room_key=p_room_key AND is_active=true;
 IF NOT FOUND THEN RAISE EXCEPTION 'room_unavailable'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pokdeng_real_settings WHERE id=1 AND wagering_enabled=true) THEN
    RAISE EXCEPTION 'real_wagering_paused';
  END IF;
 v_stake:=CASE WHEN p_room_key='custom' THEN p_custom_stake ELSE v_room.fixed_stake END;
 IF v_stake IS NULL OR v_stake<10 OR v_stake>100000 OR v_stake<>round(v_stake,2) THEN RAISE EXCEPTION 'invalid_stake'; END IF;
 IF EXISTS(SELECT 1 FROM public.pokdeng_real_player_locks WHERE user_id=p_user_id) THEN RAISE EXCEPTION 'player_already_in_real_room'; END IF;
 SELECT * INTO v_wallet FROM public.wallets WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'wallet_not_found'; END IF;
 IF v_wallet.paid_balance<v_stake THEN RAISE EXCEPTION 'insufficient_gold'; END IF;
 SELECT * INTO v_match FROM public.pokdeng_real_matches
 WHERE room_key=p_room_key AND stake=v_stake AND status='waiting' AND waiting_expires_at>pg_catalog.clock_timestamp()
 ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN INSERT INTO public.pokdeng_real_matches(room_key,stake) VALUES(p_room_key,v_stake) RETURNING * INTO v_match; END IF;
 SELECT count(*)::integer INTO v_count FROM public.pokdeng_real_players WHERE match_id=v_match.id;
 IF v_count>=4 OR v_match.status<>'waiting' THEN RAISE EXCEPTION 'room_full_or_started'; END IF;
 v_seat:=v_count+1;
 UPDATE public.wallets SET paid_balance=paid_balance-v_stake,balance=balance-v_stake,updated_at=pg_catalog.clock_timestamp() WHERE user_id=p_user_id;
 INSERT INTO public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
 VALUES(v_group,p_user_id,'paid',-v_stake,'pokdeng_real_stake','pokdeng_real_match',v_match.id::text,
  'pokdeng-real:'||v_match.id::text||':'||p_user_id::text||':stake','วางเดิมพันห้องป๊อกเด้งเงินจริง',
  pg_catalog.jsonb_build_object('room_key',p_room_key,'stake',v_stake,'seat_no',v_seat));
 INSERT INTO public.pokdeng_real_players(match_id,user_id,seat_no) VALUES(v_match.id,p_user_id,v_seat);
 INSERT INTO public.pokdeng_real_player_locks(user_id,match_id) VALUES(p_user_id,v_match.id);
 v_count:=v_count+1;
 UPDATE public.pokdeng_real_matches SET player_count=v_count,gross_pool=v_stake*v_count,
  fee_gold=CASE WHEN v_stake<50 THEN 0.10 WHEN v_stake<100 THEN 0.25 WHEN v_stake<500 THEN 0.50 ELSE 1.00 END,
  net_pool=(v_stake*v_count)-CASE WHEN v_stake<50 THEN 0.10 WHEN v_stake<100 THEN 0.25 WHEN v_stake<500 THEN 0.50 ELSE 1.00 END,
  updated_at=pg_catalog.clock_timestamp() WHERE id=v_match.id;
 IF v_count>=2 THEN
   SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('rank',r,'suit',s) ORDER BY pg_catalog.gen_random_uuid())
   INTO v_deck FROM pg_catalog.unnest(ARRAY['A','2','3','4','5','6','7','8','9','10','J','Q','K']) r
   CROSS JOIN pg_catalog.unnest(ARRAY['♠','♥','♦','♣']) s;
   FOR v_seat IN 1..v_count LOOP
     v_card1:=v_deck->0; v_card2:=v_deck->1;
     UPDATE public.pokdeng_real_players
      SET hand=pg_catalog.jsonb_build_array(v_card1,v_card2),
          hand_info=public.pokdeng_test_hand_info(pg_catalog.jsonb_build_array(v_card1,v_card2))
      WHERE match_id=v_match.id AND seat_no=v_seat;
     v_deck:=v_deck-0-0;
   END LOOP;
   UPDATE public.pokdeng_real_matches SET status='active',deck=v_deck,current_turn=1,
     started_at=pg_catalog.clock_timestamp(),
     dealer_user_id=(SELECT user_id FROM public.pokdeng_real_players WHERE match_id=v_match.id ORDER BY seat_no LIMIT 1),
     updated_at=pg_catalog.clock_timestamp() WHERE id=v_match.id;
 END IF;
 RETURN pg_catalog.jsonb_build_object('ok',true,'match_id',v_match.id,'status',CASE WHEN v_count>=2 THEN 'active' ELSE 'waiting' END,'seat_no',v_seat,'player_count',v_count,'stake',v_stake);
END;
$function$
