revoke all on function apes_internal.is_hidden_realm_admin() from public,anon;
grant execute on function apes_internal.is_hidden_realm_admin() to authenticated;
revoke all on function public.accept_hidden_realm_chat_request(uuid) from public,anon;
grant execute on function public.accept_hidden_realm_chat_request(uuid) to authenticated;
revoke all on function apes_internal.set_treasury_source_category() from public,anon,authenticated;
revoke all on function apes_internal.credit_store_purchase_to_treasury() from public,anon,authenticated;
