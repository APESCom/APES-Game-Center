-- APES group post image attachments
-- Private Storage bucket; downloads are authorized through group membership and post visibility.
-- Compatible with the APES Community group experience migration.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('apes-group-media','apes-group-media',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

create table if not exists public.community_group_post_media(
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_group_posts(id) on delete cascade,
  group_id uuid not null references public.community_groups(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check(byte_size between 1 and 5242880),
  created_at timestamptz not null default now()
);
create index if not exists community_group_post_media_post_idx
on public.community_group_post_media(post_id,created_at);
create index if not exists community_group_post_media_group_idx
on public.community_group_post_media(group_id);
create index if not exists community_group_post_media_uploader_idx
on public.community_group_post_media(uploaded_by);

alter table public.community_group_post_media enable row level security;
revoke all on public.community_group_post_media from anon,authenticated;
grant select on public.community_group_post_media to anon,authenticated;
grant insert(post_id,group_id,uploaded_by,object_path,mime_type,byte_size)
on public.community_group_post_media to authenticated;
grant delete on public.community_group_post_media to authenticated;

drop policy if exists "Readers view images from accessible group posts" on public.community_group_post_media;
create policy "Readers view images from accessible group posts"
on public.community_group_post_media for select to anon,authenticated
using (
  exists(
    select 1 from public.community_group_posts p
    join public.community_groups g on g.id=p.group_id
    where p.id=post_id and p.group_id=community_group_post_media.group_id
      and (
        (p.status='published' and g.privacy='public' and g.visibility='visible')
        or apes_internal.is_community_group_member(p.group_id)
        or p.author_id=(select auth.uid())
        or apes_internal.is_community_group_manager(p.group_id)
      )
  )
);

drop policy if exists "Members attach images to their own group posts" on public.community_group_post_media;
create policy "Members attach images to their own group posts"
on public.community_group_post_media for insert to authenticated
with check (
  uploaded_by=(select auth.uid())
  and exists(
    select 1 from public.community_group_posts p
    where p.id=post_id and p.group_id=community_group_post_media.group_id
      and p.author_id=(select auth.uid())
      and p.status in ('published','pending')
      and apes_internal.is_community_group_member(p.group_id)
      and object_path like p.group_id::text || '/' || p.id::text || '/%'
  )
);

drop policy if exists "Authors and group managers delete post images" on public.community_group_post_media;
create policy "Authors and group managers delete post images"
on public.community_group_post_media for delete to authenticated
using (
  uploaded_by=(select auth.uid())
  or exists(
    select 1 from public.community_group_posts p
    where p.id=post_id and p.group_id=community_group_post_media.group_id
      and (p.author_id=(select auth.uid()) or apes_internal.is_community_group_manager(p.group_id))
  )
);

drop policy if exists "Members upload images to their own group posts" on storage.objects;
create policy "Members upload images to their own group posts"
on storage.objects for insert to authenticated
with check (
  bucket_id='apes-group-media'
  and array_length(storage.foldername(name),1)=2
  and split_part(name,'/',3) ~* '^[0-9a-f-]{36}\.(jpg|png|webp)$'
  and exists(
    select 1 from public.community_group_posts p
    where p.group_id::text=(storage.foldername(name))[1]
      and p.id::text=(storage.foldername(name))[2]
      and p.author_id=(select auth.uid())
      and p.status in ('published','pending')
      and apes_internal.is_community_group_member(p.group_id)
  )
);

drop policy if exists "Readers view images from accessible APES group posts" on storage.objects;
create policy "Readers view images from accessible APES group posts"
on storage.objects for select to anon,authenticated
using (
  bucket_id='apes-group-media'
  and exists(
    select 1 from public.community_group_post_media m
    where m.object_path=storage.objects.name
  )
);

drop policy if exists "Authors and group managers delete APES group images" on storage.objects;
create policy "Authors and group managers delete APES group images"
on storage.objects for delete to authenticated
using (
  bucket_id='apes-group-media'
  and array_length(storage.foldername(name),1)=2
  and exists(
    select 1 from public.community_group_posts p
    where p.group_id::text=(storage.foldername(name))[1]
      and p.id::text=(storage.foldername(name))[2]
      and (p.author_id=(select auth.uid()) or apes_internal.is_community_group_manager(p.group_id))
  )
);

drop policy if exists "Authors edit their own published posts" on public.community_group_posts;
drop policy if exists "Group managers pin posts" on public.community_group_posts;
drop policy if exists "Authors edit posts and managers moderate group posts" on public.community_group_posts;
create policy "Authors edit posts and managers moderate group posts"
on public.community_group_posts for update to authenticated
using (
  (author_id=(select auth.uid()) and status='published')
  or apes_internal.is_community_group_manager(group_id)
)
with check (
  (author_id=(select auth.uid()) and status='published')
  or apes_internal.is_community_group_manager(group_id)
);

comment on table public.community_group_post_media is
'Image attachments for APES group posts. Object access is restricted by group membership and post visibility.';
