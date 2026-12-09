-- APES Social scheduled publishing: feed, groups and pages.
-- All scheduled_at values are timestamptz. Browser inputs are converted from Asia/Bangkok (UTC+7).

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

alter table public.community_feed_posts
  add column if not exists scheduled_at timestamptz,
  add column if not exists status text not null default 'published';
alter table public.community_feed_posts
  drop constraint if exists community_feed_posts_status_check;
alter table public.community_feed_posts
  add constraint community_feed_posts_status_check check (status in ('published','scheduled'));

alter table public.community_page_posts
  add column if not exists scheduled_at timestamptz,
  add column if not exists status text not null default 'published';
alter table public.community_page_posts
  drop constraint if exists community_page_posts_status_check;
alter table public.community_page_posts
  add constraint community_page_posts_status_check check (status in ('published','scheduled'));

alter table public.community_group_posts
  add column if not exists scheduled_at timestamptz;
alter table public.community_group_posts
  drop constraint if exists community_group_posts_status_check;
alter table public.community_group_posts
  add constraint community_group_posts_status_check check (status in ('published','pending','rejected','scheduled'));

create index if not exists community_feed_posts_scheduled_idx
  on public.community_feed_posts (scheduled_at) where status='scheduled';
create index if not exists community_group_posts_scheduled_idx
  on public.community_group_posts (scheduled_at) where status='scheduled';
create index if not exists community_page_posts_scheduled_idx
  on public.community_page_posts (scheduled_at) where status='scheduled';

create or replace function apes_internal.set_social_post_schedule_state()
returns trigger language plpgsql set search_path to ''
as $$
begin
  new.status := case
    when new.scheduled_at is not null and new.scheduled_at > now() then 'scheduled'
    else 'published'
  end;
  return new;
end;
$$;

drop trigger if exists community_feed_post_schedule_state on public.community_feed_posts;
create trigger community_feed_post_schedule_state
before insert or update on public.community_feed_posts
for each row execute function apes_internal.set_social_post_schedule_state();

drop trigger if exists community_page_post_schedule_state on public.community_page_posts;
create trigger community_page_post_schedule_state
before insert or update on public.community_page_posts
for each row execute function apes_internal.set_social_post_schedule_state();

create or replace function apes_internal.set_community_group_post_status()
returns trigger language plpgsql security definer set search_path to ''
as $$
declare v_approval boolean; v_owner uuid;
begin
  if tg_op = 'INSERT' then
    select g.require_post_approval, g.created_by into v_approval, v_owner
    from public.community_groups g where g.id = new.group_id;
    if coalesce(v_approval, false)
       and new.author_id <> v_owner
       and not apes_internal.is_community_group_manager(new.group_id) then
      new.status := 'pending';
    elsif new.scheduled_at is not null and new.scheduled_at > now() then
      new.status := 'scheduled';
    else
      new.status := 'published';
    end if;
    new.is_pinned := false;
  elsif old.status <> 'pending' and old.status <> 'rejected' then
    if new.scheduled_at is not null and new.scheduled_at > now() then
      new.status := 'scheduled';
    else
      new.status := 'published';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists community_group_post_status_trigger on public.community_group_posts;
create trigger community_group_post_status_trigger
before insert or update on public.community_group_posts
for each row execute function apes_internal.set_community_group_post_status();

drop policy if exists "Members read accessible APES feed posts" on public.community_feed_posts;
create policy "Members read accessible APES feed posts"
on public.community_feed_posts for select
using (
  author_id = (select auth.uid())
  or (status = 'published' and (
    audience = 'public'
    or (audience = 'friends' and apes_internal.is_profile_friend(author_id))
  ))
);

drop policy if exists "Anyone can read community page posts" on public.community_page_posts;
create policy "Anyone can read published community page posts"
on public.community_page_posts for select
using (
  status = 'published'
  or author_id = (select auth.uid())
  or exists (
    select 1 from public.community_pages p
    where p.id = community_page_posts.page_id
      and p.created_by = (select auth.uid())
  )
);

drop policy if exists "Authors edit posts and managers moderate group posts" on public.community_group_posts;
create policy "Authors edit posts and managers moderate group posts"
on public.community_group_posts for update
using (
  (author_id = (select auth.uid()) and status in ('published','scheduled'))
  or apes_internal.is_community_group_manager(group_id)
)
with check (
  (author_id = (select auth.uid()) and status in ('published','scheduled'))
  or apes_internal.is_community_group_manager(group_id)
);

create or replace function public.review_community_group_post(p_post_id uuid, p_approve boolean)
returns void language plpgsql set search_path to ''
as $$
declare v_group_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select group_id into v_group_id from public.community_group_posts where id = p_post_id;
  if v_group_id is null or not apes_internal.is_community_group_manager(v_group_id) then
    raise exception 'not_authorized_to_review_group_posts';
  end if;
  update public.community_group_posts
  set status = case
    when not p_approve then 'rejected'
    when scheduled_at is not null and scheduled_at > now() then 'scheduled'
    else 'published'
  end
  where id = p_post_id and status = 'pending';
  if not found then raise exception 'pending_group_post_not_found'; end if;
end;
$$;

create or replace function apes_internal.publish_due_social_posts()
returns integer language plpgsql security definer set search_path to ''
as $$
declare v_total integer := 0; v_rows integer := 0;
begin
  update public.community_feed_posts set status='published'
  where status='scheduled' and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;

  update public.community_page_posts set status='published'
  where status='scheduled' and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;

  update public.community_group_posts set status='published'
  where status='scheduled' and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;
  return v_total;
end;
$$;

revoke all on function apes_internal.publish_due_social_posts() from public, anon, authenticated;

select cron.schedule(
  'apes-publish-due-social-posts',
  '* * * * *',
  'select apes_internal.publish_due_social_posts();'
);
