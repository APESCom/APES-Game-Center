-- Cover foreign-key lookups on the World Chat table.
-- These indexes support deletes/updates of referenced rows and future recipient lookups.

create index if not exists world_chat_messages_coin_transfer_id_idx
  on public.world_chat_messages(coin_transfer_id);

create index if not exists world_chat_messages_recipient_created_idx
  on public.world_chat_messages(recipient_user_id, created_at desc);
