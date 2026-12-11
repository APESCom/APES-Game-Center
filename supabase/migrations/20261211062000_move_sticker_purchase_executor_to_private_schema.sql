alter function public.purchase_creator_sticker_pack(uuid,text)
  set schema apes_internal;

revoke all on function apes_internal.purchase_creator_sticker_pack(uuid,text) from public, anon;
grant usage on schema apes_internal to authenticated;
grant execute on function apes_internal.purchase_creator_sticker_pack(uuid,text) to authenticated;

create or replace function public.purchase_creator_sticker_pack(
  p_pack_id uuid,
  p_idempotency_key text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select apes_internal.purchase_creator_sticker_pack(p_pack_id,p_idempotency_key);
$function$;

revoke all on function public.purchase_creator_sticker_pack(uuid,text) from public, anon;
grant execute on function public.purchase_creator_sticker_pack(uuid,text) to authenticated;
