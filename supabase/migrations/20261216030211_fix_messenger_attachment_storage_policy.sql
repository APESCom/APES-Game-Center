drop policy if exists "APES Messenger members upload conversation attachments" on storage.objects;
create policy "APES Messenger members upload conversation attachments"
on storage.objects for insert to authenticated
with check (
 bucket_id = 'apes-messenger-media'
 and (storage.foldername(name))[1] = (select auth.uid())::text
 and array_length(storage.foldername(name), 1) = 2
 and storage.filename(name) ~* '^[0-9a-f-]{36}\.[a-z0-9]{1,10}$'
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
