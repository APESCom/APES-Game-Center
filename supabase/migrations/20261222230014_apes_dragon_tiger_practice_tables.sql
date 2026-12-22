-- APES Dragon Tiger practice mode. All card generation and round settlement stay server-side.
create table public.apes_dragon_tiger_rooms (
 id uuid primary key default gen_random_uuid(), created_by uuid not null references auth.users(id),
 banker_user_id uuid not null references auth.users(id), status text not null default 'waiting' check(status in('waiting','playing','closed')),
 round_no int not null default 0, created_at timestamptz not null default now()
);
create table public.apes_dragon_tiger_players (
 room_id uuid not null references public.apes_dragon_tiger_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id), seat_no smallint not null check(seat_no between 1 and 6),
 display_name text not null, joined_at timestamptz not null default now(),
 primary key(room_id,user_id), unique(room_id,seat_no)
);
create table public.apes_dragon_tiger_rounds (
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.apes_dragon_tiger_rooms(id) on delete cascade,
 round_no int not null, banker_user_id uuid not null references auth.users(id),
 dragon_card jsonb not null, tiger_card jsonb not null, winner text check(winner in('dragon','tiger','tie')),
 status text not null default 'betting' check(status in('betting','complete')), created_at timestamptz not null default now(),
 completed_at timestamptz, unique(room_id,round_no)
);
create table public.apes_dragon_tiger_choices (
 round_id uuid not null references public.apes_dragon_tiger_rounds(id) on delete cascade,
 user_id uuid not null references auth.users(id), side text not null check(side in('dragon','tiger')),
 primary key(round_id,user_id)
);
alter table public.apes_dragon_tiger_rooms enable row level security;
alter table public.apes_dragon_tiger_players enable row level security;
alter table public.apes_dragon_tiger_rounds enable row level security;
alter table public.apes_dragon_tiger_choices enable row level security;
revoke all on public.apes_dragon_tiger_rooms,public.apes_dragon_tiger_players,public.apes_dragon_tiger_rounds,public.apes_dragon_tiger_choices from anon,authenticated;

create function public.apes_dragon_tiger_access() returns boolean language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and exists(select 1 from public.hidden_realm_passes where user_id=auth.uid() and is_active) $$;
create function public.apes_dragon_tiger_list_rooms() returns jsonb language plpgsql security definer set search_path=''
as $$ declare j jsonb; begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'round_no',r.round_no,'banker_user_id',r.banker_user_id,
 'players',(select count(*) from public.apes_dragon_tiger_players p where p.room_id=r.id)) order by r.created_at desc),'[]'::jsonb)
 into j from public.apes_dragon_tiger_rooms r where r.status in('waiting','playing')
 and (select count(*) from public.apes_dragon_tiger_players p where p.room_id=r.id)<6;
 return j; end $$;
create function public.apes_dragon_tiger_create_room() returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); n text; rid uuid; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select coalesce(nullif(display_name,''),nullif(username,''),'สมาชิก APES') into n from public.profiles where id=u;
 insert into public.apes_dragon_tiger_rooms(created_by,banker_user_id) values(u,u) returning id into rid;
 insert into public.apes_dragon_tiger_players(room_id,user_id,seat_no,display_name) values(rid,u,1,coalesce(n,'สมาชิก APES'));
 return jsonb_build_object('ok',true,'room_id',rid); end $$;
create function public.apes_dragon_tiger_join_room(p_room_id uuid) returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); r public.apes_dragon_tiger_rooms%rowtype; s int; n text; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select * into r from public.apes_dragon_tiger_rooms where id=p_room_id for update;
 if not found or r.status='closed' then raise exception 'room_not_available'; end if;
 if exists(select 1 from public.apes_dragon_tiger_players where room_id=p_room_id and user_id=u) then return jsonb_build_object('ok',true,'room_id',p_room_id); end if;
 select min(x) into s from generate_series(1,6) x where not exists(select 1 from public.apes_dragon_tiger_players where room_id=p_room_id and seat_no=x);
 if s is null then raise exception 'room_full'; end if;
 select coalesce(nullif(display_name,''),nullif(username,''),'สมาชิก APES') into n from public.profiles where id=u;
 insert into public.apes_dragon_tiger_players(room_id,user_id,seat_no,display_name) values(p_room_id,u,s,coalesce(n,'สมาชิก APES'));
 return jsonb_build_object('ok',true,'seat_no',s); end $$;
create function public.apes_dragon_tiger_get_room(p_room_id uuid) returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); r public.apes_dragon_tiger_rooms%rowtype; cur public.apes_dragon_tiger_rounds%rowtype; ps jsonb; hist jsonb; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select * into r from public.apes_dragon_tiger_rooms where id=p_room_id;
 if not found or not exists(select 1 from public.apes_dragon_tiger_players where room_id=p_room_id and user_id=u) then raise exception 'room_access_denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'display_name',p.display_name,'seat_no',p.seat_no,
 'is_banker',p.user_id=r.banker_user_id,'choice',c.side) order by p.seat_no),'[]'::jsonb) into ps
 from public.apes_dragon_tiger_players p
 left join public.apes_dragon_tiger_rounds rr on rr.room_id=p.room_id and rr.round_no=r.round_no
 left join public.apes_dragon_tiger_choices c on c.round_id=rr.id and c.user_id=p.user_id where p.room_id=p_room_id;
 select * into cur from public.apes_dragon_tiger_rounds where room_id=p_room_id order by round_no desc limit 1;
 select coalesce(jsonb_agg(jsonb_build_object('round_no',q.round_no,'dragon_card',q.dragon_card,'tiger_card',q.tiger_card,'winner',q.winner) order by q.round_no desc),'[]'::jsonb)
 into hist from (select * from public.apes_dragon_tiger_rounds where room_id=p_room_id and status='complete' order by round_no desc limit 20) q;
 return jsonb_build_object('id',r.id,'status',r.status,'round_no',r.round_no,'banker_user_id',r.banker_user_id,'players',ps,
 'current_round',case when cur.id is null then null else jsonb_build_object('round_no',cur.round_no,'status',cur.status,
 'dragon_card',case when cur.status='complete' then cur.dragon_card else null end,
 'tiger_card',case when cur.status='complete' then cur.tiger_card else null end,'winner',cur.winner) end,'history',hist,'viewer_user_id',u);
 end $$;
create function public.apes_dragon_tiger_start_round(p_room_id uuid) returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); r public.apes_dragon_tiger_rooms%rowtype; n int; rd int; rt int; sd int; st int; cd jsonb; ct jsonb; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select * into r from public.apes_dragon_tiger_rooms where id=p_room_id for update;
 if not found or r.banker_user_id<>u then raise exception 'banker_only'; end if;
 select count(*) into n from public.apes_dragon_tiger_players where room_id=p_room_id;
 if n<2 then raise exception 'need_two_players'; end if;
 if exists(select 1 from public.apes_dragon_tiger_rounds where room_id=p_room_id and status='betting') then raise exception 'round_already_running'; end if;
 rd:=2+floor(random()*13)::int; rt:=2+floor(random()*13)::int; sd:=floor(random()*4)::int; st:=floor(random()*4)::int;
 cd:=jsonb_build_object('rank',case rd when 11 then 'J' when 12 then 'Q' when 13 then 'K' when 14 then 'A' else rd::text end,'value',rd,'suit',case sd when 0 then '♠' when 1 then '♥' when 2 then '♦' else '♣' end);
 ct:=jsonb_build_object('rank',case rt when 11 then 'J' when 12 then 'Q' when 13 then 'K' when 14 then 'A' else rt::text end,'value',rt,'suit',case st when 0 then '♠' when 1 then '♥' when 2 then '♦' else '♣' end);
 insert into public.apes_dragon_tiger_rounds(room_id,round_no,banker_user_id,dragon_card,tiger_card) values(p_room_id,r.round_no+1,u,cd,ct);
 update public.apes_dragon_tiger_rooms set status='playing',round_no=r.round_no+1 where id=p_room_id;
 return jsonb_build_object('ok',true,'round_no',r.round_no+1,'status','betting'); end $$;
create function public.apes_dragon_tiger_choose(p_room_id uuid,p_side text) returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); c public.apes_dragon_tiger_rounds%rowtype; n int; expected int; win text; nxt uuid; seat int; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 if p_side not in('dragon','tiger') then raise exception 'invalid_choice'; end if;
 select * into c from public.apes_dragon_tiger_rounds where room_id=p_room_id and status='betting' for update;
 if not found then raise exception 'no_active_round'; end if;
 if c.banker_user_id=u or not exists(select 1 from public.apes_dragon_tiger_players where room_id=p_room_id and user_id=u) then raise exception 'player_not_allowed_to_choose'; end if;
 insert into public.apes_dragon_tiger_choices(round_id,user_id,side) values(c.id,u,p_side);
 select count(*) into n from public.apes_dragon_tiger_choices where round_id=c.id;
 select count(*) into expected from public.apes_dragon_tiger_players where room_id=p_room_id and user_id<>c.banker_user_id;
 if n=expected then
  win:=case when (c.dragon_card->>'value')::int>(c.tiger_card->>'value')::int then 'dragon' when (c.dragon_card->>'value')::int<(c.tiger_card->>'value')::int then 'tiger' else 'tie' end;
  update public.apes_dragon_tiger_rounds set status='complete',winner=win,completed_at=clock_timestamp() where id=c.id;
  select seat_no into seat from public.apes_dragon_tiger_players where room_id=p_room_id and user_id=c.banker_user_id;
  select user_id into nxt from public.apes_dragon_tiger_players where room_id=p_room_id and seat_no>seat order by seat_no limit 1;
  if nxt is null then select user_id into nxt from public.apes_dragon_tiger_players where room_id=p_room_id order by seat_no limit 1; end if;
  update public.apes_dragon_tiger_rooms set banker_user_id=nxt where id=p_room_id;
  return jsonb_build_object('ok',true,'round_complete',true,'winner',win,'next_banker_user_id',nxt);
 end if;
 return jsonb_build_object('ok',true,'round_complete',false,'choices_count',n,'choices_required',expected);
 exception when unique_violation then raise exception 'choice_already_submitted'; end $$;
create function public.apes_dragon_tiger_leave_room(p_room_id uuid) returns jsonb language plpgsql security definer set search_path=''
as $$ declare u uuid:=auth.uid(); r public.apes_dragon_tiger_rooms%rowtype; nxt uuid; begin
 if u is null then raise exception 'authentication_required'; end if;
 if not public.apes_dragon_tiger_access() then raise exception 'hidden_realm_pass_required'; end if;
 select * into r from public.apes_dragon_tiger_rooms where id=p_room_id for update;
 delete from public.apes_dragon_tiger_players where room_id=p_room_id and user_id=u;
 if r.banker_user_id=u then
  select user_id into nxt from public.apes_dragon_tiger_players where room_id=p_room_id order by seat_no limit 1;
  if nxt is null then update public.apes_dragon_tiger_rooms set status='closed' where id=p_room_id;
  else update public.apes_dragon_tiger_rooms set banker_user_id=nxt where id=p_room_id; end if;
 end if;
 return jsonb_build_object('ok',true); end $$;
revoke all on function public.apes_dragon_tiger_access(),public.apes_dragon_tiger_list_rooms(),public.apes_dragon_tiger_create_room(),
 public.apes_dragon_tiger_join_room(uuid),public.apes_dragon_tiger_get_room(uuid),public.apes_dragon_tiger_start_round(uuid),
 public.apes_dragon_tiger_choose(uuid,text),public.apes_dragon_tiger_leave_room(uuid) from public,anon;
grant execute on function public.apes_dragon_tiger_list_rooms(),public.apes_dragon_tiger_create_room(),
 public.apes_dragon_tiger_join_room(uuid),public.apes_dragon_tiger_get_room(uuid),public.apes_dragon_tiger_start_round(uuid),
 public.apes_dragon_tiger_choose(uuid,text),public.apes_dragon_tiger_leave_room(uuid) to authenticated;
