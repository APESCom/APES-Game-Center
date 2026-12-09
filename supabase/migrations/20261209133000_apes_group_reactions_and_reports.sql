-- APES group post reactions, reports and moderation inbox.
-- Requires the APES group experience and group-post image migrations.

alter table public.community_group_post_reactions
  drop constraint if exists community_group_post_reactions_reaction_check;
alter table public.community_group_post_reactions
  add constraint community_group_post_reactions_reaction_check
  check (reaction in ('like','love','care','haha','angry','sad'));

grant update(reaction) on public.community_group_post_reactions to authenticated;
drop policy if exists "Members update their own reactions" on public.community_group_post_reactions;
create policy "Members update their own reactions"
on public.community_group_post_reactions for update to authenticated
using (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.community_group_posts p
    where p.id=post_id and p.status='published'
      and apes_internal.is_community_group_member(p.group_id)
  )
)
with check (
  user_id=(select auth.uid())
  and reaction in ('like','love','care','haha','angry','sad')
  and exists (
    select 1 from public.community_group_posts p
    where p.id=post_id and p.status='published'
      and apes_internal.is_community_group_member(p.group_id)
  )
);

create table if not exists public.community_group_post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.community_group_posts(id) on delete set null,
  group_id uuid references public.community_groups(id) on delete set null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in (
    'spam','abusive_language','harassment','hate_speech','sexual_content',
    'violence','bullying','misinformation','other'
  )),
  details text check (details is null or char_length(details)<=1000),
  post_body_snapshot text,
  group_name_snapshot text,
  status text not null default 'pending' check (status in ('pending','resolved','dismissed')),
  admin_note text check (admin_note is null or char_length(admin_note)<=1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists community_group_post_reports_post_reporter_uidx
on public.community_group_post_reports(post_id,reporter_id)
where post_id is not null;
create index if not exists community_group_post_reports_status_created_idx
on public.community_group_post_reports(status,created_at desc);
create index if not exists community_group_post_reports_reporter_idx
on public.community_group_post_reports(reporter_id);
create index if not exists community_group_post_reports_group_idx
on public.community_group_post_reports(group_id);
create index if not exists community_group_post_reports_reported_user_idx
on public.community_group_post_reports(reported_user_id);
create index if not exists community_group_post_reports_reviewed_by_idx
on public.community_group_post_reports(reviewed_by);

create or replace function apes_internal.prepare_community_group_post_report()
returns trigger language plpgsql set search_path=''
as $function$
declare
  v_post public.community_group_posts%rowtype;
  v_group public.community_groups%rowtype;
  v_recent_count integer;
begin
  if auth.uid() is null or new.reporter_id is distinct from auth.uid() then
    raise exception 'reporter_must_be_current_user';
  end if;

  select * into v_post
  from public.community_group_posts
  where id=new.post_id and status='published';
  if not found then raise exception 'post_not_available_for_reporting'; end if;
  if v_post.author_id=auth.uid() then raise exception 'cannot_report_own_post'; end if;

  select * into v_group from public.community_groups where id=v_post.group_id;
  if not found then raise exception 'group_not_found'; end if;
  if v_group.privacy='private' and not apes_internal.is_community_group_member(v_group.id) then
    raise exception 'group_membership_required';
  end if;
  if v_group.privacy='public' and v_group.visibility<>'visible'
     and not apes_internal.is_community_group_member(v_group.id) then
    raise exception 'post_not_available_for_reporting';
  end if;

  select count(*) into v_recent_count
  from public.community_group_post_reports r
  where r.reporter_id=auth.uid() and r.created_at>now()-interval '24 hours';
  if v_recent_count>=20 then raise exception 'daily_report_limit_reached'; end if;

  new.group_id:=v_group.id;
  new.reported_user_id:=v_post.author_id;
  new.post_body_snapshot:=v_post.body;
  new.group_name_snapshot:=v_group.name;
  new.status:='pending';
  new.admin_note:=null;
  new.reviewed_by:=null;
  new.reviewed_at:=null;
  new.updated_at:=now();
  return new;
end;
$function$;
revoke all on function apes_internal.prepare_community_group_post_report() from public,anon,authenticated;
drop trigger if exists prepare_community_group_post_report_trigger
on public.community_group_post_reports;
create trigger prepare_community_group_post_report_trigger
before insert on public.community_group_post_reports
for each row execute function apes_internal.prepare_community_group_post_report();

alter table public.community_group_post_reports enable row level security;
revoke all on public.community_group_post_reports from anon,authenticated;
grant select,insert on public.community_group_post_reports to authenticated;
grant all on public.community_group_post_reports to service_role;

drop policy if exists "Users can report visible group posts" on public.community_group_post_reports;
create policy "Users can report visible group posts"
on public.community_group_post_reports for insert to authenticated
with check (
  reporter_id=(select auth.uid())
  and status='pending'
  and post_id is not null
  and exists (
    select 1 from public.community_group_posts p
    join public.community_groups g on g.id=p.group_id
    where p.id=post_id and p.status='published' and p.author_id<>(select auth.uid())
      and (
        (g.privacy='public' and g.visibility='visible')
        or apes_internal.is_community_group_member(g.id)
      )
  )
);

drop policy if exists "Users view their own post reports" on public.community_group_post_reports;
create policy "Users view their own post reports"
on public.community_group_post_reports for select to authenticated
using (reporter_id=(select auth.uid()));

comment on table public.community_group_post_reports is
'Member reports of inappropriate posts. Only the reporter can read their submitted report; owner/moderator review occurs through the authenticated apes-admin Edge Function.';
