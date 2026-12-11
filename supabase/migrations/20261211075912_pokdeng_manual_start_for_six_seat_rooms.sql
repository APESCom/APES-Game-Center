-- Allow a seated player to start a waiting room once at least two players joined.
-- The caller identity is verified in the apes-pokdeng-real Edge Function; this
-- function is executable only by service_role.
CREATE OR REPLACE FUNCTION public.pokdeng_real_start(p_user_id uuid, p_match_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  m public.pokdeng_real_matches%ROWTYPE;
  v_count integer;
  v_deck jsonb;
  v_hand jsonb;
  v_seat integer;
BEGIN
  SELECT * INTO m
  FROM public.pokdeng_real_matches
  WHERE id = p_match_id
  FOR UPDATE;

  IF NOT FOUND OR m.status <> 'waiting' THEN
    RAISE EXCEPTION 'room_not_waiting';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.pokdeng_real_players
    WHERE match_id = p_match_id AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'player_not_in_match';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.pokdeng_real_players
  WHERE match_id = p_match_id;

  IF v_count < 2 THEN RAISE EXCEPTION 'minimum_two_players_required'; END IF;
  IF v_count > 6 THEN RAISE EXCEPTION 'room_capacity_exceeded'; END IF;

  SELECT pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object('rank', r, 'suit', s)
    ORDER BY pg_catalog.gen_random_uuid()
  )
  INTO v_deck
  FROM pg_catalog.unnest(ARRAY['A','2','3','4','5','6','7','8','9','10','J','Q','K']) AS r
  CROSS JOIN pg_catalog.unnest(ARRAY['♠','♥','♦','♣']) AS s;

  FOR v_seat IN 1..v_count LOOP
    v_hand := pg_catalog.jsonb_build_array(v_deck->0, v_deck->1);
    UPDATE public.pokdeng_real_players
    SET hand = v_hand,
        stood = false,
        hand_info = public.pokdeng_test_hand_info(v_hand)
    WHERE match_id = p_match_id AND seat_no = v_seat;
    v_deck := v_deck - 0 - 0;
  END LOOP;

  UPDATE public.pokdeng_real_matches
  SET status = 'active',
      deck = v_deck,
      current_turn = 1,
      started_at = pg_catalog.clock_timestamp(),
      dealer_user_id = (
        SELECT user_id FROM public.pokdeng_real_players
        WHERE match_id = p_match_id
        ORDER BY seat_no
        LIMIT 1
      ),
      updated_at = pg_catalog.clock_timestamp()
  WHERE id = p_match_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'match_id', p_match_id,
    'status', 'active',
    'player_count', v_count,
    'current_turn', 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.pokdeng_real_start(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pokdeng_real_start(uuid, uuid) TO service_role;
