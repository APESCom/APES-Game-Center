-- Store the host's initial APES Battle Arena snapshot so joining clients
-- can load the playing field even when the first Realtime Broadcast is missed.
alter table public.apes_arena_rooms
  add column if not exists initial_state jsonb;

comment on column public.apes_arena_rooms.initial_state is
  'Host-authored initial game snapshot, returned only through the authenticated get_room Edge Function to room members.';
