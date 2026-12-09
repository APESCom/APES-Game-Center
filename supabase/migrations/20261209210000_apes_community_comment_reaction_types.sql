alter table public.community_group_post_comment_reactions
  add column if not exists reaction text not null default 'like';

alter table public.community_group_post_comment_reactions
  drop constraint if exists community_group_post_comment_reactions_reaction_check;

alter table public.community_group_post_comment_reactions
  add constraint community_group_post_comment_reactions_reaction_check
  check (reaction in ('like', 'love', 'care', 'haha', 'angry', 'sad', 'wow'));

grant update (reaction) on public.community_group_post_comment_reactions to authenticated;

drop policy if exists "Members update their own comment reactions"
  on public.community_group_post_comment_reactions;

create policy "Members update their own comment reactions"
on public.community_group_post_comment_reactions
for update
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.community_group_post_comments c
    join public.community_group_posts p on p.id = c.post_id
    where c.id = community_group_post_comment_reactions.comment_id
      and p.status = 'published'
      and apes_internal.is_community_group_member(p.group_id)
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.community_group_post_comments c
    join public.community_group_posts p on p.id = c.post_id
    where c.id = community_group_post_comment_reactions.comment_id
      and p.status = 'published'
      and apes_internal.is_community_group_member(p.group_id)
  )
);
