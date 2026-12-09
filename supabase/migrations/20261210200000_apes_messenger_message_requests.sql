
alter table public.apes_conversations
  add column if not exists request_status text not null default 'accepted',
  add column if not exists requester_id uuid references auth.users(id) on delete set null;

alter table public.apes_conversations
  drop constraint if exists apes_conversations_request_status_check;
alter table public.apes_conversations
  add constraint apes_conversations_request_status_check
  check (request_status in ('pending','accepted','declined'));

create index if not exists apes_conversations_request_inbox_idx
  on public.apes_conversations(request_status, created_at desc)
  where conversation_type = 'direct';

create or replace function public.apes_get_or_create_direct_conversation(p_target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_low uuid;
  v_high uuid;
  v_key text;
  v_id uuid;
  v_status text;
  v_is_friend boolean;
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  if p_target_user is null or p_target_user = v_me then raise exception 'เลือกสมาชิกคนอื่น'; end if;
  if not exists (select 1 from auth.users u where u.id = p_target_user) then
    raise exception 'ไม่พบสมาชิก';
  end if;

  v_low := least(v_me,p_target_user);
  v_high := greatest(v_me,p_target_user);
  v_key := v_low::text || ':' || v_high::text;

  select c.id,c.request_status into v_id,v_status
  from public.apes_conversations c
  where c.direct_key = v_key;

  if v_id is not null then
    if v_status = 'declined' then
      raise exception 'คำขอข้อความนี้ถูกปฏิเสธแล้ว';
    end if;
    return v_id;
  end if;

  select exists (
    select 1 from public.profile_friendships f
    where f.user_low = v_low and f.user_high = v_high and f.status = 'accepted'
  ) into v_is_friend;

  insert into public.apes_conversations(
    conversation_type,created_by,direct_key,request_status,requester_id
  )
  values (
    'direct',v_me,v_key,case when v_is_friend then 'accepted' else 'pending' end,
    case when v_is_friend then null else v_me end
  )
  on conflict (direct_key) where direct_key is not null do nothing
  returning id into v_id;

  if v_id is null then
    select c.id into v_id from public.apes_conversations c where c.direct_key = v_key;
  end if;

  insert into public.apes_conversation_members(conversation_id,user_id,member_role)
  values (v_id,v_low,'member'),(v_id,v_high,'member')
  on conflict (conversation_id,user_id) do nothing;

  return v_id;
end;
$$;

create or replace function public.apes_accept_message_request(p_conversation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  update public.apes_conversations
  set request_status = 'accepted'
  where id = p_conversation_id
    and conversation_type = 'direct'
    and request_status = 'pending'
    and requester_id <> v_me
    and exists (
      select 1 from public.apes_conversation_members m
      where m.conversation_id = p_conversation_id and m.user_id = v_me
    );
  if not found then raise exception 'ไม่พบคำขอข้อความหรือคุณไม่มีสิทธิ์ตอบรับ'; end if;
  return true;
end;
$$;

create or replace function public.apes_decline_message_request(p_conversation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  update public.apes_conversations
  set request_status = 'declined'
  where id = p_conversation_id
    and conversation_type = 'direct'
    and request_status = 'pending'
    and requester_id <> v_me
    and exists (
      select 1 from public.apes_conversation_members m
      where m.conversation_id = p_conversation_id and m.user_id = v_me
    );
  if not found then raise exception 'ไม่พบคำขอข้อความหรือคุณไม่มีสิทธิ์ปฏิเสธ'; end if;
  return true;
end;
$$;

revoke all on function public.apes_get_or_create_direct_conversation(uuid) from public, anon;
revoke all on function public.apes_accept_message_request(uuid) from public, anon;
revoke all on function public.apes_decline_message_request(uuid) from public, anon;
grant execute on function public.apes_get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.apes_accept_message_request(uuid) to authenticated;
grant execute on function public.apes_decline_message_request(uuid) to authenticated;

drop policy if exists "Members send messages in their conversations" on public.apes_messages;
create policy "Members send messages in their conversations"
on public.apes_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and apes_internal.apes_is_messenger_member(conversation_id)
  and exists (
    select 1 from public.apes_conversations c
    where c.id = conversation_id
      and (
        c.request_status = 'accepted'
        or (
          c.request_status = 'pending'
          and c.requester_id = (select auth.uid())
          and not exists (
            select 1 from public.apes_messages prior
            where prior.conversation_id = c.id
          )
        )
      )
  )
);
