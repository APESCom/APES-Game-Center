-- Public read for the Hidden Realm scene; only the immutable APES owner can replace it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'apes-hidden-realm-scenes',
  'apes-hidden-realm-scenes',
  true,
  20971520,
  array['image/png','image/jpeg','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Hidden Realm scene is publicly readable" on storage.objects;
create policy "Hidden Realm scene is publicly readable"
on storage.objects for select
to public
using (bucket_id = 'apes-hidden-realm-scenes');

drop policy if exists "APES owner uploads Hidden Realm scene" on storage.objects;
create policy "APES owner uploads Hidden Realm scene"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'apes-hidden-realm-scenes'
  and auth.uid() = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);

drop policy if exists "APES owner updates Hidden Realm scene" on storage.objects;
create policy "APES owner updates Hidden Realm scene"
on storage.objects for update
to authenticated
using (
  bucket_id = 'apes-hidden-realm-scenes'
  and auth.uid() = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
)
with check (
  bucket_id = 'apes-hidden-realm-scenes'
  and auth.uid() = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);

drop policy if exists "APES owner deletes Hidden Realm scene" on storage.objects;
create policy "APES owner deletes Hidden Realm scene"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'apes-hidden-realm-scenes'
  and auth.uid() = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);
