-- APES Community group cover/avatar assets
alter table public.community_groups
  add column if not exists cover_image_path text,
  add column if not exists avatar_image_path text;

grant select (cover_image_path, avatar_image_path)
  on public.community_groups to anon, authenticated;
grant update (cover_image_path, avatar_image_path)
  on public.community_groups to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'apes-group-assets',
  'apes-group-assets',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Readers view APES group cover and avatar images"
  on storage.objects;
create policy "Readers view APES group cover and avatar images"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'apes-group-assets'
  and array_length(storage.foldername(name), 1) = 1
  and exists (
    select 1
    from public.community_groups g
    where g.id::text = split_part(storage.objects.name, '/', 1)
      and (
        (g.privacy = 'public' and g.visibility = 'visible')
        or (
          auth.uid() is not null
          and (
            g.created_by = (select auth.uid())
            or apes_internal.is_community_group_member(g.id)
          )
        )
      )
  )
);

drop policy if exists "Group owners upload APES group cover and avatar images"
  on storage.objects;
create policy "Group owners upload APES group cover and avatar images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'apes-group-assets'
  and array_length(storage.foldername(name), 1) = 1
  and split_part(storage.objects.name, '/', 2) ~ '^(cover|avatar)-[0-9a-f-]{36}\.(jpg|png|webp)$'
  and exists (
    select 1
    from public.community_groups g
    where g.id::text = split_part(storage.objects.name, '/', 1)
      and g.created_by = (select auth.uid())
  )
);

drop policy if exists "Group owners delete APES group cover and avatar images"
  on storage.objects;
create policy "Group owners delete APES group cover and avatar images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'apes-group-assets'
  and array_length(storage.foldername(name), 1) = 1
  and split_part(storage.objects.name, '/', 2) ~ '^(cover|avatar)-[0-9a-f-]{36}\.(jpg|png|webp)$'
  and exists (
    select 1
    from public.community_groups g
    where g.id::text = split_part(storage.objects.name, '/', 1)
      and g.created_by = (select auth.uid())
  )
);
