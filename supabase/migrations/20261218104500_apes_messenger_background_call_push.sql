-- APES Messenger background incoming-call push.
-- Source-only migration: review and apply through the approved Supabase release process.
create table if not exists public.apes_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  expiration_time timestamptz,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_push_subscriptions_endpoint_https check (endpoint ~ '^https://'),
  constraint apes_push_subscriptions_p256dh_nonempty check (length(p256dh) between 16 and 512),
  constraint apes_push_subscriptions_auth_nonempty check (length(auth_key) between 8 and 256)
);

create index if not exists apes_push_subscriptions_user_id_idx
  on public.apes_push_subscriptions(user_id);

alter table public.apes_push_subscriptions enable row level security;
revoke all on table public.apes_push_subscriptions from anon, authenticated;
grant all on table public.apes_push_subscriptions to service_role;

create table if not exists public.apes_call_sessions (
  call_id uuid primary key,
  conversation_id uuid not null references public.apes_conversations(id) on delete cascade,
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  call_kind text not null check (call_kind in ('audio', 'video')),
  status text not null default 'ringing'
    check (status in ('ringing', 'accepted', 'rejected', 'ended', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  finished_at timestamptz,
  constraint apes_call_sessions_distinct_participants check (caller_id <> callee_id),
  constraint apes_call_sessions_expiry_after_create check (expires_at > created_at)
);

create index if not exists apes_call_sessions_callee_active_idx
  on public.apes_call_sessions(callee_id, conversation_id, expires_at desc)
  where status = 'ringing';

create index if not exists apes_call_sessions_conversation_status_idx
  on public.apes_call_sessions(conversation_id, status, created_at desc);

-- Only one unexpired ringing call may exist per direct conversation.
create unique index if not exists apes_call_sessions_one_active_per_conversation
  on public.apes_call_sessions(conversation_id)
  where status in ('ringing', 'accepted');

alter table public.apes_call_sessions enable row level security;
revoke all on table public.apes_call_sessions from anon, authenticated;
grant all on table public.apes_call_sessions to service_role;

-- A callee may see only their own still-ringing call sessions. This narrow
-- read-only policy allows authenticated Realtime listeners to work even when
-- Messenger is open on a different conversation; all writes remain server-only.
grant select on table public.apes_call_sessions to authenticated;
create policy "Recipients can read their active incoming call sessions"
  on public.apes_call_sessions
  for select
  to authenticated
  using (
    callee_id = (select auth.uid())
    and status = 'ringing'
    and expires_at > now()
  );

-- Enable row-level INSERT notifications for the authenticated recipient listener.
do $
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'apes_call_sessions'
  ) then
    alter publication supabase_realtime add table public.apes_call_sessions;
  end if;
end
$;

comment on table public.apes_push_subscriptions is
  'Private Web Push endpoints and encryption keys. Only the server-side APES call-push function may access rows.';
comment on table public.apes_call_sessions is
  'Server-authoritative short-lived APES Messenger call invitations for missed-call recovery and race-safe lifecycle checks.';
