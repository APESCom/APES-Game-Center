-- Prevent Messenger call-channel UUID casts from breaking unrelated Realtime topics.
-- Realtime evaluates policies on realtime.messages for every private channel.
-- The previous substring(topic from 11)::uuid could turn an apes-arena:<uuid>
-- topic into ':<uuid>' and raise 22P02 while authorizing APES Battle Arena.

drop policy if exists "apes_call_members_can_receive_broadcast" on realtime.messages;
drop policy if exists "apes_call_members_can_send_broadcast" on realtime.messages;

create policy "apes_call_members_can_receive_broadcast"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and exists (
    select 1
    from public.apes_conversation_members m
    where m.conversation_id = substring(
      lower(realtime.topic())
      from '^apes-call:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
    )::uuid
      and m.user_id = (select auth.uid())
  )
);

create policy "apes_call_members_can_send_broadcast"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and exists (
    select 1
    from public.apes_conversation_members m
    where m.conversation_id = substring(
      lower(realtime.topic())
      from '^apes-call:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
    )::uuid
      and m.user_id = (select auth.uid())
  )
);
