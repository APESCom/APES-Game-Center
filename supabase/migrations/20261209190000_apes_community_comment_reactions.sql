create table if not exists public.community_group_post_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.community_group_post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint community_group_post_comment_reactions_comment_user_key unique (comment_id, user_id)
);

create index if not exists community_group_post_comment_reactions_comment_idx
  on public.community_group_post_comment_reactions (comment_id, created_at desc);

alter table public.community_group_post_comment_reactions enable row level security;

grant select on public.community_group_post_comment_reactions to anon, authenticated;
grant insert, delete on public.community_group_post_comment_reactions to authenticated;

drop policy if exists "Readers see reactions on readable comments" on public.community_group_post_comment_reactions;
create policy "Readers see reactions on readable comments"
on public.community_group_post_comment_reactions
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.community_group_post_comments c
    join public.community_group_posts p on p.id = c.post_id
    where c.id = community_group_post_comment_reactions.comment_id
      and p.status = 'published'
  )
);

drop policy if exists "Members like comments on published group posts" on public.community_group_post_comment_reactions;
create policy "Members like comments on published group posts"
on public.community_group_post_comment_reactions
for insert
to authenticated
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

drop policy if exists "Members remove their own comment likes" on public.community_group_post_comment_reactions;
create policy "Members remove their own comment likes"
on public.community_group_post_comment_reactions
for delete
to authenticated
using (user_id = (select auth.uid()));
