-- APES member profiles, friend relationships, follower counts, and private contact data.
create schema if not exists apes_internal;

alter table public.profiles
  add column if not exists cover_url text;

grant update (avatar_url, cover_url) on public.profiles to authenticated;

create table if not exists public.profile_friendships (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references auth.users(id) on delete cascade,
  user_high uuid not null references auth.users(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_friendships_distinct_users check (user_low < user_high),
  constraint profile_friendships_requester_in_pair check (requested_by = user_low or requested_by = user_high),
  constraint profile_friendships_pair_unique unique (user_low, user_high)
);
create index if not exists profile_friendships_low_status_idx on public.profile_friendships(user_low, status);
create index if not exists profile_friendships_high_status_idx on public.profile_friendships(user_high, status);
create index if not exists profile_friendships_requested_by_status_idx on public.profile_friendships(requested_by, status);

alter table public.profile_friendships enable row level security;
grant select, insert, update, delete on public.profile_friendships to authenticated;
revoke update on table public.profile_friendships from authenticated;
grant update (status, updated_at) on table public.profile_friendships to authenticated;

create policy "Members view their friendship rows"
  on public.profile_friendships for select to authenticated
  using ((select auth.uid()) = user_low or (select auth.uid()) = user_high);

create policy "Members request friendships as themselves"
  on public.profile_friendships for insert to authenticated
  with check (
    requested_by = (select auth.uid()) and status = 'pending'
    and (requested_by = user_low or requested_by = user_high)
  );

create policy "Recipients respond to pending friendship requests"
  on public.profile_friendships for update to authenticated
  using (
    status = 'pending' and requested_by <> (select auth.uid())
    and ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
  )
  with check (
    status in ('accepted','declined') and requested_by <> (select auth.uid())
    and ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
  );

create policy "Members remove their friendship rows"
  on public.profile_friendships for delete to authenticated
  using ((select auth.uid()) = user_low or (select auth.uid()) = user_high);

create table if not exists public.profile_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint profile_follows_not_self check (follower_id <> following_id)
);
create index if not exists profile_follows_following_idx on public.profile_follows(following_id, created_at desc);
create index if not exists profile_follows_follower_idx on public.profile_follows(follower_id, created_at desc);

alter table public.profile_follows enable row level security;
grant select, insert, delete on public.profile_follows to anon, authenticated;

create policy "Follower counts and rosters are public"
  on public.profile_follows for select to anon, authenticated using (true);

create policy "Members follow as themselves"
  on public.profile_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and follower_id <> following_id);

create policy "Members unfollow as themselves"
  on public.profile_follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create or replace function apes_internal.is_profile_friend(p_profile_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profile_friendships f
    where f.status = 'accepted'
      and (
        (f.user_low = auth.uid() and f.user_high = p_profile_user_id)
        or (f.user_high = auth.uid() and f.user_low = p_profile_user_id)
      )
  );
$function$;

grant usage on schema apes_internal to anon, authenticated;
revoke all on function apes_internal.is_profile_friend(uuid) from public;
grant execute on function apes_internal.is_profile_friend(uuid) to anon, authenticated;

create table if not exists public.profile_contact_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_type text not null check (contact_type in ('phone','email','line','website','other')),
  contact_value text not null check (length(btrim(contact_value)) between 1 and 200),
  visibility text not null default 'private' check (visibility in ('public','friends','private')),
  updated_at timestamptz not null default now(),
  constraint profile_contact_items_type_unique unique (user_id, contact_type)
);
create index if not exists profile_contact_items_user_idx on public.profile_contact_items(user_id);

alter table public.profile_contact_items enable row level security;
grant select, insert, update, delete on public.profile_contact_items to anon, authenticated;

create policy "Only permitted viewers can read individual contact items"
  on public.profile_contact_items for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or visibility = 'public'
    or (visibility = 'friends' and apes_internal.is_profile_friend(user_id))
  );

create policy "Members add their own contact items"
  on public.profile_contact_items for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Members update their own contact items"
  on public.profile_contact_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Members delete their own contact items"
  on public.profile_contact_items for delete to authenticated
  using (user_id = (select auth.uid()));
