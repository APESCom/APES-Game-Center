-- APES MESSENGER: private member-only conversations, direct chats and groups.
create table if not exists public.apes_conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null check (conversation_type in ('direct','group')),
  title text,
  created_by uuid not null references auth.users(id) on delete cascade,
  direct_key text,
  created_at timestamptz not null default now(),
  constraint apes_conversations_title_check check (
    (conversation_type = 'direct' and title is null) or
    (conversation_type = 'group' and title is not null and length(btrim(title)) between 2 and 80)
  )
);
create unique index if not exists apes_conversations_direct_key_uidx
  on public.apes_conversations(direct_key) where direct_key is not null;

create table if not exists public.apes_conversation_members (
  conversation_id uuid not null references public.apes_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  is_pinned boolean not null default false,
  is_muted boolean not null default false,
  primary key (conversation_id,user_id)
);
create index if not exists apes_conversation_members_user_idx
  on public.apes_conversation_members(user_id, is_pinned desc, joined_at desc);

create table if not exists public.apes_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.apes_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 4000),
  reply_to_id uuid references public.apes_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index if not exists apes_messages_conversation_created_idx
  on public.apes_messages(conversation_id, created_at desc);

create or replace function public.apes_is_messenger_member(p_conversation_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.apes_conversation_members m
    where m.conversation_id = p_conversation_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.apes_is_messenger_admin(p_conversation_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.apes_conversation_members m
    where m.conversation_id = p_conversation_id
      and m.user_id = auth.uid() and m.member_role = 'admin'
  );
$$;

create or replace function public.apes_get_or_create_direct_conversation(p_target_user uuid)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_low uuid;
  v_high uuid;
  v_key text;
  v_id uuid;
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  if p_target_user is null or p_target_user = v_me then raise exception 'เลือกสมาชิกคนอื่น'; end if;
  if not exists (select 1 from auth.users u where u.id = p_target_user) then
    raise exception 'ไม่พบสมาชิก';
  end if;
  v_low := least(v_me,p_target_user);
  v_high := greatest(v_me,p_target_user);
  if not exists (
    select 1 from public.profile_friendships f
    where f.user_low = v_low and f.user_high = v_high and f.status = 'accepted'
  ) then raise exception 'ส่งข้อความส่วนตัวได้เฉพาะเพื่อนที่ยืนยันแล้ว'; end if;
  v_key := v_low::text || ':' || v_high::text;
  insert into public.apes_conversations(conversation_type,created_by,direct_key)
  values ('direct',v_me,v_key)
  on conflict (direct_key) where direct_key is not null do nothing;
  select c.id into v_id from public.apes_conversations c where c.direct_key = v_key;
  insert into public.apes_conversation_members(conversation_id,user_id,member_role)
  values (v_id,v_low,'member'),(v_id,v_high,'member')
  on conflict (conversation_id,user_id) do nothing;
  return v_id;
end;
$$;

create or replace function public.apes_create_group_conversation(p_title text,p_member_ids uuid[])
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
  v_target uuid;
begin
  if v_me is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  if p_title is null or length(btrim(p_title)) not between 2 and 80 then
    raise exception 'ชื่อกลุ่มต้องมี 2-80 ตัวอักษร';
  end if;
  if coalesce(cardinality(p_member_ids),0) > 49 then raise exception 'กลุ่มมีสมาชิกได้ไม่เกิน 50 คน'; end if;
  for v_target in select distinct x from unnest(coalesce(p_member_ids,'{}'::uuid[])) as x
  loop
    if v_target = v_me then continue; end if;
    if not exists (select 1 from auth.users u where u.id = v_target) then raise exception 'ไม่พบสมาชิกในกลุ่ม'; end if;
    if not exists (
      select 1 from public.profile_friendships f
      where f.user_low = least(v_me,v_target) and f.user_high = greatest(v_me,v_target)
        and f.status = 'accepted'
    ) then raise exception 'เพิ่มได้เฉพาะเพื่อนที่ยืนยันแล้ว'; end if;
  end loop;
  insert into public.apes_conversations(conversation_type,title,created_by)
  values ('group',btrim(p_title),v_me) returning id into v_id;
  insert into public.apes_conversation_members(conversation_id,user_id,member_role)
  values (v_id,v_me,'admin');
  insert into public.apes_conversation_members(conversation_id,user_id,member_role)
  select v_id,x,'member' from (
    select distinct unnest(coalesce(p_member_ids,'{}'::uuid[])) as x
  ) q where x <> v_me;
  return v_id;
end;
$$;

revoke all on function public.apes_is_messenger_member(uuid) from public, anon;
revoke all on function public.apes_is_messenger_admin(uuid) from public, anon;
revoke all on function public.apes_get_or_create_direct_conversation(uuid) from public, anon;
revoke all on function public.apes_create_group_conversation(text,uuid[]) from public, anon;
grant execute on function public.apes_is_messenger_member(uuid) to authenticated;
grant execute on function public.apes_is_messenger_admin(uuid) to authenticated;
grant execute on function public.apes_get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.apes_create_group_conversation(text,uuid[]) to authenticated;

alter table public.apes_conversations enable row level security;
alter table public.apes_conversation_members enable row level security;
alter table public.apes_messages enable row level security;

drop policy if exists "Members read their APES conversations" on public.apes_conversations;
create policy "Members read their APES conversations"
on public.apes_conversations for select to authenticated
using (public.apes_is_messenger_member(id));

drop policy if exists "Members read conversation participants" on public.apes_conversation_members;
create policy "Members read conversation participants"
on public.apes_conversation_members for select to authenticated
using (user_id = (select auth.uid()) or public.apes_is_messenger_member(conversation_id));

drop policy if exists "Members update own read and display settings" on public.apes_conversation_members;
create policy "Members update own read and display settings"
on public.apes_conversation_members for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Members read messages in their conversations" on public.apes_messages;
create policy "Members read messages in their conversations"
on public.apes_messages for select to authenticated
using (public.apes_is_messenger_member(conversation_id));

drop policy if exists "Members send messages in their conversations" on public.apes_messages;
create policy "Members send messages in their conversations"
on public.apes_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.apes_is_messenger_member(conversation_id)
  and (reply_to_id is null or exists (
    select 1 from public.apes_messages parent
    where parent.id = reply_to_id and parent.conversation_id = apes_messages.conversation_id
  ))
);

revoke all on public.apes_conversations,public.apes_conversation_members,public.apes_messages from anon,authenticated;
grant select on public.apes_conversations,public.apes_conversation_members,public.apes_messages to authenticated;
grant update(last_read_at,is_pinned,is_muted) on public.apes_conversation_members to authenticated;
grant insert on public.apes_messages to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.apes_messages;
    exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.apes_conversation_members;
    exception when duplicate_object then null; end;
  end if;
end $$;
