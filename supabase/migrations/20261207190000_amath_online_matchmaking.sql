create table if not exists public.amath_online_matches (
  id uuid primary key default gen_random_uuid(),
  player1_user_id uuid not null references auth.users(id) on delete cascade,
  player2_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','completed','abandoned')),
  current_turn_user_id uuid references auth.users(id) on delete set null,
  game_state jsonb not null,
  player1_score integer not null default 0 check (player1_score >= 0),
  player2_score integer not null default 0 check (player2_score >= 0),
  winner_user_id uuid references auth.users(id) on delete set null,
  version bigint not null default 1 check (version > 0),
  last_move_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint amath_online_distinct_players check (player1_user_id <> player2_user_id)
);

create index if not exists amath_online_matches_player1_active_idx
  on public.amath_online_matches(player1_user_id, created_at desc) where status = 'active';
create index if not exists amath_online_matches_player2_active_idx
  on public.amath_online_matches(player2_user_id, created_at desc) where status = 'active';

create table if not exists public.amath_online_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting','matched','cancelled')),
  match_id uuid references public.amath_online_matches(id) on delete set null,
  queued_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists amath_online_queue_waiting_idx
  on public.amath_online_queue(queued_at) where status = 'waiting';

create table if not exists public.amath_online_player_locks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  match_id uuid not null references public.amath_online_matches(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists amath_online_player_locks_match_idx
  on public.amath_online_player_locks(match_id);

alter table public.amath_online_matches enable row level security;
alter table public.amath_online_queue enable row level security;
alter table public.amath_online_player_locks enable row level security;

revoke all on public.amath_online_matches from public, anon, authenticated;
revoke all on public.amath_online_queue from public, anon, authenticated;
revoke all on public.amath_online_player_locks from public, anon, authenticated;
grant select, insert, update, delete on public.amath_online_matches to service_role;
grant select, insert, update, delete on public.amath_online_queue to service_role;
grant select, insert, update, delete on public.amath_online_player_locks to service_role;

create or replace function public.amath_join_online_queue(p_user_id uuid)
returns jsonb
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_active_match uuid;
  v_queue_id uuid;
  v_opponent_user_id uuid;
  v_opponent_queue_id uuid;
  v_match_id uuid;
  v_player1 uuid;
  v_player2 uuid;
  v_tiles text[] := array[]::text[];
  v_tile text;
  v_count integer;
  v_i integer;
  v_j integer;
  v_swap text;
  v_board jsonb;
  v_state jsonb;
begin
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'invalid_player';
  end if;

  select l.match_id into v_active_match
  from public.amath_online_player_locks l
  join public.amath_online_matches m on m.id = l.match_id and m.status = 'active'
  where l.user_id = p_user_id;

  if v_active_match is not null then
    return jsonb_build_object('status','matched','match_id',v_active_match,'already_active',true);
  end if;

  insert into public.amath_online_queue(user_id,status,match_id,queued_at,updated_at)
  values (p_user_id,'waiting',null,now(),now())
  on conflict (user_id) do update
    set status='waiting', match_id=null, queued_at=now(), updated_at=now()
  returning id into v_queue_id;

  select q.id, q.user_id
    into v_opponent_queue_id, v_opponent_user_id
  from public.amath_online_queue q
  where q.status='waiting'
    and q.user_id <> p_user_id
    and q.queued_at > now() - interval '10 minutes'
    and not exists (
      select 1 from public.amath_online_player_locks l
      where l.user_id = q.user_id
    )
  order by q.queued_at, q.id
  for update skip locked
  limit 1;

  if v_opponent_user_id is null then
    return jsonb_build_object('status','waiting','queue_id',v_queue_id);
  end if;

  v_player1 := v_opponent_user_id;
  v_player2 := p_user_id;

  for v_tile, v_count in
    select t.tile, t.tile_count
    from (values
      ('0',5),('1',8),('2',7),('3',6),('4',6),('5',6),('6',5),('7',5),('8',5),('9',5),
      ('+',7),('-',7),('×',6),('÷',6),('=',10)
    ) as t(tile,tile_count)
  loop
    for v_i in 1..v_count loop
      v_tiles := array_append(v_tiles, v_tile);
    end loop;
  end loop;

  for v_i in reverse array_length(v_tiles,1)..2 loop
    v_j := floor(random() * v_i)::integer + 1;
    v_swap := v_tiles[v_i];
    v_tiles[v_i] := v_tiles[v_j];
    v_tiles[v_j] := v_swap;
  end loop;

  select jsonb_agg(row_data order by row_number)
    into v_board
  from (
    select row_number,
      (select jsonb_agg(null::jsonb order by col_number)
       from generate_series(1,15) as c(col_number)) as row_data
    from generate_series(1,15) as r(row_number)
  ) as board_rows;

  v_state := jsonb_build_object(
    'board', v_board,
    'bag', to_jsonb(v_tiles[17:array_length(v_tiles,1)]),
    'player1_rack', to_jsonb(v_tiles[1:8]),
    'player2_rack', to_jsonb(v_tiles[9:16]),
    'consecutive_passes', 0,
    'history', jsonb_build_array()
  );

  insert into public.amath_online_matches(
    player1_user_id,player2_user_id,status,current_turn_user_id,game_state
  ) values (
    v_player1,v_player2,'active',v_player1,v_state
  ) returning id into v_match_id;

  insert into public.amath_online_player_locks(user_id,match_id)
  values (v_player1,v_match_id),(v_player2,v_match_id);

  update public.amath_online_queue
    set status='matched',match_id=v_match_id,updated_at=now()
    where user_id in (v_player1,v_player2);

  return jsonb_build_object(
    'status','matched',
    'match_id',v_match_id,
    'opponent_user_id',v_player1,
    'you_are_player1',false
  );
end;
$$;

revoke all on function public.amath_join_online_queue(uuid) from public, anon, authenticated;
grant execute on function public.amath_join_online_queue(uuid) to service_role;
