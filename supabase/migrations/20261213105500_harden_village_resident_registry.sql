alter table public.apes_village_residents
  drop constraint if exists apes_village_residents_group_id_fkey;
alter table public.apes_village_residents
  add constraint apes_village_residents_group_id_fkey
  foreign key (group_id) references public.community_groups(id) on delete restrict;

create index if not exists apes_village_residents_created_by_idx
  on public.apes_village_residents(created_by);
drop index if exists public.apes_village_residents_name_search_idx;

drop policy if exists "Village roster visible to appointed managers" on public.apes_village_residents;
create policy "Village roster visible to appointed managers"
on public.apes_village_residents for select to authenticated
using (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and (select apes_internal.special_group_tier(
    '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid,
    (select auth.uid())
  )) in ('gold','silver','red')
);

drop policy if exists "Village roster insert by appointed managers" on public.apes_village_residents;
create policy "Village roster insert by appointed managers"
on public.apes_village_residents for insert to authenticated
with check (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and created_by = (select auth.uid())
  and (select apes_internal.special_group_tier(
    '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid,
    (select auth.uid())
  )) in ('gold','silver','red')
);

drop policy if exists "Village roster update by appointed managers" on public.apes_village_residents;
create policy "Village roster update by appointed managers"
on public.apes_village_residents for update to authenticated
using (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and (select apes_internal.special_group_tier(
    '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid,
    (select auth.uid())
  )) in ('gold','silver','red')
)
with check (
  group_id = '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid
  and (select apes_internal.special_group_tier(
    '7e3a9065-123d-446f-a35d-df27d6c7e237'::uuid,
    (select auth.uid())
  )) in ('gold','silver','red')
);

create or replace function apes_internal.touch_village_resident_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  new.id := old.id;
  new.group_id := old.group_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$fn$;

revoke all on function apes_internal.touch_village_resident_updated_at() from public, anon, authenticated;
revoke delete on public.apes_village_residents from authenticated;
