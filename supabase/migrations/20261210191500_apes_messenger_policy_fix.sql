drop policy if exists "Members send messages in their conversations" on public.apes_messages;
create policy "Members send messages in their conversations"
on public.apes_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.apes_is_messenger_member(conversation_id)
);