
create table if not exists public.apes_group_member_registry (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_no bigint not null,
  status text not null default 'active' check (status in ('active','left')),
  first_joined_at timestamptz not null default now(),
  last_joined_at timestamptz not null default now(),
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_group_member_registry_group_user_unique unique (group_id,user_id),
  constraint apes_group_member_registry_group_no_unique unique (group_id,member_no),
  constraint apes_group_member_registry_status_dates_check
    check ((status='active' and left_at is null) or (status='left' and left_at is not null))
);

create index if not exists apes_group_member_registry_group_status_idx
  on public.apes_group_member_registry(group_id,status,member_no);

alter table public.apes_group_member_registry enable row level security;

drop policy if exists "Group leaders can view member registry" on public.apes_group_member_registry;
create policy "Group leaders can view member registry"
on public.apes_group_member_registry
for select
to authenticated
using (
  apes_internal.special_group_tier(group_id,auth.uid()) in ('gold','silver')
  or apes_internal.is_legacy_community_group_moderator(group_id)
);

revoke all on public.apes_group_member_registry from anon, authenticated;
grant select on public.apes_group_member_registry to authenticated;

create or replace function apes_internal.sync_group_member_registry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_member_no bigint;
begin
  if tg_op='INSERT' then
    -- Serialize number allocation per group to avoid duplicate registry numbers.
    perform 1 from public.community_groups where id=new.group_id for update;

    select r.member_no into v_member_no
    from public.apes_group_member_registry r
    where r.group_id=new.group_id and r.user_id=new.user_id;

    if v_member_no is null then
      select coalesce(max(r.member_no),0)+1 into v_member_no
      from public.apes_group_member_registry r
      where r.group_id=new.group_id;

      insert into public.apes_group_member_registry
        (group_id,user_id,member_no,status,first_joined_at,last_joined_at,left_at,updated_at)
      values
        (new.group_id,new.user_id,v_member_no,'active',new.joined_at,new.joined_at,null,now());
    else
      update public.apes_group_member_registry
      set status='active',
          last_joined_at=new.joined_at,
          left_at=null,
          updated_at=now()
      where group_id=new.group_id and user_id=new.user_id;
    end if;
    return new;
  elsif tg_op='DELETE' then
    update public.apes_group_member_registry
    set status='left',left_at=now(),updated_at=now()
    where group_id=old.group_id and user_id=old.user_id;
    return old;
  end if;
  return null;
end;
$function$;

revoke all on function apes_internal.sync_group_member_registry() from public,anon,authenticated;

drop trigger if exists apes_group_member_registry_sync on public.community_group_members;
create trigger apes_group_member_registry_sync
after insert or delete on public.community_group_members
for each row execute function apes_internal.sync_group_member_registry();

-- Backfill current memberships, preserving first-seen order as each group's registry number.
with ranked as (
  select m.group_id,m.user_id,m.joined_at,
         row_number() over (partition by m.group_id order by m.joined_at,m.user_id) as member_no
  from public.community_group_members m
)
insert into public.apes_group_member_registry
  (group_id,user_id,member_no,status,first_joined_at,last_joined_at,left_at)
select group_id,user_id,member_no,'active',joined_at,joined_at,null
from ranked
on conflict (group_id,user_id) do update
set status='active',left_at=null,last_joined_at=excluded.last_joined_at,updated_at=now();
