-- Allow members to update only their self-reported occupation fields.
-- Row-level ownership remains enforced by the existing "Users update own profile" policy.
grant update (occupation_key, occupation_label)
  on table public.profiles
  to authenticated;
