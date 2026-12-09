-- APES Group experience: privacy, member moderation, posts, comments and reactions.
-- Safe to run once after 20261209121500_apes_community_groups_pages.sql.

create or replace function apes_internal.is_community_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and exists (
  select 1 from public.community_group_members m
  where m.group_id=p_group_id and m.user_id=auth.uid()
); $$;

create or replace function apes_internal.is_community_group_manager(p_group_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and (
  exists (select 1 from public.community_groups g where g.id=p_group_id and g.created_by=auth.uid())
  or exists (select 1 from public.community_group_members m where m.group_id=p_group_id
             and m.user_id=auth.uid() and m.role in ('owner','moderator'))
); $$;

create or replace function apes_internal.is_community_group_owner(p_group_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and exists (
  select 1 from public.community_groups g where g.id=p_group_id and g.created_by=auth.uid()
); $$;

revoke all on function apes_internal.is_community_group_member(uuid) from public;
revoke all on function apes_internal.is_community_group_manager(uuid) from public;
revoke all on function apes_internal.is_community_group_owner(uuid) from public;
grant execute on function apes_internal.is_community_group_member(uuid) to anon, authenticated;
grant execute on function apes_internal.is_community_group_manager(uuid) to authenticated;
grant execute on function apes_internal.is_community_group_owner(uuid) to authenticated;
grant usage on schema apes_internal to anon,authenticated;

alter table public.community_groups
  add column if not exists privacy text not null default 'public' check (privacy in ('public','private')),
  add column if not exists visibility text not null default 'visible' check (visibility in ('visible','hidden')),
  add column if not exists require_post_approval boolean not null default false,
  add column if not exists allow_member_posts boolean not null default true;
grant insert(name,description,category,created_by,privacy,visibility,require_post_approval,allow_member_posts)
on public.community_groups to authenticated;

drop policy if exists "Anyone can view community groups" on public.community_groups;
drop policy if exists "Visible groups and members can view group details" on public.community_groups;
drop policy if exists "Visible groups and signed-in users can view group details" on public.community_groups;
create policy "Visible groups and signed-in users can view group details" on public.community_groups
for select to anon, authenticated
using (visibility='visible' or (select auth.uid()) is not null
  or created_by=(select auth.uid()) or apes_internal.is_community_group_member(id));
grant update (name,description,category,privacy,visibility,require_post_approval,allow_member_posts)
on public.community_groups to authenticated;

drop policy if exists "Members view their own group memberships" on public.community_group_members;
drop policy if exists "Members can view group rosters" on public.community_group_members;
create policy "Members can view group rosters" on public.community_group_members
for select to authenticated using (user_id=(select auth.uid()) or apes_internal.is_community_group_member(group_id));

drop policy if exists "Members join public groups or own created groups" on public.community_group_members;
drop policy if exists "Members join public groups or owners create groups" on public.community_group_members;
create policy "Members join public groups or owners create groups" on public.community_group_members
for insert to authenticated with check (
  (user_id=(select auth.uid()) and role='member' and exists
    (select 1 from public.community_groups g where g.id=group_id and g.privacy='public'))
  or (user_id=(select auth.uid()) and role='owner' and exists
    (select 1 from public.community_groups g where g.id=group_id and g.created_by=(select auth.uid())))
  or (role='member' and apes_internal.is_community_group_manager(group_id))
);

drop policy if exists "Members leave groups they joined" on public.community_group_members;
drop policy if exists "Members and group managers can remove memberships" on public.community_group_members;
create policy "Members and group managers can remove memberships" on public.community_group_members
for delete to authenticated using (
  (user_id=(select auth.uid()) and role='member')
  or (user_id<>(select auth.uid()) and role='member' and apes_internal.is_community_group_manager(group_id))
  or (user_id<>(select auth.uid()) and role='moderator' and apes_internal.is_community_group_owner(group_id))
);

drop policy if exists "Only group owner can assign moderators" on public.community_group_members;
create policy "Only group owner can assign moderators" on public.community_group_members
for update to authenticated
using (apes_internal.is_community_group_owner(group_id) and role in ('member','moderator'))
with check (apes_internal.is_community_group_owner(group_id) and role in ('member','moderator'));
grant update(role) on public.community_group_members to authenticated;

create table if not exists public.community_group_join_requests(
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
create index if not exists community_group_join_requests_group_status_idx
on public.community_group_join_requests(group_id,status,created_at desc);
create index if not exists community_group_join_requests_user_idx
on public.community_group_join_requests(user_id);
alter table public.community_group_join_requests enable row level security;
revoke all on public.community_group_join_requests from anon,authenticated;
grant select,insert,delete on public.community_group_join_requests to authenticated;
grant update(status) on public.community_group_join_requests to authenticated;
drop policy if exists "Applicants and group managers view join requests" on public.community_group_join_requests;
create policy "Applicants and group managers view join requests" on public.community_group_join_requests
for select to authenticated using(user_id=(select auth.uid()) or apes_internal.is_community_group_manager(group_id));
drop policy if exists "Members request access to private groups" on public.community_group_join_requests;
create policy "Members request access to private groups" on public.community_group_join_requests
for insert to authenticated with check(
  user_id=(select auth.uid()) and status='pending'
  and not apes_internal.is_community_group_member(group_id)
  and exists(select 1 from public.community_groups g where g.id=group_id and g.privacy='private')
);
drop policy if exists "Applicants cancel pending requests" on public.community_group_join_requests;
create policy "Applicants cancel pending requests" on public.community_group_join_requests
for delete to authenticated using(user_id=(select auth.uid()) and status='pending');
drop policy if exists "Group managers review join requests" on public.community_group_join_requests;
create policy "Group managers review join requests" on public.community_group_join_requests
for update to authenticated
using(apes_internal.is_community_group_manager(group_id) and status='pending')
with check(apes_internal.is_community_group_manager(group_id) and status in ('approved','rejected'));

drop function if exists public.create_community_group(text,text,text,text,text,boolean,boolean);
create or replace function public.create_community_group(
  p_name text,p_description text default '',p_category text default 'ทั่วไป',
  p_privacy text default 'public',p_visibility text default 'visible',
  p_require_post_approval boolean default false,p_allow_member_posts boolean default true
) returns uuid language plpgsql security invoker set search_path=''
as $$
declare v_user_id uuid:=auth.uid(); v_group_id uuid;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'invalid_group_name'; end if;
  if char_length(coalesce(p_description,''))>500 then raise exception 'group_description_too_long'; end if;
  if coalesce(p_privacy,'public') not in ('public','private') then raise exception 'invalid_group_privacy'; end if;
  if coalesce(p_visibility,'visible') not in ('visible','hidden') then raise exception 'invalid_group_visibility'; end if;
  insert into public.community_groups(name,description,category,created_by,privacy,visibility,require_post_approval,allow_member_posts)
  values(btrim(p_name),coalesce(btrim(p_description),''),left(coalesce(nullif(btrim(p_category),''),'ทั่วไป'),40),
    v_user_id,coalesce(p_privacy,'public'),coalesce(p_visibility,'visible'),
    coalesce(p_require_post_approval,false),coalesce(p_allow_member_posts,true))
  returning id into v_group_id;
  insert into public.community_group_members(group_id,user_id,role) values(v_group_id,v_user_id,'owner');
  return v_group_id;
end; $$;
revoke all on function public.create_community_group(text,text,text) from public,anon,authenticated;
revoke all on function public.create_community_group(text,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function public.create_community_group(text,text,text,text,text,boolean,boolean) to authenticated;

create table if not exists public.community_group_posts(
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 3000),
  status text not null default 'published' check(status in ('published','pending','rejected')),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_group_posts_feed_idx on public.community_group_posts(group_id,is_pinned desc,created_at desc);
create index if not exists community_group_posts_author_idx on public.community_group_posts(author_id);
create or replace function apes_internal.set_community_group_post_status()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_approval boolean; v_owner uuid;
begin
  select require_post_approval,created_by into v_approval,v_owner from public.community_groups where id=new.group_id;
  if coalesce(v_approval,false) and new.author_id<>v_owner
     and not apes_internal.is_community_group_manager(new.group_id) then new.status:='pending';
  else new.status:='published'; end if;
  new.is_pinned:=false; return new;
end; $$;
revoke all on function apes_internal.set_community_group_post_status() from public,anon,authenticated;
drop trigger if exists community_group_post_status_trigger on public.community_group_posts;
create trigger community_group_post_status_trigger before insert on public.community_group_posts
for each row execute function apes_internal.set_community_group_post_status();

alter table public.community_group_posts enable row level security;
revoke all on public.community_group_posts from anon,authenticated;
grant select on public.community_group_posts to anon,authenticated;
grant insert(group_id,author_id,body) on public.community_group_posts to authenticated;
grant update(body,is_pinned,status) on public.community_group_posts to authenticated;
grant delete on public.community_group_posts to authenticated;
drop policy if exists "Readers see published posts in public groups" on public.community_group_posts;
create policy "Readers see published posts in public groups" on public.community_group_posts
for select to anon,authenticated using(
  (status='published' and exists(select 1 from public.community_groups g
    where g.id=group_id and g.privacy='public' and g.visibility='visible'))
  or (status='published' and apes_internal.is_community_group_member(group_id))
  or author_id=(select auth.uid()) or apes_internal.is_community_group_manager(group_id)
);
drop policy if exists "Group members publish or submit posts" on public.community_group_posts;
create policy "Group members publish or submit posts" on public.community_group_posts
for insert to authenticated with check(
  author_id=(select auth.uid()) and apes_internal.is_community_group_member(group_id)
  and exists(select 1 from public.community_groups g where g.id=group_id
             and (g.allow_member_posts or apes_internal.is_community_group_manager(group_id)))
);
drop policy if exists "Authors edit their own published posts" on public.community_group_posts;
create policy "Authors edit their own published posts" on public.community_group_posts
for update to authenticated
using(author_id=(select auth.uid()) and status='published')
with check(author_id=(select auth.uid()) and status='published');
drop policy if exists "Authors and moderators delete posts" on public.community_group_posts;
create policy "Authors and moderators delete posts" on public.community_group_posts
for delete to authenticated using(author_id=(select auth.uid()) or apes_internal.is_community_group_manager(group_id));
drop policy if exists "Group managers pin posts" on public.community_group_posts;
create policy "Group managers pin posts" on public.community_group_posts
for update to authenticated using(apes_internal.is_community_group_manager(group_id))
with check(apes_internal.is_community_group_manager(group_id));

create table if not exists public.community_group_post_comments(
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_group_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_group_post_comments_post_idx on public.community_group_post_comments(post_id,created_at asc);
create index if not exists community_group_post_comments_author_idx on public.community_group_post_comments(author_id);
alter table public.community_group_post_comments enable row level security;
revoke all on public.community_group_post_comments from anon,authenticated;
grant select on public.community_group_post_comments to anon,authenticated;
grant insert(post_id,author_id,body) on public.community_group_post_comments to authenticated;
grant update(body) on public.community_group_post_comments to authenticated;
grant delete on public.community_group_post_comments to authenticated;
drop policy if exists "Readers see comments on readable posts" on public.community_group_post_comments;
create policy "Readers see comments on readable posts" on public.community_group_post_comments
for select to anon,authenticated using(exists(select 1 from public.community_group_posts p
  where p.id=post_id and p.status='published') or author_id=(select auth.uid()));
drop policy if exists "Members comment on published group posts" on public.community_group_post_comments;
create policy "Members comment on published group posts" on public.community_group_post_comments
for insert to authenticated with check(author_id=(select auth.uid()) and exists(
  select 1 from public.community_group_posts p where p.id=post_id and p.status='published'
  and apes_internal.is_community_group_member(p.group_id)));
drop policy if exists "Authors edit their own comments" on public.community_group_post_comments;
create policy "Authors edit their own comments" on public.community_group_post_comments
for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
drop policy if exists "Authors and moderators delete comments" on public.community_group_post_comments;
create policy "Authors and moderators delete comments" on public.community_group_post_comments
for delete to authenticated using(author_id=(select auth.uid()) or exists(
  select 1 from public.community_group_posts p where p.id=post_id
  and apes_internal.is_community_group_manager(p.group_id)));

create table if not exists public.community_group_post_reactions(
  post_id uuid not null references public.community_group_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null default 'like' check(reaction in ('like','love','celebrate')),
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create index if not exists community_group_post_reactions_user_idx on public.community_group_post_reactions(user_id);
alter table public.community_group_post_reactions enable row level security;
revoke all on public.community_group_post_reactions from anon,authenticated;
grant select on public.community_group_post_reactions to anon,authenticated;
grant insert(post_id,user_id,reaction) on public.community_group_post_reactions to authenticated;
grant delete on public.community_group_post_reactions to authenticated;
drop policy if exists "Readers see reactions on readable posts" on public.community_group_post_reactions;
create policy "Readers see reactions on readable posts" on public.community_group_post_reactions
for select to anon,authenticated using(exists(select 1 from public.community_group_posts p
  where p.id=post_id and p.status='published'));
drop policy if exists "Members react to group posts" on public.community_group_post_reactions;
create policy "Members react to group posts" on public.community_group_post_reactions
for insert to authenticated with check(user_id=(select auth.uid()) and exists(
  select 1 from public.community_group_posts p where p.id=post_id and p.status='published'
  and apes_internal.is_community_group_member(p.group_id)));
drop policy if exists "Members remove their own reactions" on public.community_group_post_reactions;
create policy "Members remove their own reactions" on public.community_group_post_reactions
for delete to authenticated using(user_id=(select auth.uid()));

create or replace function public.review_community_group_join_request(p_group_id uuid,p_user_id uuid,p_approve boolean)
returns void language plpgsql security invoker set search_path=''
as $$
begin
  if auth.uid() is null or not apes_internal.is_community_group_manager(p_group_id) then
    raise exception 'not_authorized_to_review_group_requests'; end if;
  update public.community_group_join_requests set status=case when p_approve then 'approved' else 'rejected' end
  where group_id=p_group_id and user_id=p_user_id and status='pending';
  if not found then raise exception 'pending_join_request_not_found'; end if;
  if p_approve then
    insert into public.community_group_members(group_id,user_id,role) values(p_group_id,p_user_id,'member')
    on conflict(group_id,user_id) do nothing;
  end if;
end; $$;
revoke all on function public.review_community_group_join_request(uuid,uuid,boolean) from public,anon;
grant execute on function public.review_community_group_join_request(uuid,uuid,boolean) to authenticated;

create or replace function public.set_community_group_post_pinned(p_post_id uuid,p_pinned boolean)
returns void language plpgsql security invoker set search_path=''
as $$
declare v_group_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select group_id into v_group_id from public.community_group_posts where id=p_post_id;
  if v_group_id is null or not apes_internal.is_community_group_manager(v_group_id) then
    raise exception 'not_authorized_to_pin_group_posts'; end if;
  update public.community_group_posts set is_pinned=coalesce(p_pinned,false) where id=p_post_id;
end; $$;
revoke all on function public.set_community_group_post_pinned(uuid,boolean) from public,anon;
grant execute on function public.set_community_group_post_pinned(uuid,boolean) to authenticated;

create or replace function public.review_community_group_post(p_post_id uuid,p_approve boolean)
returns void language plpgsql security invoker set search_path=''
as $$
declare v_group_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select group_id into v_group_id from public.community_group_posts where id=p_post_id;
  if v_group_id is null or not apes_internal.is_community_group_manager(v_group_id) then
    raise exception 'not_authorized_to_review_group_posts'; end if;
  update public.community_group_posts
    set status=case when p_approve then 'published' else 'rejected' end
    where id=p_post_id and status='pending';
  if not found then raise exception 'pending_group_post_not_found'; end if;
end; $$;
revoke all on function public.review_community_group_post(uuid,boolean) from public,anon;
grant execute on function public.review_community_group_post(uuid,boolean) to authenticated;

comment on table public.community_group_posts is 'Text posts inside APES groups; pending posts are only visible to the author and group managers.';
comment on table public.community_group_post_comments is 'Comments on APES group posts with group membership enforcement.';
comment on table public.community_group_post_reactions is 'One reaction per member per APES group post.';
comment on table public.community_group_join_requests is 'Requests to join private APES groups; checked manager review only.';
