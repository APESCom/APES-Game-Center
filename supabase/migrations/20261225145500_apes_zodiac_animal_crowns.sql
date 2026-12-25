-- APES zodiac-animal crowns: public cosmetic catalogue + private-date-driven ownership.
-- The birth date remains in member_private_details; only the animal crown is public.

CREATE TABLE IF NOT EXISTS public.apes_zodiac_crown_catalog (
  cosmetic_key text PRIMARY KEY,
  animal_key text NOT NULL UNIQUE,
  animal_label text NOT NULL,
  animal_emoji text NOT NULL,
  price_gold numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_gold >= 0),
  is_free boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.apes_zodiac_crown_catalog IS
  'APES cosmetic catalogue. Zodiac crowns are free initially; price_gold/is_free support future paid cosmetics.';

INSERT INTO public.apes_zodiac_crown_catalog
  (cosmetic_key, animal_key, animal_label, animal_emoji, price_gold, is_free, is_active, sort_order)
VALUES
  ('zodiac_rat',     'rat',     'ชวด · หนู',       '🐭', 0, true, true, 1),
  ('zodiac_ox',      'ox',      'ฉลู · วัว',       '🐂', 0, true, true, 2),
  ('zodiac_tiger',   'tiger',   'ขาล · เสือ',      '🐯', 0, true, true, 3),
  ('zodiac_rabbit',  'rabbit',  'เถาะ · กระต่าย',  '🐰', 0, true, true, 4),
  ('zodiac_dragon',  'dragon',  'มะโรง · มังกร',  '🐉', 0, true, true, 5),
  ('zodiac_snake',   'snake',   'มะเส็ง · งู',     '🐍', 0, true, true, 6),
  ('zodiac_horse',   'horse',   'มะเมีย · ม้า',   '🐴', 0, true, true, 7),
  ('zodiac_goat',    'goat',    'มะแม · แพะ',      '🐐', 0, true, true, 8),
  ('zodiac_monkey',  'monkey',  'วอก · ลิง',       '🐵', 0, true, true, 9),
  ('zodiac_rooster', 'rooster', 'ระกา · ไก่',      '🐓', 0, true, true, 10),
  ('zodiac_dog',     'dog',     'จอ · สุนัข',      '🐶', 0, true, true, 11),
  ('zodiac_pig',     'pig',     'กุน · หมู',       '🐷', 0, true, true, 12)
ON CONFLICT (cosmetic_key) DO UPDATE
SET animal_key = EXCLUDED.animal_key,
    animal_label = EXCLUDED.animal_label,
    animal_emoji = EXCLUDED.animal_emoji,
    updated_at = now();

CREATE TABLE IF NOT EXISTS public.apes_member_crown_inventory (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cosmetic_key text NOT NULL REFERENCES public.apes_zodiac_crown_catalog(cosmetic_key) ON DELETE RESTRICT,
  grant_source text NOT NULL DEFAULT 'birth_year'
    CHECK (grant_source IN ('birth_year', 'purchase', 'admin_grant')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  is_equipped boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, cosmetic_key)
);

COMMENT ON TABLE public.apes_member_crown_inventory IS
  'Member cosmetic ownership. Client access is read-only; purchases and grants must be server-verified.';

CREATE UNIQUE INDEX IF NOT EXISTS apes_member_crown_one_equipped_per_user
  ON public.apes_member_crown_inventory(user_id)
  WHERE is_equipped = true;

ALTER TABLE public.apes_zodiac_crown_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apes_member_crown_inventory ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.apes_zodiac_crown_catalog FROM anon, authenticated;
GRANT SELECT ON TABLE public.apes_zodiac_crown_catalog TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can view active zodiac crown catalogue"
  ON public.apes_zodiac_crown_catalog;
CREATE POLICY "Authenticated users can view active zodiac crown catalogue"
  ON public.apes_zodiac_crown_catalog
  FOR SELECT TO authenticated
  USING (is_active = true);

REVOKE ALL ON TABLE public.apes_member_crown_inventory FROM anon, authenticated;
GRANT SELECT ON TABLE public.apes_member_crown_inventory TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can view member crown ownership"
  ON public.apes_member_crown_inventory;
CREATE POLICY "Authenticated users can view member crown ownership"
  ON public.apes_member_crown_inventory
  FOR SELECT TO authenticated
  USING (true);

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
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.birth_date IS NOT DISTINCT FROM OLD.birth_date THEN
    RETURN NEW;
  END IF;

  IF NEW.birth_date IS NULL THEN
    DELETE FROM public.apes_member_crown_inventory
    WHERE user_id = NEW.user_id AND grant_source = 'birth_year';
    RETURN NEW;
  END IF;

  -- The 12-animal sequence repeats every 12 calendar years; 1900 is the Rat year.
  -- The exact day/month is deliberately not exposed through the public inventory.
  v_cycle := ((mod(extract(year FROM NEW.birth_date)::integer - 1900, 12) + 12) % 12) + 1;
  v_cosmetic_key := (ARRAY[
    'zodiac_rat', 'zodiac_ox', 'zodiac_tiger', 'zodiac_rabbit',
    'zodiac_dragon', 'zodiac_snake', 'zodiac_horse', 'zodiac_goat',
    'zodiac_monkey', 'zodiac_rooster', 'zodiac_dog', 'zodiac_pig'
  ])[v_cycle];

  -- Remove an obsolete free birth-year grant when a member corrects their DOB.
  -- Purchased/admin-granted items are never removed by this trigger.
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

  INSERT INTO public.apes_member_crown_inventory
    (user_id, cosmetic_key, grant_source, is_equipped)
  VALUES
    (NEW.user_id, v_cosmetic_key, 'birth_year', NOT v_other_equipped)
  ON CONFLICT (user_id, cosmetic_key) DO UPDATE
    SET grant_source = CASE
          WHEN public.apes_member_crown_inventory.grant_source = 'birth_year'
            THEN 'birth_year'
          ELSE public.apes_member_crown_inventory.grant_source
        END,
        is_equipped = CASE
          WHEN public.apes_member_crown_inventory.grant_source = 'birth_year'
            THEN EXCLUDED.is_equipped
          ELSE public.apes_member_crown_inventory.is_equipped OR EXCLUDED.is_equipped
        END;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_sync_member_birth_year_crown() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS apes_member_birth_year_crown_insert
  ON public.member_private_details;
DROP TRIGGER IF EXISTS apes_member_birth_year_crown_update
  ON public.member_private_details;

CREATE TRIGGER apes_member_birth_year_crown_insert
AFTER INSERT
ON public.member_private_details
FOR EACH ROW
EXECUTE FUNCTION public.apes_sync_member_birth_year_crown();

CREATE TRIGGER apes_member_birth_year_crown_update
AFTER UPDATE OF birth_date
ON public.member_private_details
FOR EACH ROW
EXECUTE FUNCTION public.apes_sync_member_birth_year_crown();

-- Backfill all existing members; this reads DOB only inside the database and stores the derived crown.
INSERT INTO public.apes_member_crown_inventory
  (user_id, cosmetic_key, grant_source, is_equipped)
SELECT
  d.user_id,
  (ARRAY[
    'zodiac_rat', 'zodiac_ox', 'zodiac_tiger', 'zodiac_rabbit',
    'zodiac_dragon', 'zodiac_snake', 'zodiac_horse', 'zodiac_goat',
    'zodiac_monkey', 'zodiac_rooster', 'zodiac_dog', 'zodiac_pig'
  ])[(((mod(extract(year FROM d.birth_date)::integer - 1900, 12) + 12) % 12) + 1)],
  'birth_year',
  NOT EXISTS (
    SELECT 1
    FROM public.apes_member_crown_inventory i
    WHERE i.user_id = d.user_id AND i.is_equipped = true
  )
FROM public.member_private_details d
WHERE d.birth_date IS NOT NULL
ON CONFLICT (user_id, cosmetic_key) DO NOTHING;
