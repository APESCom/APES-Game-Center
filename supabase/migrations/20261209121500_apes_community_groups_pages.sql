-- APES Community Groups and Pages
-- Applied to project kjnhcsyknsmaxvhylzup on 2026-12-09.
-- Public directory is readable by visitors; membership/follow rows remain private to each member.

create schema if not exists apes_internal;
revoke all on schema apes_internal from public, anon, authenticated;

create table if not exists public.community_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'ทั่วไป' check (char_length(category) <= 40),
  created_by uuid not null references auth.users(id) on delete cascade,
  member_count integer not null default 0 check (member_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_groups_created_at_idx on public.community_groups (created_at desc);
create index if not exists community_groups_created_by_idx on public.community_groups (created_by);

create table if not exists public.community_group_members (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists community_group_members_user_id_idx on public.community_group_members (user_id);

create table if not exists public.community_pages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'ทั่วไป' check (char_length(category) <= 40),
  created_by uuid not null references auth.users(id) on delete cascade,
  follower_count integer not null default 0 check (follower_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_pages_created_at_idx on public.community_pages (created_at desc);
create index if not exists community_pages_created_by_idx on public.community_pages (created_by);

create table if not exists public.community_page_followers (
  page_id uuid not null references public.community_pages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  followed_at timestamptz not null default now(),
  primary key (page_id, user_id)
);
create index if not exists community_page_followers_user_id_idx on public.community_page_followers (user_id);

create or replace function apes_internal.sync_community_group_member_count()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    update public.community_groups
       set member_count = member_count + 1, updated_at = clock_timestamp()
     where id = new.group_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_groups
       set member_count = greatest(member_count - 1, 0), updated_at = clock_timestamp()
     where id = old.group_id;
    return old;
  end if;
  return null;
end;
$function$;

create or replace function apes_internal.sync_community_page_follower_count()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    update public.community_pages
       set follower_count = follower_count + 1, updated_at = clock_timestamp()
     where id = new.page_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_pages
       set follower_count = greatest(follower_count - 1, 0), updated_at = clock_timestamp()
     where id = old.page_id;
    return old;
  end if;
  return null;
end;
$function$;

revoke all on function apes_internal.sync_community_group_member_count() from public, anon, authenticated;
revoke all on function apes_internal.sync_community_page_follower_count() from public, anon, authenticated;

drop trigger if exists community_group_member_count_trigger on public.community_group_members;
create trigger community_group_member_count_trigger
after insert or delete on public.community_group_members
for each row execute function apes_internal.sync_community_group_member_count();

drop trigger if exists community_page_follower_count_trigger on public.community_page_followers;
create trigger community_page_follower_count_trigger
after insert or delete on public.community_page_followers
for each row execute function apes_internal.sync_community_page_follower_count();

alter table public.community_groups enable row level security;
alter table public.community_group_members enable row level security;
alter table public.community_pages enable row level security;
alter table public.community_page_followers enable row level security;

revoke all on table public.community_groups from anon, authenticated;
revoke all on table public.community_group_members from anon, authenticated;
revoke all on table public.community_pages from anon, authenticated;
revoke all on table public.community_page_followers from anon, authenticated;

grant select on table public.community_groups to anon, authenticated;
grant insert (name, description, category, created_by), update (name, description, category), delete
  on table public.community_groups to authenticated;
grant select, insert (group_id, user_id, role), delete
  on table public.community_group_members to authenticated;

grant select on table public.community_pages to anon, authenticated;
grant insert (name, description, category, created_by), update (name, description, category), delete
  on table public.community_pages to authenticated;
grant select, insert (page_id, user_id), delete
  on table public.community_page_followers to authenticated;

drop policy if exists "Anyone can view community groups" on public.community_groups;
create policy "Anyone can view community groups" on public.community_groups
  for select to anon, authenticated using (true);

drop policy if exists "Members create groups as themselves" on public.community_groups;
create policy "Members create groups as themselves" on public.community_groups
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "Group owners update their groups" on public.community_groups;
create policy "Group owners update their groups" on public.community_groups
  for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists "Group owners delete their groups" on public.community_groups;
create policy "Group owners delete their groups" on public.community_groups
  for delete to authenticated using (created_by = (select auth.uid()));

drop policy if exists "Members view their own group memberships" on public.community_group_members;
create policy "Members view their own group memberships" on public.community_group_members
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Members join public groups or own created groups" on public.community_group_members;
create policy "Members join public groups or own created groups" on public.community_group_members
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (role = 'member' and exists (
        select 1 from public.community_groups g where g.id = group_id
      ))
      or
      (role = 'owner' and exists (
        select 1 from public.community_groups g
        where g.id = group_id and g.created_by = (select auth.uid())
      ))
    )
  );

drop policy if exists "Members leave groups they joined" on public.community_group_members;
create policy "Members leave groups they joined" on public.community_group_members
  for delete to authenticated using (user_id = (select auth.uid()) and role = 'member');

drop policy if exists "Anyone can view community pages" on public.community_pages;
create policy "Anyone can view community pages" on public.community_pages
  for select to anon, authenticated using (true);

drop policy if exists "Members create pages as themselves" on public.community_pages;
create policy "Members create pages as themselves" on public.community_pages
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "Page owners update their pages" on public.community_pages;
create policy "Page owners update their pages" on public.community_pages
  for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists "Page owners delete their pages" on public.community_pages;
create policy "Page owners delete their pages" on public.community_pages
  for delete to authenticated using (created_by = (select auth.uid()));

drop policy if exists "Members view their own page follows" on public.community_page_followers;
create policy "Members view their own page follows" on public.community_page_followers
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Members follow pages as themselves" on public.community_page_followers;
create policy "Members follow pages as themselves" on public.community_page_followers
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.community_pages p where p.id = page_id)
  );

drop policy if exists "Members unfollow pages they follow" on public.community_page_followers;
create policy "Members unfollow pages they follow" on public.community_page_followers
  for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.create_community_group(
  p_name text, p_description text default '', p_category text default 'ทั่วไป'
)
returns uuid language plpgsql security invoker set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_group_id uuid;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2
     or char_length(btrim(coalesce(p_name, ''))) > 60 then
    raise exception 'group_name_must_be_2_to_60_characters';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'group_description_too_long';
  end if;

  insert into public.community_groups (name, description, category, created_by)
  values (
    btrim(p_name), coalesce(btrim(p_description), ''),
    left(coalesce(nullif(btrim(p_category), ''), 'ทั่วไป'), 40), v_user_id
  )
  returning id into v_group_id;

  insert into public.community_group_members (group_id, user_id, role)
  values (v_group_id, v_user_id, 'owner');
  return v_group_id;
end;
$function$;

revoke all on function public.create_community_group(text, text, text) from public, anon;
grant execute on function public.create_community_group(text, text, text) to authenticated;

comment on table public.community_groups is 'Public APES community groups. Member count is maintained by a server-side trigger.';
comment on table public.community_group_members is 'Membership rows for APES community groups. Members can read only their own membership.';
comment on table public.community_pages is 'Public APES community pages. Follower count is maintained by a server-side trigger.';
comment on table public.community_page_followers is 'Page follows. Members can read only their own follow rows.';
