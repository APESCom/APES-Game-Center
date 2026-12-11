-- Keep unapproved creator preview images private.
update storage.buckets
set public = false
where id = 'apes-sticker-previews';

drop policy if exists "Public view APES sticker previews" on storage.objects;
drop policy if exists "Public view approved sticker previews" on storage.objects;
drop policy if exists "Creators view own sticker previews" on storage.objects;

create policy "Public view approved sticker previews"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'apes-sticker-previews'
  and exists (
    select 1 from public.sticker_packs p
    where p.status = 'approved'
      and (
        p.cover_path = objects.name
        or exists (
          select 1 from public.sticker_pack_items i
          where i.pack_id = p.id and i.preview_path = objects.name
        )
      )
  )
);

create policy "Creators view own sticker previews"
on storage.objects for select to authenticated
using (
  bucket_id = 'apes-sticker-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
