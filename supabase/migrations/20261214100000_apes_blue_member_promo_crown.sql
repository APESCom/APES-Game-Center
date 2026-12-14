-- Blue member welcome crown campaign.
-- Bangkok local campaign window: 2026-12-14 00:00 through 2026-12-31 23:59:59.
-- Cosmetic ownership is separate from APES roles and never grants permissions.

create table if not exists public.apes_member_cosmetics (
  user_id uuid not null references auth.users(id) on delete cascade,
  cosmetic_key text not null,
  granted_at timestamptz not null default now(),
  grant_source text not null,
  campaign_starts_at timestamptz not null,
  campaign_ends_at timestamptz not null,
  primary key (user_id, cosmetic_key),
  constraint apes_member_cosmetics_key_check
    check (cosmetic_key = 'blue_member_promo'),
  constraint apes_member_cosmetics_source_check
    check (grant_source = 'signup_campaign'),
  constraint apes_member_cosmetics_campaign_window_check
    check (campaign_ends_at > campaign_starts_at)
);

alter table public.apes_member_cosmetics enable row level security;

revoke all on table public.apes_member_cosmetics from anon, authenticated, public;
grant select on table public.apes_member_cosmetics to authenticated;

drop policy if exists "Authenticated users can view member cosmetic ownership"
  on public.apes_member_cosmetics;
create policy "Authenticated users can view member cosmetic ownership"
  on public.apes_member_cosmetics
  for select
  to authenticated
  using (true);

create or replace function public.grant_blue_member_promo_crown_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Signup timestamp is the source of truth. This is server-side and cannot
  -- be extended by client metadata or by changing the local browser clock.
  if new.created_at >= timestamptz '2026-12-13 17:00:00+00'
     and new.created_at < timestamptz '2026-12-31 17:00:00+00' then
    insert into public.apes_member_cosmetics (
      user_id,
      cosmetic_key,
      grant_source,
      campaign_starts_at,
      campaign_ends_at
    )
    values (
      new.id,
      'blue_member_promo',
      'signup_campaign',
      timestamptz '2026-12-13 17:00:00+00',
      timestamptz '2026-12-31 17:00:00+00'
    )
    on conflict (user_id, cosmetic_key) do nothing;
  end if;

  return new;
end;
$function$;

revoke all on function public.grant_blue_member_promo_crown_on_signup()
  from public, anon, authenticated;

drop trigger if exists grant_blue_member_promo_crown_after_signup on auth.users;
create trigger grant_blue_member_promo_crown_after_signup
  after insert on auth.users
  for each row
  execute function public.grant_blue_member_promo_crown_on_signup();
