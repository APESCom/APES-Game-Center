-- Store the focal crop position for each APES Community group cover image.
alter table public.community_groups
  add column if not exists cover_image_position_x integer not null default 50,
  add column if not exists cover_image_position_y integer not null default 50;

alter table public.community_groups
  drop constraint if exists community_groups_cover_image_position_x_check,
  drop constraint if exists community_groups_cover_image_position_y_check;

alter table public.community_groups
  add constraint community_groups_cover_image_position_x_check
    check (cover_image_position_x between 0 and 100),
  add constraint community_groups_cover_image_position_y_check
    check (cover_image_position_y between 0 and 100);
