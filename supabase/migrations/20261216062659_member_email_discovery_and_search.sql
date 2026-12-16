-- APES member email discovery: explicit opt-in, authenticated exact lookup and rate limiting.
alter table public.profiles
  add column if not exists allow_email_search boolean not null default false;

comment on column public.profiles.allow_email_search is
  'Member opt-in: allows exact email lookup to return this public profile in APES member search. Defaults to false.';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.apes_member_email_search_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default pg_catalog.now(),
  attempt_count integer not null default 0,
  constraint apes_member_email_search_attempt_count_nonnegative check (attempt_count >= 0)
);

revoke all on table private.apes_member_email_search_limits from public, anon, authenticated;

create or replace function public.apes_search_member_by_email(p_email text)
returns table (
  id uuid,
  display_name text,
  username text,
  avatar_url text,
  occupation_key text,
  occupation_label text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_is_owner boolean := auth.uid() = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid;
  v_email text := pg_catalog.lower(pg_catalog.btrim(case when p_email is null then '' else p_email end));
  v_now timestamptz := pg_catalog.now();
  v_attempt_count integer;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  if pg_catalog.length(v_email) > 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$' then
    return;
  end if;

  insert into private.apes_member_email_search_limits as limits
    (user_id, window_started_at, attempt_count)
  values (v_actor, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case
          when limits.window_started_at <= v_now - interval '1 hour' then v_now
          else limits.window_started_at
        end,
        attempt_count = case
          when limits.window_started_at <= v_now - interval '1 hour' then 1
          else limits.attempt_count + 1
        end
  returning attempt_count into v_attempt_count;

  if v_attempt_count > 20 then
    raise exception 'search_rate_limit_exceeded' using errcode = 'P0001';
  end if;

  return query
    select p.id, p.display_name, p.username, p.avatar_url,
           p.occupation_key, p.occupation_label
    from auth.users as u
    join public.profiles as p on p.id = u.id
    where pg_catalog.lower(u.email) = v_email
      and (p.allow_email_search is true or v_is_owner)
      and p.id <> v_actor
    limit 1;
end;
$function$;

revoke all on function public.apes_search_member_by_email(text) from public, anon, authenticated;
grant execute on function public.apes_search_member_by_email(text) to authenticated;

create or replace function public.save_my_profile_contacts_and_search(
  p_contacts jsonb,
  p_allow_email_search boolean
)
returns integer
language plpgsql
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_saved integer;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if p_allow_email_search is null then
    raise exception 'email_search_preference_required' using errcode = '22023';
  end if;

  v_saved := public.save_my_profile_contacts(p_contacts);

  update public.profiles
    set allow_email_search = p_allow_email_search
    where id = v_user_id;

  if not found then
    raise exception 'profile_not_found';
  end if;

  return v_saved;
end;
$function$;

revoke all on function public.save_my_profile_contacts_and_search(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_my_profile_contacts_and_search(jsonb, boolean) to authenticated;
