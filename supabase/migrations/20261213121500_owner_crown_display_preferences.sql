create table public.apes_owner_crown_display_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  zone text not null check (zone in ('apes-one', 'hidden-realm', 'sticker-shop')),
  preset_id text not null check (preset_id in (
    'gold', 'silver', 'marketplace-green', 'realm-green', 'white', 'black', 'red'
  )),
  updated_at timestamptz not null default now(),
  primary key (user_id, zone),
  constraint apes_owner_crown_display_preferences_owner_only
    check (user_id = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid)
);

alter table public.apes_owner_crown_display_preferences enable row level security;

revoke all on table public.apes_owner_crown_display_preferences from anon, authenticated;
grant select on table public.apes_owner_crown_display_preferences to anon, authenticated;
grant insert, update on table public.apes_owner_crown_display_preferences to authenticated;

create policy "Public can read selected APES crown appearance"
on public.apes_owner_crown_display_preferences
for select
to anon, authenticated
using (true);

create policy "Only APES owner can insert crown appearance"
on public.apes_owner_crown_display_preferences
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and user_id = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);

create policy "Only APES owner can update crown appearance"
on public.apes_owner_crown_display_preferences
for update
to authenticated
using (
  (select auth.uid()) = user_id
  and user_id = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
)
with check (
  (select auth.uid()) = user_id
  and user_id = '619d5c69-c170-485b-917e-3fbdab96db39'::uuid
);
