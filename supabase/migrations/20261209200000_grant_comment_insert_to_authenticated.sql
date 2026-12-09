-- Allow signed-in members to submit comments.
-- Row-level security remains enabled and the existing membership policy
-- still restricts inserts to the author's own comments on published posts
-- in groups where they are members.
GRANT INSERT ON TABLE public.community_group_post_comments TO authenticated;
