-- Voluntary member animal-symbol choices.
-- Birth dates remain private; only the chosen cosmetic key is public.

ALTER TABLE public.apes_zodiac_crown_catalog
  ADD COLUMN IF NOT EXISTS symbol_group text NOT NULL DEFAULT 'zodiac';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.apes_zodiac_crown_catalog'::regclass
      AND conname = 'apes_zodiac_crown_catalog_symbol_group_check'
  ) THEN
    ALTER TABLE public.apes_zodiac_crown_catalog
      ADD CONSTRAINT apes_zodiac_crown_catalog_symbol_group_check
      CHECK (symbol_group IN ('zodiac', 'animal'));
  END IF;
END
$$;

UPDATE public.apes_zodiac_crown_catalog
SET symbol_group = 'zodiac'
WHERE cosmetic_key LIKE 'zodiac_%' AND symbol_group <> 'zodiac';

INSERT INTO public.apes_zodiac_crown_catalog
  (cosmetic_key, animal_key, animal_label, animal_emoji, price_gold, is_free, is_active, sort_order, symbol_group)
VALUES
  ('animal_bear',    'bear',    'หมี',       '🐻', 0, true, true, 13, 'animal'),
  ('animal_panda',   'panda',   'แพนด้า',    '🐼', 0, true, true, 14, 'animal'),
  ('animal_raccoon', 'raccoon', 'แรคคูน',    '🦝', 0, true, true, 15, 'animal'),
  ('animal_lion',    'lion',    'สิงโต',     '🦁', 0, true, true, 16, 'animal'),
  ('animal_giraffe', 'giraffe', 'ยีราฟ',    '🦒', 0, true, true, 17, 'animal'),
  ('animal_naga',    'naga',    'พญานาค',    '🐍', 0, true, true, 18, 'animal'),
  ('animal_crab',    'crab',    'ปู',        '🦀', 0, true, true, 19, 'animal'),
  ('animal_koala',   'koala',   'โคอาล่า',   '🐨', 0, true, true, 20, 'animal'),
  ('animal_deer',    'deer',    'กวางเขายาว', '🦌', 0, true, true, 21, 'animal')
ON CONFLICT (cosmetic_key) DO UPDATE
SET animal_key = EXCLUDED.animal_key,
    animal_label = EXCLUDED.animal_label,
    animal_emoji = EXCLUDED.animal_emoji,
    is_free = EXCLUDED.is_free,
    is_active = EXCLUDED.is_active,
    symbol_group = EXCLUDED.symbol_group,
    updated_at = now();

ALTER TABLE public.apes_member_crown_inventory
  DROP CONSTRAINT IF EXISTS apes_member_crown_inventory_grant_source_check;
ALTER TABLE public.apes_member_crown_inventory
  ADD CONSTRAINT apes_member_crown_inventory_grant_source_check
  CHECK (grant_source IN ('birth_year', 'purchase', 'admin_grant', 'free_choice'));

CREATE TABLE IF NOT EXISTS public.apes_member_crown_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cosmetic_key text NULL REFERENCES public.apes_zodiac_crown_catalog(cosmetic_key) ON DELETE SET NULL,
  preference_source text NOT NULL DEFAULT 'birth_year'
    CHECK (preference_source IN ('birth_year', 'user_choice')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.apes_member_crown_preferences IS
  'Publicly visible cosmetic choice only. Birth dates remain private; members can choose an animal symbol or hide it.';

ALTER TABLE public.apes_member_crown_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.apes_member_crown_preferences FROM anon, authenticated;
GRANT SELECT ON TABLE public.apes_member_crown_preferences TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can view member crown preferences"
  ON public.apes_member_crown_preferences;
CREATE POLICY "Authenticated users can view member crown preferences"
  ON public.apes_member_crown_preferences
  FOR SELECT TO authenticated
  USING (true);

INSERT INTO public.apes_member_crown_preferences (user_id, cosmetic_key, preference_source)
SELECT DISTINCT ON (i.user_id)
  i.user_id,
  i.cosmetic_key,
  CASE WHEN i.grant_source = 'birth_year' THEN 'birth_year' ELSE 'user_choice' END
FROM public.apes_member_crown_inventory i
WHERE i.is_equipped = true
ORDER BY i.user_id, i.granted_at DESC
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.apes_sync_member_birth_year_crown()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_cycle integer;
  v_cosmetic_key text;
  v_other_equipped boolean;
  v_manual_choice boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.birth_date IS NOT DISTINCT FROM OLD.birth_date THEN
    RETURN NEW;
  END IF;

  IF NEW.birth_date IS NULL THEN
    DELETE FROM public.apes_member_crown_inventory
    WHERE user_id = NEW.user_id AND grant_source = 'birth_year';

    UPDATE public.apes_member_crown_preferences
    SET cosmetic_key = NULL, updated_at = now()
    WHERE user_id = NEW.user_id AND preference_source = 'birth_year';
    RETURN NEW;
  END IF;

  v_cycle := ((mod(extract(year FROM NEW.birth_date)::integer - 1900, 12) + 12) % 12) + 1;
  v_cosmetic_key := (ARRAY[
    'zodiac_rat', 'zodiac_ox', 'zodiac_tiger', 'zodiac_rabbit',
    'zodiac_dragon', 'zodiac_snake', 'zodiac_horse', 'zodiac_goat',
    'zodiac_monkey', 'zodiac_rooster', 'zodiac_dog', 'zodiac_pig'
  ])[v_cycle];

  DELETE FROM public.apes_member_crown_inventory
  WHERE user_id = NEW.user_id
    AND grant_source = 'birth_year'
    AND cosmetic_key <> v_cosmetic_key;

  SELECT EXISTS (
    SELECT 1
    FROM public.apes_member_crown_inventory i
    WHERE i.user_id = NEW.user_id
      AND i.is_equipped = true
      AND i.cosmetic_key <> v_cosmetic_key
  ) INTO v_other_equipped;

  SELECT COALESCE((
    SELECT p.preference_source = 'user_choice'
    FROM public.apes_member_crown_preferences p
    WHERE p.user_id = NEW.user_id
  ), false) INTO v_manual_choice;

  INSERT INTO public.apes_member_crown_inventory AS current_inventory
    (user_id, cosmetic_key, grant_source, is_equipped)
  VALUES
    (NEW.user_id, v_cosmetic_key, 'birth_year', NOT (v_other_equipped OR v_manual_choice))
  ON CONFLICT (user_id, cosmetic_key) DO UPDATE
    SET grant_source = CASE
          WHEN current_inventory.grant_source = 'birth_year'
            THEN 'birth_year'
          ELSE current_inventory.grant_source
        END,
        is_equipped = CASE
          WHEN current_inventory.grant_source = 'birth_year'
            THEN EXCLUDED.is_equipped
          ELSE current_inventory.is_equipped OR EXCLUDED.is_equipped
        END;

  INSERT INTO public.apes_member_crown_preferences AS current_preference
    (user_id, cosmetic_key, preference_source)
  VALUES
    (NEW.user_id, v_cosmetic_key, 'birth_year')
  ON CONFLICT (user_id) DO UPDATE
    SET cosmetic_key = EXCLUDED.cosmetic_key,
        updated_at = now()
    WHERE current_preference.preference_source = 'birth_year';

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_sync_member_birth_year_crown() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apes_set_member_crown_preference(p_cosmetic_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_free boolean;
  v_is_active boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อนเลือกสัญลักษณ์' USING ERRCODE = '42501';
  END IF;

  IF p_cosmetic_key IS NULL OR btrim(p_cosmetic_key) = '' THEN
    UPDATE public.apes_member_crown_inventory
    SET is_equipped = false
    WHERE user_id = v_user_id AND is_equipped = true;

    INSERT INTO public.apes_member_crown_preferences AS current_preference
      (user_id, cosmetic_key, preference_source, updated_at)
    VALUES (v_user_id, NULL, 'user_choice', now())
    ON CONFLICT (user_id) DO UPDATE
      SET cosmetic_key = NULL,
          preference_source = 'user_choice',
          updated_at = now();
    RETURN;
  END IF;

  SELECT c.is_free, c.is_active
  INTO v_is_free, v_is_active
  FROM public.apes_zodiac_crown_catalog c
  WHERE c.cosmetic_key = p_cosmetic_key;

  IF NOT FOUND OR v_is_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ไม่พบสัญลักษณ์นี้ในคลัง' USING ERRCODE = '22023';
  END IF;

  IF v_is_free THEN
    INSERT INTO public.apes_member_crown_inventory AS current_inventory
      (user_id, cosmetic_key, grant_source, is_equipped)
    VALUES (v_user_id, p_cosmetic_key, 'free_choice', false)
    ON CONFLICT (user_id, cosmetic_key) DO UPDATE
      SET grant_source = CASE
            WHEN current_inventory.grant_source = 'birth_year' THEN 'free_choice'
            ELSE current_inventory.grant_source
          END,
          is_equipped = false;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.apes_member_crown_inventory i
    WHERE i.user_id = v_user_id AND i.cosmetic_key = p_cosmetic_key
  ) THEN
    RAISE EXCEPTION 'สมาชิกยังไม่ได้เป็นเจ้าของสัญลักษณ์นี้' USING ERRCODE = '42501';
  END IF;

  UPDATE public.apes_member_crown_inventory
  SET is_equipped = false
  WHERE user_id = v_user_id AND is_equipped = true;

  UPDATE public.apes_member_crown_inventory
  SET is_equipped = true
  WHERE user_id = v_user_id AND cosmetic_key = p_cosmetic_key;

  INSERT INTO public.apes_member_crown_preferences AS current_preference
    (user_id, cosmetic_key, preference_source, updated_at)
  VALUES (v_user_id, p_cosmetic_key, 'user_choice', now())
  ON CONFLICT (user_id) DO UPDATE
    SET cosmetic_key = EXCLUDED.cosmetic_key,
        preference_source = 'user_choice',
        updated_at = now();
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_set_member_crown_preference(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apes_set_member_crown_preference(text) TO authenticated;
