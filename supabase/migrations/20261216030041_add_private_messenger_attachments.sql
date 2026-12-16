insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
 'apes-messenger-media',
 'apes-messenger-media',
 false,
 26214400,
 array[
  'image/jpeg','image/png','image/webp','image/gif',
  'video/mp4','video/webm',
  'application/pdf','text/plain',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip','application/x-zip-compressed'
 ]
)
on conflict (id) do update set
 public=false,
 file_size_limit=excluded.file_size_limit,
 allowed_mime_types=excluded.allowed_mime_types;

create policy "APES Messenger members upload conversation attachments"
on storage.objects for insert to authenticated
with check (
 bucket_id = 'apes-messenger-media'
 and (storage.foldername(name))[1] = (select auth.uid())::text
 and (storage.foldername(name))[2] is not null
 and (storage.foldername(name))[3] ~* '^[0-9a-f-]{36}\.[a-z0-9]{1,10}$'
 and apes_internal.apes_is_messenger_member(((storage.foldername(name))[2])::uuid)
 and exists (
   select 1 from public.apes_conversations c
   where c.id = ((storage.foldername(name))[2])::uuid
   and (
     c.request_status = 'accepted'
     or (
       c.request_status = 'pending'
       and c.requester_id = (select auth.uid())
       and not exists (select 1 from public.apes_messages prior where prior.conversation_id = c.id)
     )
   )
 )
);

create policy "APES Messenger members view conversation attachments"
on storage.objects for select to authenticated
using (
 bucket_id = 'apes-messenger-media'
 and (storage.foldername(name))[2] is not null
 and apes_internal.apes_is_messenger_member(((storage.foldername(name))[2])::uuid)
);

create policy "APES Messenger owners delete own conversation attachments"
on storage.objects for delete to authenticated
using (
 bucket_id = 'apes-messenger-media'
 and owner_id = (select auth.uid())::text
 and (storage.foldername(name))[1] = (select auth.uid())::text
 and apes_internal.apes_is_messenger_member(((storage.foldername(name))[2])::uuid)
);
