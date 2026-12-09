alter table public.community_group_post_comments
  add column if not exists parent_id uuid;

create unique index if not exists community_group_post_comments_id_post_uidx
  on public.community_group_post_comments (id, post_id);

create index if not exists community_group_post_comments_thread_idx
  on public.community_group_post_comments (post_id, parent_id, created_at);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'community_group_post_comments_parent_same_post_fkey'
      and conrelid = 'public.community_group_post_comments'::regclass
  ) then
    alter table public.community_group_post_comments
      add constraint community_group_post_comments_parent_same_post_fkey
      foreign key (parent_id, post_id)
      references public.community_group_post_comments (id, post_id)
      on delete cascade;
  end if;
end $$;

create or replace function public.validate_community_group_comment_parent()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.parent_id is not null then
    if new.parent_id = new.id then
      raise exception 'comment_cannot_reply_to_itself';
    end if;
    if exists (
      select 1 from public.community_group_post_comments parent
      where parent.id = new.parent_id
        and parent.parent_id is not null
    ) then
      raise exception 'replies_can_only_be_one_level_deep';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists validate_community_group_comment_parent
  on public.community_group_post_comments;

create trigger validate_community_group_comment_parent
before insert or update of parent_id, post_id
on public.community_group_post_comments
for each row execute function public.validate_community_group_comment_parent();
