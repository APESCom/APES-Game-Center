create policy "Public can view accepted friendships"
  on public.profile_friendships
  for select
  to anon, authenticated
  using (status = 'accepted');
