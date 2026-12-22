-- Cover foreign keys used by member lookup and room lifecycle queries.
create index if not exists apes_dragon_tiger_rooms_created_by_idx on public.apes_dragon_tiger_rooms(created_by);
create index if not exists apes_dragon_tiger_rooms_banker_user_id_idx on public.apes_dragon_tiger_rooms(banker_user_id);
create index if not exists apes_dragon_tiger_players_user_id_idx on public.apes_dragon_tiger_players(user_id);
create index if not exists apes_dragon_tiger_rounds_banker_user_id_idx on public.apes_dragon_tiger_rounds(banker_user_id);
create index if not exists apes_dragon_tiger_choices_user_id_idx on public.apes_dragon_tiger_choices(user_id);
