-- Enable the same Creator sticker entitlement validation for stand-alone posts.
-- A post containing only [[APES_STICKER:<item-id>]] must be authored by
-- the pack creator, an owner of the purchased pack, or use an approved free APES pack.
drop trigger if exists validate_apes_sticker_feed_post_entitlement on public.community_feed_posts;
create trigger validate_apes_sticker_feed_post_entitlement
before insert or update of body on public.community_feed_posts
for each row execute function public.validate_apes_sticker_message_entitlement();

drop trigger if exists validate_apes_sticker_group_post_entitlement on public.community_group_posts;
create trigger validate_apes_sticker_group_post_entitlement
before insert or update of body on public.community_group_posts
for each row execute function public.validate_apes_sticker_message_entitlement();
