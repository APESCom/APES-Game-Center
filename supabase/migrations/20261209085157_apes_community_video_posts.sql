-- Extend APES Community group-post media to support private video attachments.
-- Existing images remain readable and keep the original 5 MB per-image limit.

alter table public.community_group_post_media
  drop constraint if exists community_group_post_media_mime_type_check,
  drop constraint if exists community_group_post_media_byte_size_check;

alter table public.community_group_post_media
  add constraint community_group_post_media_mime_type_check
    check (mime_type = any (array[
      'image/jpeg'::text,
      'image/png'::text,
      'image/webp'::text,
      'video/mp4'::text,
      'video/webm'::text
    ])),
  add constraint community_group_post_media_byte_size_check
    check (
      byte_size >= 1
      and (
        (mime_type = any (array['image/jpeg'::text, 'image/png'::text, 'image/webp'::text])
          and byte_size <= 5242880)
        or
        (mime_type = any (array['video/mp4'::text, 'video/webm'::text])
          and byte_size <= 52428800)
      )
    );

-- The bucket stays private. Free-plan global upload size supports up to 50 MB.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm'
    ]::text[]
where id = 'apes-group-media';

-- Keep existing group membership, post ownership and pending/published checks.
-- Only extend the permitted filename suffixes for the existing attachment path.
drop policy if exists "Members upload images to their own group posts" on storage.objects;

create policy "Members upload media to their own group posts"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'apes-group-media'
  and array_length(storage.foldername(name), 1) = 2
  and split_part(name, '/', 3) ~* '^[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm)$'
  and exists (
    select 1
    from public.community_group_posts p
    where p.group_id::text = (storage.foldername(objects.name))[1]
      and p.id::text = (storage.foldername(objects.name))[2]
      and p.author_id = (select auth.uid())
      and p.status = any (array['published'::text, 'pending'::text])
      and apes_internal.is_community_group_member(p.group_id)
  )
);
