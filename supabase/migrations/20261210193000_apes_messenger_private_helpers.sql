create or replace function apes_internal.apes_is_messenger_member(p_conversation_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.apes_conversation_members m
    where m.conversation_id = p_conversation_id and m.user_id = auth.uid()
  );
$$;
revoke all on function apes_internal.apes_is_messenger_member(uuid) from public, anon;
grant execute on function apes_internal.apes_is_messenger_member(uuid) to authenticated;

drop policy if exists "Members read their APES conversations" on public.apes_conversations;
create policy "Members read their APES conversations"
on public.apes_conversations for select to authenticated
using (apes_internal.apes_is_messenger_member(id));

drop policy if exists "Members read conversation participants" on public.apes_conversation_members;
create policy "Members read conversation participants"
on public.apes_conversation_members for select to authenticated
using (user_id = (select auth.uid()) or apes_internal.apes_is_messenger_member(conversation_id));

drop policy if exists "Members read messages in their conversations" on public.apes_messages;
create policy "Members read messages in their conversations"
on public.apes_messages for select to authenticated
using (apes_internal.apes_is_messenger_member(conversation_id));

drop policy if exists "Members send messages in their conversations" on public.apes_messages;
create policy "Members send messages in their conversations"
on public.apes_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and apes_internal.apes_is_messenger_member(conversation_id));

drop function if exists public.apes_is_messenger_member(uuid);
drop function if exists public.apes_is_messenger_admin(uuid);

create index if not exists apes_conversations_created_by_idx on public.apes_conversations(created_by);
create index if not exists apes_messages_sender_idx on public.apes_messages(sender_id);
create index if not exists apes_messages_reply_to_idx on public.apes_messages(reply_to_id);
