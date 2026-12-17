-- APES Battle Arena crash recovery.
-- State snapshots are only writable through the authenticated Edge Function and
-- service-role-only RPC wrappers. Realtime remains the low-latency transport.
alter table public.apes_arena_rooms
  add column if not exists current_state jsonb,
  add column if not exists state_version bigint not null default 0,
  add column if not exists state_saved_at timestamptz,
  add column if not exists host_lease_until timestamptz not null default (now() + interval '25 seconds');

comment on column public.apes_arena_rooms.current_state is
  'Latest host-authored crash-recovery snapshot; only returned through the authenticated APES Arena Edge Function to room members.';
comment on column public.apes_arena_rooms.state_version is
  'Monotonic host snapshot version used to reject stale or out-of-order recovery writes.';
comment on column public.apes_arena_rooms.state_saved_at is
  'Timestamp of the latest durable APES Arena match snapshot.';
comment on column public.apes_arena_rooms.host_lease_until is
  'Expiry of the current host authority lease; members may claim host only after this timestamp.';

create or replace function private.apes_arena_heartbeat(p_user_id uuid, p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
begin
  update public.apes_arena_room_players
  set last_seen_at = now()
  where room_id = p_room_id and user_id = p_user_id;

  if not found then
    raise exception 'arena_not_a_player';
  end if;

  update public.apes_arena_rooms r
  set expires_at = now() + interval '5 minutes',
      host_lease_until = case
        when r.host_user_id = p_user_id then now() + interval '25 seconds'
        else r.host_lease_until
      end,
      updated_at = now()
  where r.id = p_room_id
    and r.status in ('waiting', 'playing');

  return jsonb_build_object('status', 'ok');
end;
$function$;

create or replace function private.apes_arena_save_state(
  p_user_id uuid,
  p_room_id uuid,
  p_state jsonb,
  p_state_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_room public.apes_arena_rooms%rowtype;
begin
  if p_user_id is null or p_room_id is null or p_state_version is null or p_state_version < 1
     or jsonb_typeof(p_state) is distinct from 'object'
     or jsonb_typeof(p_state->'players') is distinct from 'array' then
    raise exception 'arena_invalid_state_snapshot';
  end if;

  select * into v_room
  from public.apes_arena_rooms
  where id = p_room_id
  for update;

  if not found then
    return jsonb_build_object('status', 'room_not_found');
  end if;
  if v_room.host_user_id <> p_user_id then
    return jsonb_build_object('status', 'host_changed');
  end if;
  if v_room.host_lease_until <= now() then
    return jsonb_build_object('status', 'lease_expired');
  end if;
  if v_room.status <> 'playing' or v_room.expires_at <= now() then
    return jsonb_build_object('status', 'room_not_playing');
  end if;
  if p_state_version <= v_room.state_version then
    return jsonb_build_object('status', 'stale_snapshot', 'state_version', v_room.state_version);
  end if;

  update public.apes_arena_rooms
  set current_state = p_state,
      state_version = p_state_version,
      state_saved_at = now(),
      host_lease_until = now() + interval '25 seconds',
      expires_at = now() + interval '5 minutes',
      updated_at = now()
  where id = p_room_id
    and host_user_id = p_user_id
    and status = 'playing';

  return jsonb_build_object('status', 'saved', 'state_version', p_state_version);
end;
$function$;

create or replace function private.apes_arena_claim_host(p_user_id uuid, p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_room public.apes_arena_rooms%rowtype;
begin
  if p_user_id is null or p_room_id is null then
    raise exception 'arena_invalid_player';
  end if;

  select * into v_room
  from public.apes_arena_rooms
  where id = p_room_id
  for update;

  if not found then
    return jsonb_build_object('status', 'room_not_found');
  end if;
  if v_room.status <> 'playing' or v_room.expires_at <= now() then
    return jsonb_build_object('status', 'room_not_playing');
  end if;
  if not exists (
    select 1 from public.apes_arena_room_players rp
    where rp.room_id = p_room_id and rp.user_id = p_user_id
  ) then
    raise exception 'arena_not_a_player';
  end if;

  if v_room.host_user_id = p_user_id then
    update public.apes_arena_rooms
    set host_lease_until = now() + interval '25 seconds',
        expires_at = now() + interval '5 minutes',
        updated_at = now()
    where id = p_room_id;
    return jsonb_build_object(
      'status', 'already_host',
      'host_user_id', p_user_id,
      'host_lease_until', now() + interval '25 seconds'
    );
  end if;

  if v_room.host_lease_until > now() then
    return jsonb_build_object(
      'status', 'host_active',
      'host_lease_until', v_room.host_lease_until
    );
  end if;

  update public.apes_arena_rooms
  set host_user_id = p_user_id,
      host_lease_until = now() + interval '25 seconds',
      expires_at = now() + interval '5 minutes',
      updated_at = now()
  where id = p_room_id;

  return jsonb_build_object('status', 'claimed', 'host_user_id', p_user_id);
end;
$function$;

create or replace function public.apes_arena_save_state(
  p_user_id uuid,
  p_room_id uuid,
  p_state jsonb,
  p_state_version bigint
)
returns jsonb
language sql
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select private.apes_arena_save_state(p_user_id, p_room_id, p_state, p_state_version);
$function$;

create or replace function public.apes_arena_claim_host(p_user_id uuid, p_room_id uuid)
returns jsonb
language sql
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select private.apes_arena_claim_host(p_user_id, p_room_id);
$function$;

revoke all on function private.apes_arena_save_state(uuid, uuid, jsonb, bigint) from public, anon, authenticated;
revoke all on function private.apes_arena_claim_host(uuid, uuid) from public, anon, authenticated;
revoke all on function public.apes_arena_save_state(uuid, uuid, jsonb, bigint) from public, anon, authenticated;
revoke all on function public.apes_arena_claim_host(uuid, uuid) from public, anon, authenticated;
grant execute on function private.apes_arena_save_state(uuid, uuid, jsonb, bigint) to service_role;
grant execute on function private.apes_arena_claim_host(uuid, uuid) to service_role;
grant execute on function public.apes_arena_save_state(uuid, uuid, jsonb, bigint) to service_role;
grant execute on function public.apes_arena_claim_host(uuid, uuid) to service_role;
