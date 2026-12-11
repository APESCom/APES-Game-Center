create table if not exists public.neo_chat_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 6000),
  page_context text not null default '/',
  created_at timestamptz not null default now()
);
create index if not exists neo_chat_history_user_created_idx
  on public.neo_chat_history (user_id, created_at desc, id desc);
alter table public.neo_chat_history enable row level security;
revoke all on table public.neo_chat_history from anon, authenticated;
grant select, insert, delete on table public.neo_chat_history to service_role;
revoke all on sequence public.neo_chat_history_id_seq from anon, authenticated;
grant usage, select on sequence public.neo_chat_history_id_seq to service_role;
