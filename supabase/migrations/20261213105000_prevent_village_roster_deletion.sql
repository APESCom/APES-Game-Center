revoke delete on public.apes_village_residents from authenticated;
drop policy if exists "Village roster delete by appointed managers" on public.apes_village_residents;