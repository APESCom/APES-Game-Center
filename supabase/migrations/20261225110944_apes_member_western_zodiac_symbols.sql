-- Optional Western zodiac badges calculated from private date of birth.
-- Each member's selected sign is public as a cosmetic key; the DOB stays private.

ALTER TABLE public.apes_zodiac_crown_catalog
  DROP CONSTRAINT IF EXISTS apes_zodiac_crown_catalog_symbol_group_check;

ALTER TABLE public.apes_zodiac_crown_catalog
  ADD CONSTRAINT apes_zodiac_crown_catalog_symbol_group_check
  CHECK (symbol_group IN ('zodiac', 'animal', 'western_zodiac'));

INSERT INTO public.apes_zodiac_crown_catalog
  (cosmetic_key, animal_key, animal_label, animal_emoji, price_gold, is_free, is_active, sort_order, symbol_group)
VALUES
  ('western_zodiac_aries',       'western_aries',       'ราศีเมษ · Aries',       '♈', 0, true, true, 22, 'western_zodiac'),
  ('western_zodiac_taurus',      'western_taurus',      'ราศีพฤษภ · Taurus',    '♉', 0, true, true, 23, 'western_zodiac'),
  ('western_zodiac_gemini',      'western_gemini',      'ราศีเมถุน · Gemini',    '♊', 0, true, true, 24, 'western_zodiac'),
  ('western_zodiac_cancer',      'western_cancer',      'ราศีกรกฎ · Cancer',     '♋', 0, true, true, 25, 'western_zodiac'),
  ('western_zodiac_leo',         'western_leo',         'ราศีสิงห์ · Leo',       '♌', 0, true, true, 26, 'western_zodiac'),
  ('western_zodiac_virgo',       'western_virgo',       'ราศีกันย์ · Virgo',     '♍', 0, true, true, 27, 'western_zodiac'),
  ('western_zodiac_libra',       'western_libra',       'ราศีตุลย์ · Libra',     '♎', 0, true, true, 28, 'western_zodiac'),
  ('western_zodiac_scorpio',     'western_scorpio',     'ราศีพิจิก · Scorpio',   '♏', 0, true, true, 29, 'western_zodiac'),
  ('western_zodiac_sagittarius', 'western_sagittarius', 'ราศีธนู · Sagittarius','♐', 0, true, true, 30, 'western_zodiac'),
  ('western_zodiac_capricorn',   'western_capricorn',   'ราศีมังกร · Capricorn','♑', 0, true, true, 31, 'western_zodiac'),
  ('western_zodiac_aquarius',    'western_aquarius',    'ราศีกุมภ์ · Aquarius',  '♒', 0, true, true, 32, 'western_zodiac'),
  ('western_zodiac_pisces',      'western_pisces',      'ราศีมีน · Pisces',      '♓', 0, true, true, 33, 'western_zodiac')
ON CONFLICT (cosmetic_key) DO UPDATE
SET animal_key = EXCLUDED.animal_key,
    animal_label = EXCLUDED.animal_label,
    animal_emoji = EXCLUDED.animal_emoji,
    price_gold = EXCLUDED.price_gold,
    is_free = EXCLUDED.is_free,
    is_active = EXCLUDED.is_active,
    symbol_group = EXCLUDED.symbol_group,
    updated_at = now();

ALTER TABLE public.apes_member_crown_preferences
  ADD COLUMN IF NOT EXISTS western_zodiac_key text
    REFERENCES public.apes_zodiac_crown_catalog(cosmetic_key) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS western_zodiac_source text NOT NULL DEFAULT 'birth_date';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.apes_member_crown_preferences'::regclass
      AND conname = 'apes_member_crown_preferences_western_source_check'
  ) THEN
    ALTER TABLE public.apes_member_crown_preferences
      ADD CONSTRAINT apes_member_crown_preferences_western_source_check
      CHECK (western_zodiac_source IN ('birth_date', 'user_choice'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.apes_western_zodiac_for_date(p_birth_date date)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public
AS $function$
  SELECT CASE
    WHEN p_birth_date IS NULL THEN NULL
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) >= 1222
      OR (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) <= 119
      THEN 'western_zodiac_capricorn'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 120 AND 218
      THEN 'western_zodiac_aquarius'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 219 AND 320
      THEN 'western_zodiac_pisces'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 321 AND 419
      THEN 'western_zodiac_aries'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 420 AND 520
      THEN 'western_zodiac_taurus'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 521 AND 620
      THEN 'western_zodiac_gemini'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 621 AND 722
      THEN 'western_zodiac_cancer'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 723 AND 822
      THEN 'western_zodiac_leo'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 823 AND 922
      THEN 'western_zodiac_virgo'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 923 AND 1022
      THEN 'western_zodiac_libra'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 1023 AND 1121
      THEN 'western_zodiac_scorpio'
    WHEN (extract(month FROM p_birth_date)::integer * 100 + extract(day FROM p_birth_date)::integer) BETWEEN 1122 AND 1221
      THEN 'western_zodiac_sagittarius'
    ELSE NULL
  END;
$function$;

REVOKE ALL ON FUNCTION public.apes_western_zodiac_for_date(date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apes_sync_member_western_zodiac()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_zodiac_key text;
BEGIN
  v_zodiac_key := public.apes_western_zodiac_for_date(NEW.birth_date);

  INSERT INTO public.apes_member_crown_preferences AS current_preference
    (user_id, western_zodiac_key, western_zodiac_source)
  VALUES
    (NEW.user_id, v_zodiac_key, 'birth_date')
  ON CONFLICT (user_id) DO UPDATE
    SET western_zodiac_key = EXCLUDED.western_zodiac_key,
        western_zodiac_source = 'birth_date',
        updated_at = now()
    WHERE current_preference.western_zodiac_source = 'birth_date';

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_sync_member_western_zodiac() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS apes_member_western_zodiac_insert
  ON public.member_private_details;
DROP TRIGGER IF EXISTS apes_member_western_zodiac_update
  ON public.member_private_details;

CREATE TRIGGER apes_member_western_zodiac_insert
AFTER INSERT
ON public.member_private_details
FOR EACH ROW
EXECUTE FUNCTION public.apes_sync_member_western_zodiac();

CREATE TRIGGER apes_member_western_zodiac_update
AFTER UPDATE OF birth_date
ON public.member_private_details
FOR EACH ROW
WHEN (OLD.birth_date IS DISTINCT FROM NEW.birth_date)
EXECUTE FUNCTION public.apes_sync_member_western_zodiac();

-- Backfill current members. Manual preferences, including hidden signs, are preserved.
INSERT INTO public.apes_member_crown_preferences AS current_preference
  (user_id, western_zodiac_key, western_zodiac_source)
SELECT
  d.user_id,
  public.apes_western_zodiac_for_date(d.birth_date),
  'birth_date'
FROM public.member_private_details d
WHERE d.birth_date IS NOT NULL
ON CONFLICT (user_id) DO UPDATE
  SET western_zodiac_key = EXCLUDED.western_zodiac_key,
      western_zodiac_source = 'birth_date',
      updated_at = now()
  WHERE current_preference.western_zodiac_source = 'birth_date';

CREATE OR REPLACE FUNCTION public.apes_set_member_western_zodiac_preference(p_zodiac_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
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
