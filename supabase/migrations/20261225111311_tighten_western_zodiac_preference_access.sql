-- Keep member western-zodiac changes under ordinary RLS and column-level grants.
GRANT EXECUTE ON FUNCTION public.apes_western_zodiac_for_date(date) TO authenticated;

DROP POLICY IF EXISTS "Members insert their own western zodiac preference"
  ON public.apes_member_crown_preferences;
CREATE POLICY "Members insert their own western zodiac preference"
  ON public.apes_member_crown_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Members update their own western zodiac preference"
  ON public.apes_member_crown_preferences;
CREATE POLICY "Members update their own western zodiac preference"
  ON public.apes_member_crown_preferences
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT INSERT (user_id, western_zodiac_key, western_zodiac_source, updated_at)
  ON public.apes_member_crown_preferences TO authenticated;
GRANT UPDATE (western_zodiac_key, western_zodiac_source, updated_at)
  ON public.apes_member_crown_preferences TO authenticated;

CREATE OR REPLACE FUNCTION public.apes_set_member_western_zodiac_preference(p_zodiac_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_birth_date date;
  v_zodiac_key text;
  v_is_free boolean;
  v_is_active boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อนตั้งค่าราศี' USING ERRCODE = '42501';
  END IF;

  IF p_zodiac_key = '__auto__' THEN
    SELECT d.birth_date INTO v_birth_date
    FROM public.member_private_details d
    WHERE d.user_id = v_user_id;

    IF v_birth_date IS NULL THEN
      RAISE EXCEPTION 'ยังไม่มีวันเกิดสำหรับคำนวณราศี' USING ERRCODE = '22023';
    END IF;

    v_zodiac_key := public.apes_western_zodiac_for_date(v_birth_date);

    INSERT INTO public.apes_member_crown_preferences AS current_preference
      (user_id, western_zodiac_key, western_zodiac_source, updated_at)
    VALUES (v_user_id, v_zodiac_key, 'birth_date', now())
    ON CONFLICT (user_id) DO UPDATE
      SET western_zodiac_key = EXCLUDED.western_zodiac_key,
          western_zodiac_source = 'birth_date',
          updated_at = now();
    RETURN;
  END IF;

  IF p_zodiac_key IS NULL OR btrim(p_zodiac_key) = '' THEN
    INSERT INTO public.apes_member_crown_preferences AS current_preference
      (user_id, western_zodiac_key, western_zodiac_source, updated_at)
    VALUES (v_user_id, NULL, 'user_choice', now())
    ON CONFLICT (user_id) DO UPDATE
      SET western_zodiac_key = NULL,
          western_zodiac_source = 'user_choice',
          updated_at = now();
    RETURN;
  END IF;

  SELECT c.is_free, c.is_active
  INTO v_is_free, v_is_active
  FROM public.apes_zodiac_crown_catalog c
  WHERE c.cosmetic_key = p_zodiac_key
    AND c.symbol_group = 'western_zodiac';

  IF NOT FOUND OR v_is_active IS DISTINCT FROM true OR v_is_free IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ไม่พบราศีนี้ในคลัง' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.apes_member_crown_preferences AS current_preference
    (user_id, western_zodiac_key, western_zodiac_source, updated_at)
  VALUES (v_user_id, p_zodiac_key, 'user_choice', now())
  ON CONFLICT (user_id) DO UPDATE
    SET western_zodiac_key = EXCLUDED.western_zodiac_key,
        western_zodiac_source = 'user_choice',
        updated_at = now();
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_set_member_western_zodiac_preference(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apes_set_member_western_zodiac_preference(text) TO authenticated;
