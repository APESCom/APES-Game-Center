create or replace function public.purchase_creator_sticker_pack(
  p_pack_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_idempotency_key is null
     or pg_catalog.length(p_idempotency_key) < 12
     or pg_catalog.length(p_idempotency_key) > 128 then
    raise exception 'invalid_sticker_purchase_request';
  end if;
  return apes_internal.purchase_creator_sticker_pack(
    p_pack_id,
    pg_catalog.md5(auth.uid()::text || ':' || p_idempotency_key)
  );
end;
$function$;

revoke all on function public.purchase_creator_sticker_pack(uuid,text) from public, anon;
grant execute on function public.purchase_creator_sticker_pack(uuid,text) to authenticated;
