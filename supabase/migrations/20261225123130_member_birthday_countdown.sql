-- Reveal only a countdown to the next birthday, never the birth date itself.
-- Members can view their own countdown; other members must be accepted friends.

CREATE OR REPLACE FUNCTION public.apes_days_until_member_birthday(p_member_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_viewer_id uuid := auth.uid();
  v_birth_date date;
  v_today date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_candidate date;
  v_year integer;
  v_month integer;
  v_day integer;
  v_last_day integer;
BEGIN
  IF v_viewer_id IS NULL OR p_member_id IS NULL THEN
    RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อนตรวจสอบวันเกิด' USING ERRCODE = '42501';
  END IF;

  IF v_viewer_id <> p_member_id AND NOT EXISTS (
    SELECT 1 FROM public.profile_friendships f
    WHERE f.status = 'accepted'
      AND f.user_low = LEAST(v_viewer_id, p_member_id)
      AND f.user_high = GREATEST(v_viewer_id, p_member_id)
  ) THEN
    RETURN -1;
  END IF;

  SELECT d.birth_date INTO v_birth_date
  FROM public.member_private_details d
  WHERE d.user_id = p_member_id;

  IF v_birth_date IS NULL THEN
    RETURN -2;
  END IF;

  v_month := EXTRACT(MONTH FROM v_birth_date)::integer;
  v_day := EXTRACT(DAY FROM v_birth_date)::integer;
  v_year := EXTRACT(YEAR FROM v_today)::integer;
  v_last_day := EXTRACT(DAY FROM (make_date(v_year, v_month, 1) + interval '1 month - 1 day'))::integer;
  v_candidate := make_date(v_year, v_month, 1) + (LEAST(v_day, v_last_day) - 1);

  IF v_candidate < v_today THEN
    v_year := v_year + 1;
    v_last_day := EXTRACT(DAY FROM (make_date(v_year, v_month, 1) + interval '1 month - 1 day'))::integer;
    v_candidate := make_date(v_year, v_month, 1) + (LEAST(v_day, v_last_day) - 1);
  END IF;

  RETURN v_candidate - v_today;
END;
$function$;

REVOKE ALL ON FUNCTION public.apes_days_until_member_birthday(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apes_days_until_member_birthday(uuid) TO authenticated;
