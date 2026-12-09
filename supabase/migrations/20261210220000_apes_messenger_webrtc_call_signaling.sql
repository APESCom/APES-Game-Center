drop policy if exists "apes_call_members_can_receive_broadcast" on realtime.messages;
drop policy if exists "apes_call_members_can_send_broadcast" on realtime.messages;

create policy "apes_call_members_can_receive_broadcast"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and realtime.topic() like 'apes-call:%'
  and substring(realtime.topic() from 11) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1
    from public.apes_conversation_members m
    where m.conversation_id = substring(realtime.topic() from 11)::uuid
      and m.user_id = (select auth.uid())
  )
);

create policy "apes_call_members_can_send_broadcast"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and realtime.topic() like 'apes-call:%'
  and substring(realtime.topic() from 11) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1
    from public.apes_conversation_members m
    where m.conversation_id = substring(realtime.topic() from 11)::uuid
      and m.user_id = (select auth.uid())
  )
);
