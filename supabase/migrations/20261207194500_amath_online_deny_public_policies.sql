
create policy "amath_online_matches_deny_client_access"
on public.amath_online_matches
for all
to anon, authenticated
using (false)
with check (false);

create policy "amath_online_queue_deny_client_access"
on public.amath_online_queue
for all
to anon, authenticated
using (false)
with check (false);

create policy "amath_online_player_locks_deny_client_access"
on public.amath_online_player_locks
for all
to anon, authenticated
using (false)
with check (false);
