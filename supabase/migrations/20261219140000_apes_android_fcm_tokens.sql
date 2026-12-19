-- APES native Android FCM device registrations.
-- Tokens are private, server-managed records. No client role can read or write them.
create table if not exists public.apes_fcm_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null default 'android' check (platform = 'android'),
  device_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_fcm_tokens_token_length check (length(token) between 100 and 4096)
);

create index if not exists apes_fcm_tokens_user_id_idx
  on public.apes_fcm_tokens(user_id);

alter table public.apes_fcm_tokens enable row level security;
revoke all on table public.apes_fcm_tokens from anon, authenticated;
grant all on table public.apes_fcm_tokens to service_role;

comment on table public.apes_fcm_tokens is
  'Private Firebase Cloud Messaging registration tokens for APES Android installs. Server-only access.';
