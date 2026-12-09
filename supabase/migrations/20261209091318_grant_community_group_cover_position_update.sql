-- Allow authenticated requests to update only the two cover crop values.
-- Row access is still restricted by the existing "Group owners update their groups" RLS policy.
grant update (cover_image_position_x, cover_image_position_y)
on table public.community_groups to authenticated;
