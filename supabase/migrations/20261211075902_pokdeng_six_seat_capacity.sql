-- Expand all live Pok Deng rooms from four seats to a maximum of six.
ALTER TABLE public.pokdeng_real_rooms
  DROP CONSTRAINT pokdeng_real_rooms_max_players_check;
ALTER TABLE public.pokdeng_real_rooms
  ADD CONSTRAINT pokdeng_real_rooms_max_players_check CHECK (max_players BETWEEN 2 AND 6);
UPDATE public.pokdeng_real_rooms
SET max_players = 6
WHERE max_players <> 6;

ALTER TABLE public.pokdeng_real_matches
  DROP CONSTRAINT pokdeng_real_matches_player_count_check;
ALTER TABLE public.pokdeng_real_matches
  ADD CONSTRAINT pokdeng_real_matches_player_count_check CHECK (player_count BETWEEN 0 AND 6);

ALTER TABLE public.pokdeng_real_players
  DROP CONSTRAINT pokdeng_real_players_seat_no_check;
ALTER TABLE public.pokdeng_real_players
  ADD CONSTRAINT pokdeng_real_players_seat_no_check CHECK (seat_no BETWEEN 1 AND 6);
