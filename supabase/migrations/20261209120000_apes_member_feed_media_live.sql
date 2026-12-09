-- APES member feed: posts, photo/video media, comments, reactions and private media storage.
create table if not exists public.community_feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 3000),
  audience text not null default 'public' check (audience in ('public','friends')),
  post_type text not null default 'post' check (post_type in ('post','live')),
  live_room_name text unique,
  live_status text check (live_status is null or live_status in ('live','ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_feed_post_content_check check (
    (post_type = 'post' and live_room_name is null and live_status is null)
    or (post_type = 'live' and live_room_name is not null and live_status in ('live','ended'))
  )
);
create index if not exists community_feed_posts_created_idx on public.community_feed_posts(created_at desc);
create index if not exists community_feed_posts_author_idx on public.community_feed_posts(author_id,created_at desc);
create index if not exists community_feed_posts_live_idx on public.community_feed_posts(live_status,created_at desc) where post_type='live';
alter table public.community_feed_posts enable row level security;
grant select,insert,delete on public.community_feed_posts to authenticated;
revoke update on table public.community_feed_posts from authenticated;
grant update (live_status, updated_at) on table public.community_feed_posts to authenticated;
create unique index if not exists community_feed_one_active_live_per_author_idx
  on public.community_feed_posts(author_id)
  where post_type='live' and live_status='live';
create policy "Members read accessible APES feed posts" on public.community_feed_posts for select to authenticated
using (author_id=(select auth.uid()) or audience='public' or (audience='friends' and apes_internal.is_profile_friend(author_id)));
create policy "Members create their own APES feed posts" on public.community_feed_posts for insert to authenticated
with check (
  author_id=(select auth.uid())
  and post_type='post'
  and live_room_name is null
  and live_status is null
);
create policy "Authors update their own APES feed posts" on public.community_feed_posts for update to authenticated
using (author_id=(select auth.uid())) with check (author_id=(select auth.uid()));
create policy "Authors delete their own APES feed posts" on public.community_feed_posts for delete to authenticated
using (author_id=(select auth.uid()));

create table if not exists public.community_feed_post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_feed_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
  byte_size integer not null check (byte_size between 1 and 52428800),
  created_at timestamptz not null default now()
);
create index if not exists community_feed_post_media_post_idx on public.community_feed_post_media(post_id,created_at);
create unique index if not exists community_feed_one_video_per_post_idx on public.community_feed_post_media(post_id)
where mime_type in ('video/mp4','video/webm');
alter table public.community_feed_post_media enable row level security;
grant select,insert,delete on public.community_feed_post_media to authenticated;
create policy "Members read media attached to accessible feed posts" on public.community_feed_post_media for select to authenticated
using (exists (
  select 1 from public.community_feed_posts p where p.id=community_feed_post_media.post_id
  and (p.author_id=(select auth.uid()) or p.audience='public'
    or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))
));
create policy "Authors attach media to their own feed posts" on public.community_feed_post_media for insert to authenticated
with check (
  author_id=(select auth.uid())
  and object_path like ((select auth.uid())::text || '/' || post_id::text || '/%')
  and exists (select 1 from public.community_feed_posts p where p.id=community_feed_post_media.post_id
    and p.author_id=(select auth.uid()) and p.post_type='post')
);
create policy "Authors remove media from their own feed posts" on public.community_feed_post_media for delete to authenticated
using (author_id=(select auth.uid()) and exists (
  select 1 from public.community_feed_posts p where p.id=community_feed_post_media.post_id and p.author_id=(select auth.uid())
));

create table if not exists public.community_feed_post_reactions (
  post_id uuid not null references public.community_feed_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null default 'like' check (reaction in ('like','love','care','haha','angry','sad')),
  created_at timestamptz not null default now(),
  primary key (post_id,user_id)
);
alter table public.community_feed_post_reactions enable row level security;
grant select,insert,update,delete on public.community_feed_post_reactions to authenticated;
create policy "Members read reactions on accessible feed posts" on public.community_feed_post_reactions for select to authenticated
using (exists (select 1 from public.community_feed_posts p where p.id=community_feed_post_reactions.post_id
  and (p.author_id=(select auth.uid()) or p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))));
create policy "Members react to accessible feed posts as themselves" on public.community_feed_post_reactions for insert to authenticated
with check (user_id=(select auth.uid()) and exists (
  select 1 from public.community_feed_posts p where p.id=community_feed_post_reactions.post_id
  and (p.author_id=(select auth.uid()) or p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))
));
create policy "Members update their own accessible feed reactions" on public.community_feed_post_reactions for update to authenticated
using (user_id=(select auth.uid())) with check (
  user_id=(select auth.uid()) and exists (
    select 1 from public.community_feed_posts p where p.id=community_feed_post_reactions.post_id
    and (p.author_id=(select auth.uid()) or p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))
  )
);
create policy "Members remove their own feed reactions" on public.community_feed_post_reactions for delete to authenticated
using (user_id=(select auth.uid()));

create table if not exists public.community_feed_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_feed_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_feed_post_comments_post_idx on public.community_feed_post_comments(post_id,created_at);
alter table public.community_feed_post_comments enable row level security;
grant select,insert,update,delete on public.community_feed_post_comments to authenticated;
create policy "Members read comments on accessible feed posts" on public.community_feed_post_comments for select to authenticated
using (exists (select 1 from public.community_feed_posts p where p.id=community_feed_post_comments.post_id
  and (p.author_id=(select auth.uid()) or p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))));
create policy "Members comment on accessible feed posts" on public.community_feed_post_comments for insert to authenticated
with check (author_id=(select auth.uid()) and exists (
  select 1 from public.community_feed_posts p where p.id=community_feed_post_comments.post_id
  and (p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)) or p.author_id=(select auth.uid()))
));
create policy "Authors update their own feed comments" on public.community_feed_post_comments for update to authenticated
using (author_id=(select auth.uid())) with check (author_id=(select auth.uid()));
create policy "Authors delete their own feed comments" on public.community_feed_post_comments for delete to authenticated
using (author_id=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('apes-feed-media','apes-feed-media',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']::text[])
on conflict(id) do update set public=false,file_size_limit=52428800,
allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4','video/webm']::text[];

create policy "Members upload media to their own APES feed posts" on storage.objects for insert to authenticated
with check (
  bucket_id='apes-feed-media'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and (storage.foldername(name))[2] is not null
  and exists (select 1 from public.community_feed_posts p where p.id::text=(storage.foldername(name))[2]
    and p.author_id=(select auth.uid()) and p.post_type='post')
);
create policy "Members view media on accessible APES feed posts" on storage.objects for select to authenticated
using (
  bucket_id='apes-feed-media'
  and exists (
    select 1 from public.community_feed_post_media m
    join public.community_feed_posts p on p.id=m.post_id
    where m.object_path=storage.objects.name
      and (p.author_id=(select auth.uid()) or p.audience='public' or (p.audience='friends' and apes_internal.is_profile_friend(p.author_id)))
  )
);
create policy "Members delete media from their own APES feed posts" on storage.objects for delete to authenticated
using (
  bucket_id='apes-feed-media'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (select 1 from public.community_feed_posts p where p.id::text=(storage.foldername(name))[2] and p.author_id=(select auth.uid()))
);

create or replace function apes_internal.enforce_feed_media_limit()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare v_count integer;
begin
  perform 1 from public.community_feed_posts where id = new.post_id for update;
  if not found then raise exception 'feed_post_not_found'; end if;
  select count(*) into v_count from public.community_feed_post_media where post_id = new.post_id;
  if v_count >= 5 then raise exception 'feed_media_limit_reached'; end if;
  if new.mime_type in ('image/jpeg','image/png','image/webp') and new.byte_size > 5242880 then
    raise exception 'feed_image_file_too_large';
  end if;
  if new.mime_type in ('video/mp4','video/webm') and new.byte_size > 52428800 then
    raise exception 'feed_video_file_too_large';
  end if;
  return new;
end;
$function$;

drop trigger if exists enforce_feed_media_limit_before_insert on public.community_feed_post_media;
create trigger enforce_feed_media_limit_before_insert before insert on public.community_feed_post_media
for each row execute function apes_internal.enforce_feed_media_limit();

-- Allow connected APES members to receive new feed posts without reloading the page.
do $publication$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='community_feed_posts'
  ) then
    alter publication supabase_realtime add table public.community_feed_posts;
  end if;
end;
$publication$;
