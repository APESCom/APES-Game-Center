-- APES CROSSWORD: online matches, leaderboards, tournaments and owner-approved Silver prizes.

-- Reproducible, idempotent schema snapshot for Supabase project kjnhcsyknsmaxvhylzup.

create table if not exists public.crossword_tournaments (
  id uuid default gen_random_uuid() not null,
  slug text not null,
  title text not null,
  description text default ''::text not null,
  status text default 'draft'::text not null,
  capacity integer not null,
  registration_opens_at timestamp with time zone not null,
  registration_closes_at timestamp with time zone not null,
  starts_at timestamp with time zone not null,
  prize_distribution jsonb default '[]'::jsonb not null,
  prize_pool_silver bigint default 0 not null,
  owner_user_id uuid not null,
  finalized_at timestamp with time zone,
  cancelled_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint crossword_tournaments_capacity_check CHECK ((capacity = ANY (ARRAY[8, 16, 32, 64]))),
  constraint crossword_tournaments_dates_check CHECK (((registration_closes_at > registration_opens_at) AND (starts_at >= registration_closes_at))),
  constraint crossword_tournaments_description_check CHECK ((char_length(description) <= 2000)),
  constraint crossword_tournaments_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  constraint crossword_tournaments_pkey PRIMARY KEY (id),
  constraint crossword_tournaments_prize_distribution_check CHECK ((jsonb_typeof(prize_distribution) = 'array'::text)),
  constraint crossword_tournaments_prize_pool_silver_check CHECK (((prize_pool_silver >= 0) AND (prize_pool_silver <= 100000))),
  constraint crossword_tournaments_slug_key UNIQUE (slug),
  constraint crossword_tournaments_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'open'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text]))),
  constraint crossword_tournaments_title_check CHECK (((char_length(title) >= 3) AND (char_length(title) <= 120)))
);

create table if not exists public.crossword_tournament_entries (
  id uuid default gen_random_uuid() not null,
  tournament_id uuid not null,
  user_id uuid not null,
  display_name text not null,
  status text default 'registered'::text not null,
  seed integer,
  registered_at timestamp with time zone default now() not null,
  constraint crossword_tournament_entries_pkey PRIMARY KEY (id),
  constraint crossword_tournament_entries_status_check CHECK ((status = ANY (ARRAY['registered'::text, 'withdrawn'::text, 'disqualified'::text]))),
  constraint crossword_tournament_entries_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE CASCADE,
  constraint crossword_tournament_entries_tournament_id_id_key UNIQUE (tournament_id, id),
  constraint crossword_tournament_entries_tournament_id_user_id_key UNIQUE (tournament_id, user_id),
  constraint crossword_tournament_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT
);

create table if not exists public.crossword_matches (
  id uuid default gen_random_uuid() not null,
  player1_user_id uuid not null,
  player2_user_id uuid not null,
  tournament_id uuid,
  status text default 'active'::text not null,
  current_turn_user_id uuid,
  game_state jsonb not null,
  player1_score integer default 0 not null,
  player2_score integer default 0 not null,
  winner_user_id uuid,
  version bigint default 1 not null,
  last_move_at timestamp with time zone default now() not null,
  created_at timestamp with time zone default now() not null,
  finished_at timestamp with time zone,
  constraint crossword_matches_current_turn_user_id_fkey FOREIGN KEY (current_turn_user_id) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint crossword_matches_distinct_players CHECK ((player1_user_id <> player2_user_id)),
  constraint crossword_matches_pkey PRIMARY KEY (id),
  constraint crossword_matches_player1_user_id_fkey FOREIGN KEY (player1_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  constraint crossword_matches_player2_user_id_fkey FOREIGN KEY (player2_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  constraint crossword_matches_status_check CHECK ((status = ANY (ARRAY['active'::text, 'completed'::text, 'cancelled'::text]))),
  constraint crossword_matches_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE RESTRICT,
  constraint crossword_matches_winner_check CHECK (((winner_user_id IS NULL) OR ((winner_user_id = player1_user_id) OR (winner_user_id = player2_user_id)))),
  constraint crossword_matches_winner_user_id_fkey FOREIGN KEY (winner_user_id) REFERENCES auth.users(id) ON DELETE SET NULL
);

create table if not exists public.crossword_queue (
  user_id uuid not null,
  tournament_id uuid,
  status text default 'waiting'::text not null,
  match_id uuid,
  queued_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint crossword_queue_match_id_fkey FOREIGN KEY (match_id) REFERENCES crossword_matches(id) ON DELETE SET NULL,
  constraint crossword_queue_pkey PRIMARY KEY (user_id),
  constraint crossword_queue_status_check CHECK ((status = ANY (ARRAY['waiting'::text, 'matched'::text, 'cancelled'::text]))),
  constraint crossword_queue_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE CASCADE,
  constraint crossword_queue_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.crossword_player_locks (
  user_id uuid not null,
  match_id uuid not null,
  created_at timestamp with time zone default now() not null,
  constraint crossword_player_locks_match_id_fkey FOREIGN KEY (match_id) REFERENCES crossword_matches(id) ON DELETE CASCADE,
  constraint crossword_player_locks_pkey PRIMARY KEY (user_id),
  constraint crossword_player_locks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.crossword_match_result_events (
  match_id uuid not null,
  tournament_id uuid,
  recorded_at timestamp with time zone default now() not null,
  constraint crossword_match_result_events_match_id_fkey FOREIGN KEY (match_id) REFERENCES crossword_matches(id) ON DELETE RESTRICT,
  constraint crossword_match_result_events_pkey PRIMARY KEY (match_id),
  constraint crossword_match_result_events_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE RESTRICT
);

create table if not exists public.crossword_player_stats (
  user_id uuid not null,
  matches_played integer default 0 not null,
  wins integer default 0 not null,
  losses integer default 0 not null,
  draws integer default 0 not null,
  score_for bigint default 0 not null,
  score_against bigint default 0 not null,
  last_played_at timestamp with time zone,
  updated_at timestamp with time zone default now() not null,
  constraint crossword_player_stats_counts_nonnegative CHECK (((matches_played >= 0) AND (wins >= 0) AND (losses >= 0) AND (draws >= 0))),
  constraint crossword_player_stats_pkey PRIMARY KEY (user_id),
  constraint crossword_player_stats_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.crossword_tournament_results (
  id uuid default gen_random_uuid() not null,
  tournament_id uuid not null,
  entry_id uuid not null,
  user_id uuid not null,
  placement integer not null,
  ranking_points integer default 0 not null,
  wins integer default 0 not null,
  draws integer default 0 not null,
  losses integer default 0 not null,
  matches_played integer default 0 not null,
  score_for bigint default 0 not null,
  score_against bigint default 0 not null,
  score_difference bigint default 0 not null,
  created_at timestamp with time zone default now() not null,
  constraint crossword_tournament_results_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES crossword_tournament_entries(id) ON DELETE RESTRICT,
  constraint crossword_tournament_results_pkey PRIMARY KEY (id),
  constraint crossword_tournament_results_placement_check CHECK ((placement >= 1)),
  constraint crossword_tournament_results_tournament_id_entry_id_key UNIQUE (tournament_id, entry_id),
  constraint crossword_tournament_results_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE RESTRICT,
  constraint crossword_tournament_results_tournament_id_placement_key UNIQUE (tournament_id, placement),
  constraint crossword_tournament_results_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT
);

create table if not exists public.crossword_tournament_payouts (
  id uuid default gen_random_uuid() not null,
  tournament_id uuid not null,
  entry_id uuid not null,
  user_id uuid not null,
  placement integer not null,
  amount_silver bigint not null,
  coin_ledger_id uuid,
  idempotency_key text not null,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now() not null,
  paid_at timestamp with time zone,
  constraint crossword_tournament_payouts_amount_silver_check CHECK ((amount_silver > 0)),
  constraint crossword_tournament_payouts_coin_ledger_id_fkey FOREIGN KEY (coin_ledger_id) REFERENCES coin_ledger(id) ON DELETE RESTRICT,
  constraint crossword_tournament_payouts_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES crossword_tournament_entries(id) ON DELETE RESTRICT,
  constraint crossword_tournament_payouts_idempotency_key_key UNIQUE (idempotency_key),
  constraint crossword_tournament_payouts_pkey PRIMARY KEY (id),
  constraint crossword_tournament_payouts_placement_check CHECK (((placement >= 1) AND (placement <= 10))),
  constraint crossword_tournament_payouts_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'void'::text]))),
  constraint crossword_tournament_payouts_tournament_id_entry_id_key UNIQUE (tournament_id, entry_id),
  constraint crossword_tournament_payouts_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE RESTRICT,
  constraint crossword_tournament_payouts_tournament_id_placement_key UNIQUE (tournament_id, placement),
  constraint crossword_tournament_payouts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT
);

create table if not exists public.crossword_tournament_audit (
  id uuid default gen_random_uuid() not null,
  tournament_id uuid,
  actor_user_id uuid,
  action text not null,
  details jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  constraint crossword_tournament_audit_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint crossword_tournament_audit_pkey PRIMARY KEY (id),
  constraint crossword_tournament_audit_tournament_id_fkey FOREIGN KEY (tournament_id) REFERENCES crossword_tournaments(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS crossword_matches_created_idx ON public.crossword_matches USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS crossword_matches_players_idx ON public.crossword_matches USING btree (player1_user_id, player2_user_id, status);

CREATE INDEX IF NOT EXISTS crossword_matches_tournament_idx ON public.crossword_matches USING btree (tournament_id, status, finished_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS crossword_tournament_pair_once_idx ON public.crossword_matches USING btree (tournament_id, LEAST(player1_user_id, player2_user_id), GREATEST(player1_user_id, player2_user_id)) WHERE (tournament_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS crossword_stats_leaderboard_idx ON public.crossword_player_stats USING btree (wins DESC, score_for DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS crossword_queue_waiting_idx ON public.crossword_queue USING btree (tournament_id, queued_at) WHERE (status = 'waiting'::text);

CREATE INDEX IF NOT EXISTS crossword_tournament_audit_idx ON public.crossword_tournament_audit USING btree (tournament_id, created_at DESC);

CREATE INDEX IF NOT EXISTS crossword_entries_tournament_idx ON public.crossword_tournament_entries USING btree (tournament_id, status, registered_at);

alter table public.crossword_tournaments enable row level security;

alter table public.crossword_tournament_entries enable row level security;

alter table public.crossword_matches enable row level security;

alter table public.crossword_queue enable row level security;

alter table public.crossword_player_locks enable row level security;

alter table public.crossword_match_result_events enable row level security;

alter table public.crossword_player_stats enable row level security;

alter table public.crossword_tournament_results enable row level security;

alter table public.crossword_tournament_payouts enable row level security;

alter table public.crossword_tournament_audit enable row level security;

drop policy if exists crossword_result_events_deny_client on public.crossword_match_result_events;

create policy crossword_result_events_deny_client on public.crossword_match_result_events for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_matches_deny_client on public.crossword_matches;

create policy crossword_matches_deny_client on public.crossword_matches for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_player_locks_deny_client on public.crossword_player_locks;

create policy crossword_player_locks_deny_client on public.crossword_player_locks for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_stats_deny_client on public.crossword_player_stats;

create policy crossword_stats_deny_client on public.crossword_player_stats for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_queue_deny_client on public.crossword_queue;

create policy crossword_queue_deny_client on public.crossword_queue for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_audit_deny_client on public.crossword_tournament_audit;

create policy crossword_audit_deny_client on public.crossword_tournament_audit for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_entries_deny_client on public.crossword_tournament_entries;

create policy crossword_entries_deny_client on public.crossword_tournament_entries for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_payouts_deny_client on public.crossword_tournament_payouts;

create policy crossword_payouts_deny_client on public.crossword_tournament_payouts for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_results_deny_client on public.crossword_tournament_results;

create policy crossword_results_deny_client on public.crossword_tournament_results for ALL to anon, authenticated using (false) with check (false);

drop policy if exists crossword_tournaments_deny_client on public.crossword_tournaments;

create policy crossword_tournaments_deny_client on public.crossword_tournaments for ALL to anon, authenticated using (false) with check (false);

revoke all on public.crossword_tournaments,
  public.crossword_tournament_entries,
  public.crossword_matches,
  public.crossword_queue,
  public.crossword_player_locks,
  public.crossword_match_result_events,
  public.crossword_player_stats,
  public.crossword_tournament_results,
  public.crossword_tournament_payouts,
  public.crossword_tournament_audit from anon, authenticated;

grant select, insert, update, delete on public.crossword_tournaments,
  public.crossword_tournament_entries,
  public.crossword_matches,
  public.crossword_queue,
  public.crossword_player_locks,
  public.crossword_match_result_events,
  public.crossword_player_stats,
  public.crossword_tournament_results,
  public.crossword_tournament_payouts,
  public.crossword_tournament_audit to service_role;

CREATE OR REPLACE FUNCTION public.crossword_finalize_tournament(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_count integer;
  v_active integer;
  v_payout_count integer;
  v_results jsonb;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status='completed' then
    select pg_catalog.count(*)::integer into v_payout_count from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
    return pg_catalog.jsonb_build_object('ok',true,'already_finalized',true,'payouts',v_payout_count);
  end if;
  if v_tournament.status<>'in_progress' then raise exception 'tournament_not_running'; end if;
  select pg_catalog.count(*)::integer into v_active from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='active';
  if v_active>0 then raise exception 'active_matches_remaining'; end if;
  select pg_catalog.count(*)::integer into v_count from public.crossword_tournament_entries e where e.tournament_id=p_tournament_id and e.status='registered';
  if v_count<2 then raise exception 'not_enough_players'; end if;

  with sides as (
    select m.player1_user_id as user_id,m.player1_score as score_for,m.player2_score as score_against,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end as wins,
      case when m.winner_user_id is null then 1 else 0 end as draws,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end as losses
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
    union all
    select m.player2_user_id,m.player2_score,m.player1_score,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end,
      case when m.winner_user_id is null then 1 else 0 end,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
  ), totals as (
    select e.id as entry_id,e.user_id,
      coalesce(pg_catalog.sum(s.wins),0)::integer as wins,
      coalesce(pg_catalog.sum(s.draws),0)::integer as draws,
      coalesce(pg_catalog.sum(s.losses),0)::integer as losses,
      coalesce(pg_catalog.count(s.user_id),0)::integer as matches_played,
      coalesce(pg_catalog.sum(s.score_for),0)::bigint as score_for,
      coalesce(pg_catalog.sum(s.score_against),0)::bigint as score_against
    from public.crossword_tournament_entries e
    left join sides s on s.user_id=e.user_id
    where e.tournament_id=p_tournament_id and e.status='registered'
    group by e.id,e.user_id
  ), ranked as (
    select t.*,(t.wins*3+t.draws)::integer as ranking_points,
      (t.score_for-t.score_against)::bigint as score_difference,
      pg_catalog.row_number() over(order by (t.wins*3+t.draws) desc,t.wins desc,
        (t.score_for-t.score_against) desc,t.score_for desc,t.user_id asc)::integer as placement
    from totals t
  )
  insert into public.crossword_tournament_results(
    tournament_id,entry_id,user_id,placement,ranking_points,wins,draws,losses,matches_played,score_for,score_against,score_difference
  )
  select p_tournament_id,r.entry_id,r.user_id,r.placement,r.ranking_points,r.wins,r.draws,r.losses,r.matches_played,
    r.score_for,r.score_against,r.score_difference
  from ranked r order by r.placement;

  insert into public.crossword_tournament_payouts(tournament_id,entry_id,user_id,placement,amount_silver,idempotency_key)
  select p_tournament_id,r.entry_id,r.user_id,r.placement,(prize->>'silver')::bigint,
    'crossword-tournament:'||p_tournament_id::text||':'||r.placement::text
  from public.crossword_tournament_results r
  cross join lateral pg_catalog.jsonb_array_elements(v_tournament.prize_distribution) prize
  where r.tournament_id=p_tournament_id
    and (prize->>'place')::integer=r.placement
    and (prize->>'silver')::bigint>0;

  update public.crossword_tournaments set status='completed',finalized_at=pg_catalog.clock_timestamp(),updated_at=pg_catalog.clock_timestamp()
  where id=p_tournament_id;

  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'placement',r.placement,'user_id',r.user_id,'display_name',e.display_name,
    'ranking_points',r.ranking_points,'wins',r.wins,'draws',r.draws,'losses',r.losses,
    'score_for',r.score_for,'score_difference',r.score_difference
  ) order by r.placement) into v_results
  from public.crossword_tournament_results r join public.crossword_tournament_entries e on e.id=r.entry_id
  where r.tournament_id=p_tournament_id and r.placement<=10;
  select pg_catalog.count(*)::integer into v_payout_count from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
  return pg_catalog.jsonb_build_object('ok',true,'already_finalized',false,'payouts',v_payout_count,'top10',coalesce(v_results,'[]'::jsonb));
end;
$function$
;

revoke all on function public.crossword_finalize_tournament(p_tournament_id uuid) from public, anon, authenticated;

grant execute on function public.crossword_finalize_tournament(p_tournament_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.crossword_join_queue(p_user_id uuid, p_tournament_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_opponent uuid; v_board jsonb; v_bag text[]; v_match uuid; v_turn uuid;
  v_queue_status text; v_queue_tournament uuid; v_event_status text; v_match_status text;
begin
  if p_user_id is null then raise exception 'invalid_player'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(p_tournament_id::text,'casual') || ':crossword_queue',0));
  if not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'invalid_player_profile'; end if;
  if exists(select 1 from public.crossword_player_locks l join public.crossword_matches m on m.id=l.match_id
            where l.user_id=p_user_id and m.status='active') then raise exception 'already_in_match'; end if;
  if p_tournament_id is not null then
    select t.status into v_event_status from public.crossword_tournaments t where t.id=p_tournament_id for update;
    if v_event_status is distinct from 'in_progress' then raise exception 'tournament_not_running'; end if;
    if not exists(select 1 from public.crossword_tournament_entries e where e.tournament_id=p_tournament_id and e.user_id=p_user_id and e.status='registered') then
      raise exception 'tournament_registration_required';
    end if;
  end if;
  select q.status,q.tournament_id,q.match_id into v_queue_status,v_queue_tournament,v_match
  from public.crossword_queue q where q.user_id=p_user_id for update;
  if v_queue_status='waiting' then
    if v_queue_tournament is distinct from p_tournament_id then raise exception 'already_waiting_in_other_queue'; end if;
    return pg_catalog.jsonb_build_object('status','waiting');
  elsif v_queue_status='matched' and v_match is not null then
    select m.status into v_match_status from public.crossword_matches m where m.id=v_match;
    if v_match_status='active' then return pg_catalog.jsonb_build_object('status','matched','match_id',v_match); end if;
    update public.crossword_queue set status='cancelled',match_id=null,updated_at=pg_catalog.clock_timestamp() where user_id=p_user_id;
  end if;
  select q.user_id into v_opponent from public.crossword_queue q
  where q.status='waiting' and q.tournament_id is not distinct from p_tournament_id and q.user_id<>p_user_id
    and not exists(select 1 from public.crossword_player_locks l where l.user_id=q.user_id)
    and (p_tournament_id is null or not exists(
      select 1 from public.crossword_matches m where m.tournament_id=p_tournament_id
      and ((m.player1_user_id=p_user_id and m.player2_user_id=q.user_id) or (m.player1_user_id=q.user_id and m.player2_user_id=p_user_id))
    ))
  order by q.queued_at for update skip locked limit 1;
  if v_opponent is null then
    insert into public.crossword_queue(user_id,tournament_id,status,match_id,queued_at,updated_at)
    values(p_user_id,p_tournament_id,'waiting',null,pg_catalog.clock_timestamp(),pg_catalog.clock_timestamp())
    on conflict(user_id) do update set tournament_id=excluded.tournament_id,status='waiting',match_id=null,queued_at=excluded.queued_at,updated_at=excluded.updated_at;
    return pg_catalog.jsonb_build_object('status','waiting');
  end if;
  select pg_catalog.jsonb_agg(q.row_data order by q.row_number) into v_board
  from (select r as row_number,pg_catalog.jsonb_agg(null::text order by c) as row_data
    from pg_catalog.generate_series(0,14) r cross join pg_catalog.generate_series(0,14) c group by r) q;
  select pg_catalog.array_agg(counts.letter order by pg_catalog.random()) into v_bag
  from (values ('A',9),('B',2),('C',2),('D',4),('E',12),('F',2),('G',3),('H',2),('I',9),('J',1),('K',1),('L',4),('M',2),
    ('N',6),('O',8),('P',2),('Q',1),('R',6),('S',4),('T',6),('U',4),('V',2),('W',2),('X',1),('Y',2),('Z',1)) as counts(letter,n)
  cross join lateral pg_catalog.generate_series(1,counts.n) as copies(i);
  v_turn:=case when pg_catalog.random()<0.5 then v_opponent else p_user_id end;
  insert into public.crossword_matches(player1_user_id,player2_user_id,tournament_id,status,current_turn_user_id,game_state)
  values(v_opponent,p_user_id,p_tournament_id,'active',v_turn,
    pg_catalog.jsonb_build_object('board',v_board,'player1_rack',to_jsonb(v_bag[1:7]),'player2_rack',to_jsonb(v_bag[8:14]),
      'bag',to_jsonb(v_bag[15:98]),'consecutive_passes',0,'history','[]'::jsonb))
  returning id into v_match;
  update public.crossword_queue set status='matched',match_id=v_match,updated_at=pg_catalog.clock_timestamp() where user_id in (v_opponent,p_user_id);
  insert into public.crossword_player_locks(user_id,match_id) values(v_opponent,v_match),(p_user_id,v_match);
  return pg_catalog.jsonb_build_object('status','matched','match_id',v_match);
end;
$function$
;

revoke all on function public.crossword_join_queue(p_user_id uuid, p_tournament_id uuid) from public, anon, authenticated;

grant execute on function public.crossword_join_queue(p_user_id uuid, p_tournament_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.crossword_pay_tournament_prizes(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_payout public.crossword_tournament_payouts%rowtype;
  v_ledger_id uuid;
  v_group_id uuid;
  v_paid integer := 0;
  v_existing integer := 0;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status<>'completed' then raise exception 'tournament_not_finalized'; end if;

  for v_payout in
    select * from public.crossword_tournament_payouts
    where tournament_id=p_tournament_id and status='pending'
    order by placement
    for update
  loop
    v_group_id:=pg_catalog.gen_random_uuid();
    insert into public.coin_ledger(
      transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata
    ) values (
      v_group_id,v_payout.user_id,'earned',v_payout.amount_silver,'tournament_prize','crossword_tournament',
      p_tournament_id::text,v_payout.idempotency_key,
      'รางวัลทัวร์นาเมนต์ APES Crossword อันดับ '||v_payout.placement::text,
      pg_catalog.jsonb_build_object('tournament_id',p_tournament_id,'placement',v_payout.placement)
    ) on conflict(idempotency_key) do nothing
    returning id into v_ledger_id;

    if v_ledger_id is not null then
      insert into public.wallets(user_id,balance,earned_balance,updated_at)
      values(v_payout.user_id,v_payout.amount_silver,v_payout.amount_silver,pg_catalog.clock_timestamp())
      on conflict(user_id) do update set
        balance=public.wallets.balance+excluded.balance,
        earned_balance=public.wallets.earned_balance+excluded.earned_balance,
        updated_at=pg_catalog.clock_timestamp();
      insert into public.coin_transactions(user_id,amount,transaction_type,description)
      values(v_payout.user_id,v_payout.amount_silver,'tournament_prize',
        'รางวัลทัวร์นาเมนต์ APES Crossword อันดับ '||v_payout.placement::text);
      v_paid:=v_paid+1;
    else
      select l.id into v_ledger_id from public.coin_ledger l where l.idempotency_key=v_payout.idempotency_key;
      v_existing:=v_existing+1;
    end if;

    update public.crossword_tournament_payouts
    set status='paid',coin_ledger_id=v_ledger_id,paid_at=coalesce(paid_at,pg_catalog.clock_timestamp())
    where id=v_payout.id;
  end loop;

  return pg_catalog.jsonb_build_object('ok',true,'paid_now',v_paid,'already_recorded',v_existing);
end;
$function$
;

revoke all on function public.crossword_pay_tournament_prizes(p_tournament_id uuid) from public, anon, authenticated;

grant execute on function public.crossword_pay_tournament_prizes(p_tournament_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.crossword_record_match_result(p_match_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_match public.crossword_matches%rowtype;
  v_inserted uuid;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  select * into v_match from public.crossword_matches where id=p_match_id for update;
  if not found or v_match.status<>'completed' then raise exception 'match_not_completed'; end if;
  insert into public.crossword_match_result_events(match_id,tournament_id)
  values(v_match.id,v_match.tournament_id)
  on conflict(match_id) do nothing
  returning match_id into v_inserted;
  if v_inserted is null then
    return pg_catalog.jsonb_build_object('ok',true,'reused',true);
  end if;

  insert into public.crossword_player_stats(user_id,matches_played,wins,losses,draws,score_for,score_against,last_played_at,updated_at)
  values
  (v_match.player1_user_id,1,
    case when v_match.winner_user_id=v_match.player1_user_id then 1 else 0 end,
    case when v_match.winner_user_id=v_match.player2_user_id then 1 else 0 end,
    case when v_match.winner_user_id is null then 1 else 0 end,
    v_match.player1_score,v_match.player2_score,v_now,v_now),
  (v_match.player2_user_id,1,
    case when v_match.winner_user_id=v_match.player2_user_id then 1 else 0 end,
    case when v_match.winner_user_id=v_match.player1_user_id then 1 else 0 end,
    case when v_match.winner_user_id is null then 1 else 0 end,
    v_match.player2_score,v_match.player1_score,v_now,v_now)
  on conflict(user_id) do update set
    matches_played=public.crossword_player_stats.matches_played+excluded.matches_played,
    wins=public.crossword_player_stats.wins+excluded.wins,
    losses=public.crossword_player_stats.losses+excluded.losses,
    draws=public.crossword_player_stats.draws+excluded.draws,
    score_for=public.crossword_player_stats.score_for+excluded.score_for,
    score_against=public.crossword_player_stats.score_against+excluded.score_against,
    last_played_at=excluded.last_played_at,updated_at=excluded.updated_at;
  return pg_catalog.jsonb_build_object('ok',true,'reused',false);
end;
$function$
;

revoke all on function public.crossword_record_match_result(p_match_id uuid) from public, anon, authenticated;

grant execute on function public.crossword_record_match_result(p_match_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.crossword_register_tournament(p_tournament_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_name text;
  v_entry uuid;
  v_count integer;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status<>'open' then raise exception 'tournament_not_open'; end if;
  if pg_catalog.clock_timestamp()<v_tournament.registration_opens_at then raise exception 'registration_not_started'; end if;
  if pg_catalog.clock_timestamp()>v_tournament.registration_closes_at then raise exception 'registration_closed'; end if;
  if not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'player_profile_not_found'; end if;
  select pg_catalog.count(*)::integer into v_count from public.crossword_tournament_entries e
  where e.tournament_id=p_tournament_id and e.status='registered';
  if exists(select 1 from public.crossword_tournament_entries e where e.tournament_id=p_tournament_id and e.user_id=p_user_id) then
    raise exception 'registration_already_used';
  end if;
  if v_count>=v_tournament.capacity then raise exception 'tournament_full'; end if;
  select coalesce(nullif(pg_catalog.btrim(p.display_name),''),nullif(p.username,''),'ผู้เล่น')
  into v_name from public.profiles p where p.id=p_user_id;
  insert into public.crossword_tournament_entries(tournament_id,user_id,display_name)
  values(p_tournament_id,p_user_id,v_name) returning id into v_entry;
  return pg_catalog.jsonb_build_object('ok',true,'entry_id',v_entry,'registered_count',v_count+1);
end;
$function$
;

revoke all on function public.crossword_register_tournament(p_tournament_id uuid, p_user_id uuid) from public, anon, authenticated;

grant execute on function public.crossword_register_tournament(p_tournament_id uuid, p_user_id uuid) to service_role;

-- Final ranking protections: ignore unplayed entries and calculate the complete TOP 10 in SQL.
CREATE OR REPLACE FUNCTION public.crossword_finalize_tournament(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_active integer;
  v_count integer;
  v_payout_count integer;
  v_results jsonb;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status='completed' then
    select pg_catalog.count(*)::integer into v_payout_count
    from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
    return pg_catalog.jsonb_build_object('ok',true,'already_finalized',true,'payouts',v_payout_count);
  end if;
  if v_tournament.status<>'in_progress' then raise exception 'tournament_not_running'; end if;
  select pg_catalog.count(*)::integer into v_active
  from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='active';
  if v_active>0 then raise exception 'active_matches_remaining'; end if;
  select pg_catalog.count(distinct p.user_id)::integer into v_count
  from public.crossword_matches m
  cross join lateral (values (m.player1_user_id),(m.player2_user_id)) as p(user_id)
  where m.tournament_id=p_tournament_id and m.status='completed';
  if v_count<2 then raise exception 'not_enough_played_players'; end if;

  with sides as (
    select m.player1_user_id as user_id,m.player1_score as score_for,m.player2_score as score_against,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end as wins,
      case when m.winner_user_id is null then 1 else 0 end as draws,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end as losses
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
    union all
    select m.player2_user_id,m.player2_score,m.player1_score,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end,
      case when m.winner_user_id is null then 1 else 0 end,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
  ), totals as (
    select e.id as entry_id,e.user_id,
      coalesce(pg_catalog.sum(s.wins),0)::integer as wins,
      coalesce(pg_catalog.sum(s.draws),0)::integer as draws,
      coalesce(pg_catalog.sum(s.losses),0)::integer as losses,
      coalesce(pg_catalog.count(s.user_id),0)::integer as matches_played,
      coalesce(pg_catalog.sum(s.score_for),0)::bigint as score_for,
      coalesce(pg_catalog.sum(s.score_against),0)::bigint as score_against
    from public.crossword_tournament_entries e
    left join sides s on s.user_id=e.user_id
    where e.tournament_id=p_tournament_id and e.status='registered'
    group by e.id,e.user_id
    having pg_catalog.count(s.user_id)>0
  ), ranked as (
    select t.*,(t.wins*3+t.draws)::integer as ranking_points,
      (t.score_for-t.score_against)::bigint as score_difference,
      pg_catalog.row_number() over(order by (t.wins*3+t.draws) desc,t.wins desc,
        (t.score_for-t.score_against) desc,t.score_for desc,t.user_id asc)::integer as placement
    from totals t
  )
  insert into public.crossword_tournament_results(
    tournament_id,entry_id,user_id,placement,ranking_points,wins,draws,losses,matches_played,score_for,score_against,score_difference
  )
  select p_tournament_id,r.entry_id,r.user_id,r.placement,r.ranking_points,r.wins,r.draws,r.losses,r.matches_played,
    r.score_for,r.score_against,r.score_difference
  from ranked r order by r.placement;

  insert into public.crossword_tournament_payouts(tournament_id,entry_id,user_id,placement,amount_silver,idempotency_key)
  select p_tournament_id,r.entry_id,r.user_id,r.placement,(prize->>'silver')::bigint,
    'crossword-tournament:'||p_tournament_id::text||':'||r.placement::text
  from public.crossword_tournament_results r
  cross join lateral pg_catalog.jsonb_array_elements(v_tournament.prize_distribution) prize
  where r.tournament_id=p_tournament_id
    and (prize->>'place')::integer=r.placement
    and (prize->>'silver')::bigint>0;

  update public.crossword_tournaments
  set status='completed',finalized_at=pg_catalog.clock_timestamp(),updated_at=pg_catalog.clock_timestamp()
  where id=p_tournament_id;

  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'placement',r.placement,'user_id',r.user_id,'display_name',e.display_name,
    'ranking_points',r.ranking_points,'wins',r.wins,'draws',r.draws,'losses',r.losses,
    'matches_played',r.matches_played,'score_for',r.score_for,'score_difference',r.score_difference
  ) order by r.placement) into v_results
  from public.crossword_tournament_results r
  join public.crossword_tournament_entries e on e.id=r.entry_id
  where r.tournament_id=p_tournament_id and r.placement<=10;
  select pg_catalog.count(*)::integer into v_payout_count
  from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
  return pg_catalog.jsonb_build_object('ok',true,'already_finalized',false,'payouts',v_payout_count,'top10',coalesce(v_results,'[]'::jsonb));
end;
$function$
;
revoke all on function public.crossword_finalize_tournament(p_tournament_id uuid) from public, anon, authenticated;
grant execute on function public.crossword_finalize_tournament(p_tournament_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.crossword_get_leaderboard()
 RETURNS TABLE(user_id uuid, matches_played integer, wins integer, losses integer, draws integer, score_for bigint, score_against bigint, ranking_points integer, score_difference bigint)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select s.user_id,s.matches_played,s.wins,s.losses,s.draws,s.score_for,s.score_against,
    (s.wins*3+s.draws)::integer as ranking_points,
    (s.score_for-s.score_against)::bigint as score_difference
  from public.crossword_player_stats s
  order by (s.wins*3+s.draws) desc,s.wins desc,
    (s.score_for-s.score_against) desc,s.score_for desc,s.user_id asc
  limit 10;
$function$
;
revoke all on function public.crossword_get_leaderboard() from public, anon, authenticated;
grant execute on function public.crossword_get_leaderboard() to service_role;

-- Owner-funded Silver payout: debit sponsor and credit winners atomically with idempotency.
CREATE OR REPLACE FUNCTION public.crossword_pay_tournament_prizes(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_payout public.crossword_tournament_payouts%rowtype;
  v_owner_wallet public.wallets%rowtype;
  v_debit_id uuid;
  v_credit_id uuid;
  v_group_id uuid;
  v_required bigint;
  v_paid integer:=0;
  v_existing integer:=0;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status<>'completed' then raise exception 'tournament_not_finalized'; end if;

  select coalesce(pg_catalog.sum(p.amount_silver),0)::bigint into v_required
  from public.crossword_tournament_payouts p
  where p.tournament_id=p_tournament_id and p.status='pending';

  if v_required=0 then
    return pg_catalog.jsonb_build_object('ok',true,'paid_now',0,'already_recorded',0,'required_silver',0);
  end if;

  select * into v_owner_wallet from public.wallets w where w.user_id=v_tournament.owner_user_id for update;
  if not found then raise exception 'sponsor_wallet_not_found'; end if;
  if v_owner_wallet.earned_balance<v_required then
    raise exception 'insufficient_sponsor_silver';
  end if;

  for v_payout in
    select * from public.crossword_tournament_payouts
    where tournament_id=p_tournament_id and status='pending'
    order by placement
    for update
  loop
    v_group_id:=pg_catalog.gen_random_uuid();
    v_debit_id:=null;
    insert into public.coin_ledger(
      transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata
    ) values (
      v_group_id,v_tournament.owner_user_id,'earned',-v_payout.amount_silver,'tournament_prize','crossword_tournament',
      p_tournament_id::text,v_payout.idempotency_key||':sponsor-debit',
      'สนับสนุนรางวัล APES Crossword อันดับ '||v_payout.placement::text,
      pg_catalog.jsonb_build_object('tournament_id',p_tournament_id,'placement',v_payout.placement,'recipient_user_id',v_payout.user_id)
    ) on conflict(idempotency_key) do nothing
    returning id into v_debit_id;

    if v_debit_id is not null then
      update public.wallets
      set balance=balance-v_payout.amount_silver,
          earned_balance=earned_balance-v_payout.amount_silver,
          updated_at=pg_catalog.clock_timestamp()
      where user_id=v_tournament.owner_user_id and earned_balance>=v_payout.amount_silver;
      if not found then raise exception 'insufficient_sponsor_silver'; end if;
      insert into public.coin_transactions(user_id,amount,transaction_type,description)
      values(v_tournament.owner_user_id,-v_payout.amount_silver,'tournament_prize',
        'สนับสนุนรางวัล APES Crossword อันดับ '||v_payout.placement::text);
    else
      select l.id into v_debit_id from public.coin_ledger l
      where l.idempotency_key=v_payout.idempotency_key||':sponsor-debit'
        and l.user_id=v_tournament.owner_user_id and l.amount=-v_payout.amount_silver;
      if v_debit_id is null then raise exception 'payout_debit_idempotency_conflict'; end if;
    end if;

    v_credit_id:=null;
    insert into public.coin_ledger(
      transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata
    ) values (
      v_group_id,v_payout.user_id,'earned',v_payout.amount_silver,'tournament_prize','crossword_tournament',
      p_tournament_id::text,v_payout.idempotency_key,
      'ได้รับรางวัลทัวร์นาเมนต์ APES Crossword อันดับ '||v_payout.placement::text,
      pg_catalog.jsonb_build_object('tournament_id',p_tournament_id,'placement',v_payout.placement,'sponsor_user_id',v_tournament.owner_user_id)
    ) on conflict(idempotency_key) do nothing
    returning id into v_credit_id;

    if v_credit_id is not null then
      insert into public.wallets(user_id,balance,earned_balance,updated_at)
      values(v_payout.user_id,v_payout.amount_silver,v_payout.amount_silver,pg_catalog.clock_timestamp())
      on conflict(user_id) do update set
        balance=public.wallets.balance+excluded.balance,
        earned_balance=public.wallets.earned_balance+excluded.earned_balance,
        updated_at=pg_catalog.clock_timestamp();
      insert into public.coin_transactions(user_id,amount,transaction_type,description)
      values(v_payout.user_id,v_payout.amount_silver,'tournament_prize',
        'ได้รับรางวัลทัวร์นาเมนต์ APES Crossword อันดับ '||v_payout.placement::text);
      v_paid:=v_paid+1;
    else
      select l.id into v_credit_id from public.coin_ledger l
      where l.idempotency_key=v_payout.idempotency_key
        and l.user_id=v_payout.user_id and l.amount=v_payout.amount_silver;
      if v_credit_id is null then raise exception 'payout_credit_idempotency_conflict'; end if;
      v_existing:=v_existing+1;
    end if;

    update public.crossword_tournament_payouts
    set status='paid',coin_ledger_id=v_credit_id,paid_at=coalesce(paid_at,pg_catalog.clock_timestamp())
    where id=v_payout.id;
  end loop;

  return pg_catalog.jsonb_build_object('ok',true,'paid_now',v_paid,'already_recorded',v_existing,'required_silver',v_required);
end;
$function$
;
revoke all on function public.crossword_pay_tournament_prizes(p_tournament_id uuid) from public, anon, authenticated;
grant execute on function public.crossword_pay_tournament_prizes(p_tournament_id uuid) to service_role;

-- Final tournament settlement also clears stale waiting queues and completed player locks.
CREATE OR REPLACE FUNCTION public.crossword_finalize_tournament(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_tournament public.crossword_tournaments%rowtype;
  v_active integer;
  v_count integer;
  v_payout_count integer;
  v_results jsonb;
begin
  select * into v_tournament from public.crossword_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_tournament.status='completed' then
    select pg_catalog.count(*)::integer into v_payout_count
    from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
    return pg_catalog.jsonb_build_object('ok',true,'already_finalized',true,'payouts',v_payout_count);
  end if;
  if v_tournament.status<>'in_progress' then raise exception 'tournament_not_running'; end if;
  select pg_catalog.count(*)::integer into v_active
  from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='active';
  if v_active>0 then raise exception 'active_matches_remaining'; end if;
  select pg_catalog.count(distinct p.user_id)::integer into v_count
  from public.crossword_matches m
  cross join lateral (values (m.player1_user_id),(m.player2_user_id)) as p(user_id)
  where m.tournament_id=p_tournament_id and m.status='completed';
  if v_count<2 then raise exception 'not_enough_played_players'; end if;

  with sides as (
    select m.player1_user_id as user_id,m.player1_score as score_for,m.player2_score as score_against,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end as wins,
      case when m.winner_user_id is null then 1 else 0 end as draws,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end as losses
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
    union all
    select m.player2_user_id,m.player2_score,m.player1_score,
      case when m.winner_user_id=m.player2_user_id then 1 else 0 end,
      case when m.winner_user_id is null then 1 else 0 end,
      case when m.winner_user_id=m.player1_user_id then 1 else 0 end
    from public.crossword_matches m where m.tournament_id=p_tournament_id and m.status='completed'
  ), totals as (
    select e.id as entry_id,e.user_id,
      coalesce(pg_catalog.sum(s.wins),0)::integer as wins,
      coalesce(pg_catalog.sum(s.draws),0)::integer as draws,
      coalesce(pg_catalog.sum(s.losses),0)::integer as losses,
      coalesce(pg_catalog.count(s.user_id),0)::integer as matches_played,
      coalesce(pg_catalog.sum(s.score_for),0)::bigint as score_for,
      coalesce(pg_catalog.sum(s.score_against),0)::bigint as score_against
    from public.crossword_tournament_entries e
    left join sides s on s.user_id=e.user_id
    where e.tournament_id=p_tournament_id and e.status='registered'
    group by e.id,e.user_id
    having pg_catalog.count(s.user_id)>0
  ), ranked as (
    select t.*,(t.wins*3+t.draws)::integer as ranking_points,
      (t.score_for-t.score_against)::bigint as score_difference,
      pg_catalog.row_number() over(order by (t.wins*3+t.draws) desc,t.wins desc,
        (t.score_for-t.score_against) desc,t.score_for desc,t.user_id asc)::integer as placement
    from totals t
  )
  insert into public.crossword_tournament_results(
    tournament_id,entry_id,user_id,placement,ranking_points,wins,draws,losses,matches_played,score_for,score_against,score_difference
  )
  select p_tournament_id,r.entry_id,r.user_id,r.placement,r.ranking_points,r.wins,r.draws,r.losses,r.matches_played,
    r.score_for,r.score_against,r.score_difference
  from ranked r order by r.placement;

  insert into public.crossword_tournament_payouts(tournament_id,entry_id,user_id,placement,amount_silver,idempotency_key)
  select p_tournament_id,r.entry_id,r.user_id,r.placement,(prize->>'silver')::bigint,
    'crossword-tournament:'||p_tournament_id::text||':'||r.placement::text
  from public.crossword_tournament_results r
  cross join lateral pg_catalog.jsonb_array_elements(v_tournament.prize_distribution) prize
  where r.tournament_id=p_tournament_id and (prize->>'place')::integer=r.placement
    and (prize->>'silver')::bigint>0;

  update public.crossword_queue
  set status='cancelled',match_id=null,updated_at=pg_catalog.clock_timestamp()
  where tournament_id=p_tournament_id and status in ('waiting','matched');
  delete from public.crossword_player_locks l
  using public.crossword_matches m
  where l.match_id=m.id and m.tournament_id=p_tournament_id and m.status<>'active';

  update public.crossword_tournaments
  set status='completed',finalized_at=pg_catalog.clock_timestamp(),updated_at=pg_catalog.clock_timestamp()
  where id=p_tournament_id;

  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'placement',r.placement,'user_id',r.user_id,'display_name',e.display_name,
    'ranking_points',r.ranking_points,'wins',r.wins,'draws',r.draws,'losses',r.losses,
    'matches_played',r.matches_played,'score_for',r.score_for,'score_difference',r.score_difference
  ) order by r.placement) into v_results
  from public.crossword_tournament_results r
  join public.crossword_tournament_entries e on e.id=r.entry_id
  where r.tournament_id=p_tournament_id and r.placement<=10;
  select pg_catalog.count(*)::integer into v_payout_count
  from public.crossword_tournament_payouts p where p.tournament_id=p_tournament_id;
  return pg_catalog.jsonb_build_object('ok',true,'already_finalized',false,'payouts',v_payout_count,'top10',coalesce(v_results,'[]'::jsonb));
end;
$function$
;
revoke all on function public.crossword_finalize_tournament(uuid) from public, anon, authenticated;
grant execute on function public.crossword_finalize_tournament(uuid) to service_role;

-- Matchmaking housekeeping removes stale player locks left by completed matches.
CREATE OR REPLACE FUNCTION public.crossword_join_queue(p_user_id uuid, p_tournament_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_opponent uuid; v_board jsonb; v_bag text[]; v_match uuid; v_turn uuid;
  v_queue_status text; v_queue_tournament uuid; v_event_status text; v_match_status text;
begin
  if p_user_id is null then raise exception 'invalid_player'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(p_tournament_id::text,'casual') || ':crossword_queue',0));
  delete from public.crossword_player_locks l using public.crossword_matches m
  where l.match_id=m.id and m.status<>'active';
  if not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'invalid_player_profile'; end if;
  if exists(select 1 from public.crossword_player_locks l join public.crossword_matches m on m.id=l.match_id
            where l.user_id=p_user_id and m.status='active') then raise exception 'already_in_match'; end if;
  if p_tournament_id is not null then
    select t.status into v_event_status from public.crossword_tournaments t where t.id=p_tournament_id for update;
    if v_event_status is distinct from 'in_progress' then raise exception 'tournament_not_running'; end if;
    if not exists(select 1 from public.crossword_tournament_entries e where e.tournament_id=p_tournament_id and e.user_id=p_user_id and e.status='registered') then
      raise exception 'tournament_registration_required';
    end if;
  end if;
  select q.status,q.tournament_id,q.match_id into v_queue_status,v_queue_tournament,v_match
  from public.crossword_queue q where q.user_id=p_user_id for update;
  if v_queue_status='waiting' then
    if v_queue_tournament is distinct from p_tournament_id then raise exception 'already_waiting_in_other_queue'; end if;
    return pg_catalog.jsonb_build_object('status','waiting');
  elsif v_queue_status='matched' and v_match is not null then
    select m.status into v_match_status from public.crossword_matches m where m.id=v_match;
    if v_match_status='active' then return pg_catalog.jsonb_build_object('status','matched','match_id',v_match); end if;
    update public.crossword_queue set status='cancelled',match_id=null,updated_at=pg_catalog.clock_timestamp() where user_id=p_user_id;
  end if;
  select q.user_id into v_opponent from public.crossword_queue q
  where q.status='waiting' and q.tournament_id is not distinct from p_tournament_id and q.user_id<>p_user_id
    and not exists(select 1 from public.crossword_player_locks l where l.user_id=q.user_id)
    and (p_tournament_id is null or not exists(
      select 1 from public.crossword_matches m where m.tournament_id=p_tournament_id
      and ((m.player1_user_id=p_user_id and m.player2_user_id=q.user_id) or (m.player1_user_id=q.user_id and m.player2_user_id=p_user_id))
    ))
  order by q.queued_at for update skip locked limit 1;
  if v_opponent is null then
    insert into public.crossword_queue(user_id,tournament_id,status,match_id,queued_at,updated_at)
    values(p_user_id,p_tournament_id,'waiting',null,pg_catalog.clock_timestamp(),pg_catalog.clock_timestamp())
    on conflict(user_id) do update set tournament_id=excluded.tournament_id,status='waiting',match_id=null,queued_at=excluded.queued_at,updated_at=excluded.updated_at;
    return pg_catalog.jsonb_build_object('status','waiting');
  end if;
  select pg_catalog.jsonb_agg(q.row_data order by q.row_number) into v_board
  from (select r as row_number,pg_catalog.jsonb_agg(null::text order by c) as row_data
    from pg_catalog.generate_series(0,14) r cross join pg_catalog.generate_series(0,14) c group by r) q;
  select pg_catalog.array_agg(counts.letter order by pg_catalog.random()) into v_bag
  from (values ('A',9),('B',2),('C',2),('D',4),('E',12),('F',2),('G',3),('H',2),('I',9),('J',1),('K',1),('L',4),('M',2),
    ('N',6),('O',8),('P',2),('Q',1),('R',6),('S',4),('T',6),('U',4),('V',2),('W',2),('X',1),('Y',2),('Z',1)) as counts(letter,n)
  cross join lateral pg_catalog.generate_series(1,counts.n) as copies(i);
  v_turn:=case when pg_catalog.random()<0.5 then v_opponent else p_user_id end;
  insert into public.crossword_matches(player1_user_id,player2_user_id,tournament_id,status,current_turn_user_id,game_state)
  values(v_opponent,p_user_id,p_tournament_id,'active',v_turn,
    pg_catalog.jsonb_build_object('board',v_board,'player1_rack',to_jsonb(v_bag[1:7]),'player2_rack',to_jsonb(v_bag[8:14]),
      'bag',to_jsonb(v_bag[15:98]),'consecutive_passes',0,'history','[]'::jsonb))
  returning id into v_match;
  update public.crossword_queue set status='matched',match_id=v_match,updated_at=pg_catalog.clock_timestamp() where user_id in (v_opponent,p_user_id);
  insert into public.crossword_player_locks(user_id,match_id) values(v_opponent,v_match),(p_user_id,v_match);
  return pg_catalog.jsonb_build_object('status','matched','match_id',v_match);
end;
$function$
;
revoke all on function public.crossword_join_queue(uuid,uuid) from public, anon, authenticated;
grant execute on function public.crossword_join_queue(uuid,uuid) to service_role;
