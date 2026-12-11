alter table public.sticker_pack_items add column if not exists preview_path text;

update storage.buckets set public = false where id = 'apes-sticker-assets';
drop policy if exists "Public view APES sticker assets" on storage.objects;

create policy "Public download APES free sticker originals" on storage.objects
for select to anon using (
  bucket_id = 'apes-sticker-assets' and exists (
    select 1 from public.sticker_pack_items i join public.sticker_packs p on p.id = i.pack_id
    where i.object_path = storage.objects.name and p.source = 'apes_official'
      and p.status = 'approved' and p.price_gold = 0
  )
);

create policy "Members download owned or purchased sticker originals" on storage.objects
for select to authenticated using (
  bucket_id = 'apes-sticker-assets' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or apes_internal.is_coin_admin()
    or exists (
      select 1 from public.sticker_pack_items i join public.sticker_packs p on p.id = i.pack_id
      where i.object_path = storage.objects.name and p.source = 'apes_official'
        and p.status = 'approved' and p.price_gold = 0
    )
    or exists (
      select 1 from public.sticker_pack_items i join public.sticker_purchases s on s.pack_id = i.pack_id
      where i.object_path = storage.objects.name and s.buyer_id = (select auth.uid()) and s.status = 'paid'
    )
  )
);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('apes-sticker-previews','apes-sticker-previews',true,524288,array['image/webp','image/png'])
on conflict (id) do update set public = excluded.public,file_size_limit = excluded.file_size_limit,allowed_mime_types = excluded.allowed_mime_types;

create policy "Public view APES sticker previews" on storage.objects
for select to anon, authenticated using (bucket_id = 'apes-sticker-previews');

create policy "Approved creators upload own sticker previews" on storage.objects
for insert to authenticated with check (
  bucket_id = 'apes-sticker-previews' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Approved creators update own sticker previews" on storage.objects
for update to authenticated using (
  bucket_id = 'apes-sticker-previews' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
) with check (
  bucket_id = 'apes-sticker-previews' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Approved creators delete own sticker previews" on storage.objects
for delete to authenticated using (
  bucket_id = 'apes-sticker-previews' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Sticker admins manage all sticker previews" on storage.objects
for all to authenticated using (bucket_id = 'apes-sticker-previews' and apes_internal.is_coin_admin())
with check (bucket_id = 'apes-sticker-previews' and apes_internal.is_coin_admin());
