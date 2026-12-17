-- APES BLOCK BLAST global leaderboard and score sessions.
INSERT INTO public.games (slug,title,description,is_active)
VALUES ('block-blast','APES BLOCK BLAST','เกมวางบล็อก เคลียร์แถวและคอลัมน์ แข่งขันคะแนนสูงสุด',true)
ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,is_active=true;

CREATE OR REPLACE FUNCTION public.get_block_blast_leaderboard()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH game AS (
    SELECT id FROM public.games WHERE slug='block-blast' AND is_active=true LIMIT 1
  ),
  best AS (
    SELECT s.user_id, max(s.score)::bigint AS best_score, min(s.created_at) AS first_score_at
    FROM public.scores s
    WHERE s.game_id=(SELECT id FROM game)
    GROUP BY s.user_id
  ),
  ranked AS (
    SELECT b.user_id,b.best_score,b.first_score_at,
           COALESCE(NULLIF(p.display_name,''),p.username,'สมาชิก APES') AS display_name,
           p.username,p.avatar_url,
           rank() OVER (ORDER BY b.best_score DESC) AS player_rank
    FROM best b
    LEFT JOIN public.profiles p ON p.id=b.user_id
  )
  SELECT jsonb_build_object(
    'top_players', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'user_id',t.user_id,'display_name',t.display_name,'username',t.username,
        'avatar_url',t.avatar_url,'best_score',t.best_score,'rank',t.player_rank
      ) ORDER BY t.best_score DESC,t.first_score_at ASC,t.user_id)
      FROM (SELECT * FROM ranked ORDER BY best_score DESC,first_score_at ASC,user_id LIMIT 3) t
    ),'[]'::jsonb),
    'my_rank', (
      SELECT jsonb_build_object(
        'rank',m.player_rank,'display_name',m.display_name,
        'best_score',m.best_score,'avatar_url',m.avatar_url
      )
      FROM ranked m WHERE m.user_id=auth.uid()
    )
  );
$$;
REVOKE ALL ON FUNCTION public.get_block_blast_leaderboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_block_blast_leaderboard() TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.finalize_block_blast_session(p_run_id uuid,p_user_id uuid,p_score bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_started_at timestamptz;
  v_game_id uuid;
  v_elapsed numeric;
  v_max_score bigint;
  v_score_id uuid;
BEGIN
  IF p_score IS NULL OR p_score<0 OR p_score>9000000000000000 THEN
    RAISE EXCEPTION 'invalid_score';
  END IF;
  SELECT gs.started_at,gs.game_id INTO v_started_at,v_game_id
  FROM public.game_sessions gs
  WHERE gs.id=p_run_id AND gs.user_id=p_user_id AND gs.finished_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'run_not_found_or_already_finished'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.games g WHERE g.id=v_game_id AND g.slug='block-blast' AND g.is_active=true) THEN
    RAISE EXCEPTION 'wrong_game';
  END IF;
  v_elapsed:=extract(epoch FROM (pg_catalog.clock_timestamp()-v_started_at));
  IF v_elapsed<1 THEN RAISE EXCEPTION 'run_too_short'; END IF;
  IF v_elapsed>3600 THEN RAISE EXCEPTION 'run_expired'; END IF;
  -- Generous time-based ceiling catches trivial score injection without penalizing normal long runs.
  v_max_score:=floor(v_elapsed*90)::bigint+20;
  IF p_score>v_max_score THEN RAISE EXCEPTION 'score_exceeds_time_limit'; END IF;
  UPDATE public.game_sessions
  SET finished_at=pg_catalog.clock_timestamp(),score=p_score
  WHERE id=p_run_id;
  INSERT INTO public.scores(user_id,game_id,score)
  VALUES(p_user_id,v_game_id,p_score)
  RETURNING id INTO v_score_id;
  RETURN pg_catalog.jsonb_build_object('score_id',v_score_id,'score',p_score,
    'elapsed_seconds',floor(v_elapsed),'max_allowed_score',v_max_score);
END;
$$;
REVOKE ALL ON FUNCTION public.finalize_block_blast_session(uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_block_blast_session(uuid,uuid,bigint) TO service_role;
