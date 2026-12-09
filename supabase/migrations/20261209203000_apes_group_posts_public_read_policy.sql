-- Fix public group post reads without exposing the SECURITY DEFINER manager helper to anon.
-- Anonymous visitors may read only published posts in visible public groups.
-- Authenticated members retain member/author/manager visibility.

drop policy if exists "Readers see published posts in public groups"
  on public.community_group_posts;

create policy "Public visitors read published posts in visible public groups"
  on public.community_group_posts
  for select
  to anon
  using (
    status = 'published'
    and exists (
      select 1
      from public.community_groups g
      where g.id = community_group_posts.group_id
        and g.privacy = 'public'
        and g.visibility = 'visible'
    )
  );

create policy "Authenticated readers see published group posts"
  on public.community_group_posts
  for select
  to authenticated
  using (
    (
      status = 'published'
      and exists (
        select 1
        from public.community_groups g
        where g.id = community_group_posts.group_id
          and g.privacy = 'public'
          and g.visibility = 'visible'
      )
    )
    or (
      status = 'published'
      and apes_internal.is_community_group_member(group_id)
    )
    or author_id = (select auth.uid())
    or apes_internal.is_community_group_manager(group_id)
  );
