-- Make the birthday crown a single, mutually exclusive member choice.

CREATE OR REPLACE FUNCTION public.apes_set_member_birthday_crown_preference(p_cosmetic_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_symbol_group text;
  v_is_free boolean;
  v_is_active boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อนเลือกมงกุฏวันเกิด' USING ERRCODE = '42501';
  END IF;

  IF p_cosmetic_key IS NULL OR btrim(p_cosmetic_key) = '' THEN
    PERFORM public.apes_set_member_crown_preference(NULL);
    PERFORM public.apes_set_member_western_zodiac_preference(NULL);
    RETURN;
  END IF;

  SELECT c.symbol_group, c.is_free, c.is_active
  INTO v_symbol_group, v_is_free, v_is_active
  FROM public.apes_zodiac_crown_catalog c
  WHERE c.cosmetic_key = p_cosmetic_key;

  IF NOT FOUND OR v_is_active IS DISTINCT FROM true OR v_is_free IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ไม่พบสัญลักษณ์นี้ในคลังมงกุฏวันเกิด' USING ERRCODE = '22023';
  END IF;

  IF v_symbol_group IN ('zodiac', 'animal') THEN
    PERFORM public.apes_set_member_crown_preference(p_cosmetic_key);
    PERFORM public.apes_set_member_western_zodiac_preference(NULL);
  ELSIF v_symbol_group = 'western_zodiac' THEN
    PERFORM public.apes_set_member_crown_preference(NULL);
    PERFORM public.apes_set_member_western_zodiac_preference(p_cosmetic_key);
  ELSE
    RAISE EXCEPTION 'ประเภทสัญลักษณ์นี้ไม่รองรับในมงกุฏวันเกิด' USING ERRCODE = '22023';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_set_member_birthday_crown_preference(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apes_set_member_birthday_crown_preference(text) TO authenticated;
