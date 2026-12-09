-- Keep scheduled posts hidden until their attachments have finished uploading.
alter table public.community_feed_posts
  add column if not exists publish_ready boolean not null default true;
alter table public.community_group_posts
  add column if not exists publish_ready boolean not null default true;
alter table public.community_page_posts
  add column if not exists publish_ready boolean not null default true;

create or replace function apes_internal.publish_due_social_posts()
returns integer language plpgsql security definer set search_path to ''
as $$
declare v_total integer := 0; v_rows integer := 0;
begin
  update public.community_feed_posts set status='published'
  where status='scheduled' and publish_ready and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;

  update public.community_page_posts set status='published'
  where status='scheduled' and publish_ready and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;

  update public.community_group_posts set status='published'
  where status='scheduled' and publish_ready and scheduled_at <= now();
  get diagnostics v_rows = row_count; v_total := v_total + v_rows;
  return v_total;
end;
$$;

create or replace function public.mark_community_group_post_ready(p_post_id uuid)
returns void language plpgsql security definer set search_path to ''
as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  update public.community_group_posts
     set publish_ready = true
   where id = p_post_id
     and author_id = auth.uid()
     and status in ('scheduled','pending');
  if not found then raise exception 'group_post_not_found_or_not_owned'; end if;
end;
$$;

revoke all on function public.mark_community_group_post_ready(uuid) from public, anon;
grant execute on function public.mark_community_group_post_ready(uuid) to authenticated;
