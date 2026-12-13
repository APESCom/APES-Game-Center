create table if not exists public.apes_village_residents (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 2 and 160),
  phone_number text null check (phone_number is null or length(btrim(phone_number)) <= 32),
  house_number text not null check (length(btrim(house_number)) between 1 and 40),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_village_residents_group_id_only_village
    check (group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid)
);
create index if not exists apes_village_residents_group_house_idx
  on public.apes_village_residents(group_id, house_number, full_name);
create index if not exists apes_village_residents_name_search_idx
  on public.apes_village_residents using gin (to_tsvector('simple', full_name));
alter table public.apes_village_residents enable row level security;
revoke all on public.apes_village_residents from anon, authenticated;
grant select, insert, update, delete on public.apes_village_residents to authenticated;
drop policy if exists "Village roster visible to appointed managers" on public.apes_village_residents;
create policy "Village roster visible to appointed managers"
on public.apes_village_residents for select to authenticated
using (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and apes_internal.special_group_tier(group_id, auth.uid()) in ('gold','silver','red')
);
drop policy if exists "Village roster insert by appointed managers" on public.apes_village_residents;
create policy "Village roster insert by appointed managers"
on public.apes_village_residents for insert to authenticated
with check (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and created_by = auth.uid()
  and apes_internal.special_group_tier(group_id, auth.uid()) in ('gold','silver','red')
);
drop policy if exists "Village roster update by appointed managers" on public.apes_village_residents;
create policy "Village roster update by appointed managers"
on public.apes_village_residents for update to authenticated
using (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and apes_internal.special_group_tier(group_id, auth.uid()) in ('gold','silver','red')
)
with check (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and apes_internal.special_group_tier(group_id, auth.uid()) in ('gold','silver','red')
);
drop policy if exists "Village roster delete by appointed managers" on public.apes_village_residents;
create policy "Village roster delete by appointed managers"
on public.apes_village_residents for delete to authenticated
using (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and apes_internal.special_group_tier(group_id, auth.uid()) in ('gold','silver','red')
);
create or replace function apes_internal.touch_village_resident_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;
revoke all on function apes_internal.touch_village_resident_updated_at() from public, anon, authenticated;
drop trigger if exists apes_village_residents_touch_updated_at on public.apes_village_residents;
create trigger apes_village_residents_touch_updated_at
before update on public.apes_village_residents
for each row execute function apes_internal.touch_village_resident_updated_at();
