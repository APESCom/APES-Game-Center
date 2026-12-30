-- APES Official Free Sticker Pack 002: permit the 16 static duck stickers in chats and comments.
-- Keep Pack 001 compatibility and enforce the same sender/ownership rules for marketplace stickers.
create or replace function public.validate_apes_sticker_message_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid;
  v_match text[];
  v_item_id uuid;
  v_pack_id uuid;
  v_source text;
  v_price bigint;
  v_creator uuid;
  v_status text;
begin
  v_actor := (pg_catalog.to_jsonb(new)->>
    case when tg_table_name = 'apes_messages' then 'sender_id' else 'author_id' end)::uuid;
  if v_actor is distinct from auth.uid() then
    raise exception 'sticker_sender_mismatch';
  end if;

  if new.body ~ '^\[\[APES_STICKER:apes-free-001-(0[1-9]|1[0-3])\]\]$'
     or new.body ~ '^\[\[APES_STICKER:apes-free-002-(0[1-9]|1[0-6])\]\]$'
     or new.body ~ '^\[\[APES_STICKER:apes-free-003-(0[1-9]|1[0-6])\]\]$' then
    return new;
  end if;

  v_match := pg_catalog.regexp_match(
    new.body,
    '^\\[\\[APES_STICKER:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\\]\\]$'
  );
  if v_match is null then
    return new;
  end if;
  v_item_id := v_match[1]::uuid;

  select i.pack_id, p.source, p.price_gold, p.creator_id, p.status
    into v_pack_id, v_source, v_price, v_creator, v_status
  from public.sticker_pack_items i
  join public.sticker_packs p on p.id = i.pack_id
  where i.id = v_item_id;

  if not found or v_status <> 'approved' then
    raise exception 'sticker_not_available';
  end if;

  if v_source = 'apes_official' and coalesce(v_price, 0) = 0 then
    return new;
  end if;
  if v_creator = v_actor then
    return new;
  end if;
  if exists (
    select 1 from public.sticker_purchases s
    where s.buyer_id = v_actor and s.pack_id = v_pack_id and s.status = 'paid'
  ) then
    return new;
  end if;

  raise exception 'sticker_not_owned';
end;
$function$;

revoke all on function public.validate_apes_sticker_message_entitlement() from public, anon;

drop trigger if exists validate_apes_sticker_message_entitlement on public.apes_messages;
create trigger validate_apes_sticker_message_entitlement
before insert or update of body on public.apes_messages
for each row execute function public.validate_apes_sticker_message_entitlement();

drop trigger if exists validate_apes_sticker_feed_comment_entitlement on public.community_feed_post_comments;
create trigger validate_apes_sticker_feed_comment_entitlement
before insert or update of body on public.community_feed_post_comments
for each row execute function public.validate_apes_sticker_message_entitlement();

drop trigger if exists validate_apes_sticker_group_comment_entitlement on public.community_group_post_comments;
create trigger validate_apes_sticker_group_comment_entitlement
before insert or update of body on public.community_group_post_comments
for each row execute function public.validate_apes_sticker_message_entitlement();
