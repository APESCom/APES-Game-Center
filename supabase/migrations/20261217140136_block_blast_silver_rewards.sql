-- APES BLOCK BLAST: server-authoritative Silver rewards.
-- 10 points = 1 Silver; 100 Silver maximum per run; 2,500 Silver maximum per Bangkok day.

DO $setup$
DECLARE
  v_game_id uuid;
BEGIN
  SELECT id INTO v_game_id
  FROM public.games
  WHERE slug = 'block-blast' AND is_active = true
  FOR UPDATE;
  IF v_game_id IS NULL THEN RAISE EXCEPTION 'block_blast_game_not_found_or_inactive'; END IF;

  INSERT INTO public.game_reward_rules (
    game_id, points_per_coin, per_run_coin_limit, daily_coin_limit, is_enabled
  )
  VALUES (v_game_id, 10, 100, 2500, true)
  ON CONFLICT (game_id) DO UPDATE
  SET points_per_coin = EXCLUDED.points_per_coin,
      per_run_coin_limit = EXCLUDED.per_run_coin_limit,
      daily_coin_limit = EXCLUDED.daily_coin_limit,
      is_enabled = true,
      updated_at = pg_catalog.clock_timestamp();
END;
$setup$;

CREATE OR REPLACE FUNCTION public.finalize_block_blast_session(
  p_run_id uuid, p_user_id uuid, p_score bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_started_at timestamptz;
  v_game_id uuid;
  v_elapsed numeric;
  v_max_score bigint;
  v_score_id uuid;
  v_points_per_coin integer;
  v_per_run_limit integer;
  v_daily_limit integer;
  v_daily_awarded bigint := 0;
  v_daily_remaining bigint := 0;
  v_local_day_start timestamptz;
  v_coin_reward bigint := 0;
  v_wallet_user_id uuid;
BEGIN
  IF p_run_id IS NULL OR p_user_id IS NULL
     OR p_score IS NULL OR p_score < 0 OR p_score > 9000000000000000 THEN
    RAISE EXCEPTION 'invalid_score';
  END IF;

  SELECT gs.started_at, gs.game_id
    INTO v_started_at, v_game_id
  FROM public.game_sessions AS gs
  WHERE gs.id = p_run_id AND gs.user_id = p_user_id
    AND gs.finished_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'run_not_found_or_already_finished'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.games AS g
    WHERE g.id = v_game_id AND g.slug = 'block-blast' AND g.is_active = true
  ) THEN RAISE EXCEPTION 'wrong_game'; END IF;

  v_elapsed := EXTRACT(EPOCH FROM (pg_catalog.clock_timestamp() - v_started_at));
  IF v_elapsed < 1 THEN RAISE EXCEPTION 'run_too_short'; END IF;
  IF v_elapsed > 3600 THEN RAISE EXCEPTION 'run_expired'; END IF;

  v_max_score := pg_catalog.floor(v_elapsed * 90)::bigint + 20;
  IF p_score > v_max_score THEN RAISE EXCEPTION 'score_exceeds_time_limit'; END IF;

  UPDATE public.game_sessions
  SET finished_at = pg_catalog.clock_timestamp(), score = p_score
  WHERE id = p_run_id;

  INSERT INTO public.scores (user_id, game_id, score)
  VALUES (p_user_id, v_game_id, p_score)
  RETURNING id INTO v_score_id;

  SELECT gr.points_per_coin, gr.per_run_coin_limit, gr.daily_coin_limit
    INTO v_points_per_coin, v_per_run_limit, v_daily_limit
  FROM public.game_reward_rules AS gr
  WHERE gr.game_id = v_game_id AND gr.is_enabled = true;

  IF FOUND THEN
    SELECT w.user_id INTO v_wallet_user_id
    FROM public.wallets AS w
    WHERE w.user_id = p_user_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'wallet_not_found'; END IF;

    v_local_day_start :=
      (pg_catalog.now() AT TIME ZONE 'Asia/Bangkok')::date::timestamp
      AT TIME ZONE 'Asia/Bangkok';

    SELECT COALESCE(pg_catalog.sum(cl.amount), 0)::bigint
      INTO v_daily_awarded
    FROM public.coin_ledger AS cl
    WHERE cl.user_id = p_user_id
      AND cl.bucket = 'earned'
      AND cl.entry_type = 'game_reward'
      AND cl.amount > 0
      AND cl.created_at >= v_local_day_start;

    v_daily_remaining := GREATEST(0::bigint, v_daily_limit::bigint - v_daily_awarded);
    v_coin_reward := LEAST(
      pg_catalog.floor(p_score::numeric / v_points_per_coin)::bigint,
      v_per_run_limit::bigint,
      v_daily_remaining
    );

    IF v_coin_reward > 0 THEN
      UPDATE public.wallets
      SET earned_balance = earned_balance + v_coin_reward,
          balance = balance + v_coin_reward,
          updated_at = pg_catalog.clock_timestamp()
      WHERE user_id = p_user_id;

      INSERT INTO public.coin_ledger (
        user_id,bucket,amount,entry_type,reference_type,reference_id,
        idempotency_key,description,metadata
      ) VALUES (
        p_user_id,'earned',v_coin_reward,'game_reward','score',v_score_id::text,
        'game-score:'||v_score_id::text,'รางวัลจากเกม APES BLOCK BLAST',
        pg_catalog.jsonb_build_object(
          'game_slug','block-blast','score',p_score,
          'points_per_coin',v_points_per_coin,
          'per_run_coin_limit',v_per_run_limit,
          'daily_coin_limit',v_daily_limit
        )
      );

      INSERT INTO public.coin_transactions(user_id,amount,transaction_type,description)
      VALUES(p_user_id,v_coin_reward,'game_reward','รางวัลจากเกม APES BLOCK BLAST');
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'score_id',v_score_id,
    'score',p_score,
    'elapsed_seconds',pg_catalog.floor(v_elapsed),
    'max_allowed_score',v_max_score,
    'coins_awarded',v_coin_reward,
    'reward_currency','silver',
    'points_per_coin',v_points_per_coin,
    'per_run_coin_limit',v_per_run_limit,
    'daily_coin_limit',v_daily_limit,
    'daily_awarded_before_run',v_daily_awarded,
    'daily_remaining_after_run',GREATEST(0::bigint,v_daily_remaining-v_coin_reward)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_block_blast_session(uuid,uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_block_blast_session(uuid,uuid,bigint) TO service_role;
