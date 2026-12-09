-- Split anonymous and authenticated reads for APES group post attachments.
-- This prevents anonymous Storage signing requests from evaluating the manager helper.

drop policy if exists "Readers view images from accessible group posts"
  on public.community_group_post_media;

create policy "Public visitors view images from public group posts"
on public.community_group_post_media
for select
to anon
using (
  exists (
    select 1
    from public.community_group_posts p
    join public.community_groups g on g.id = p.group_id
    where p.id = community_group_post_media.post_id
      and p.status = 'published'
      and g.privacy = 'public'
      and g.visibility = 'visible'
  )
);

create policy "Authenticated readers view accessible group post images"
on public.community_group_post_media
for select
to authenticated
using (
  exists (
    select 1
    from public.community_group_posts p
    join public.community_groups g on g.id = p.group_id
    where p.id = community_group_post_media.post_id
      and (
        (p.status = 'published' and g.privacy = 'public' and g.visibility = 'visible')
        or apes_internal.is_community_group_member(p.group_id)
        or p.author_id = (select auth.uid())
        or apes_internal.is_community_group_manager(p.group_id)
      )
  )
);
