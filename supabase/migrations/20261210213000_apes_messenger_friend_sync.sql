-- Promote existing message-request conversations as soon as the two users become accepted friends.
create or replace function public.apes_get_or_create_direct_conversation(p_target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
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

  select exists (
    select 1 from public.profile_friendships f
    where f.user_low = v_low and f.user_high = v_high and f.status = 'accepted'
  ) into v_is_friend;

  select c.id,c.request_status into v_id,v_status
  from public.apes_conversations c
  where c.direct_key = v_key;

  if v_id is not null then
    if v_status = 'declined' then
      raise exception 'คำขอข้อความนี้ถูกปฏิเสธแล้ว';
    end if;
    if v_status = 'pending' and v_is_friend then
      update public.apes_conversations
      set request_status = 'accepted', requester_id = null
      where id = v_id;
    end if;
    return v_id;
  end if;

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

create or replace function public.apes_sync_friend_message_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_count integer := 0;
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;

  update public.apes_conversations c
  set request_status = 'accepted', requester_id = null
  where c.conversation_type = 'direct'
    and c.request_status = 'pending'
    and exists (
      select 1
      from public.apes_conversation_members a
      join public.apes_conversation_members b
        on b.conversation_id = a.conversation_id and a.user_id < b.user_id
      join public.profile_friendships f
        on f.user_low = a.user_id and f.user_high = b.user_id and f.status = 'accepted'
      where a.conversation_id = c.id
        and (a.user_id = v_me or b.user_id = v_me)
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.apes_get_or_create_direct_conversation(uuid) from public, anon;
grant execute on function public.apes_get_or_create_direct_conversation(uuid) to authenticated;
revoke all on function public.apes_sync_friend_message_requests() from public, anon;
grant execute on function public.apes_sync_friend_message_requests() to authenticated;
