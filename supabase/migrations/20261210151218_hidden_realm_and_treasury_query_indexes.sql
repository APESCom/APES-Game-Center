create index if not exists hidden_realm_requests_user_created_idx on public.hidden_realm_access_requests(user_id,created_at desc);
create index if not exists hidden_realm_requests_conversation_idx on public.hidden_realm_access_requests(conversation_id);
create index if not exists hidden_realm_requests_approved_by_idx on public.hidden_realm_access_requests(approved_by);
create index if not exists hidden_realm_requests_terms_ack_by_idx on public.hidden_realm_access_requests(terms_acknowledged_by);
create index if not exists hidden_realm_admins_granted_by_idx on public.hidden_realm_admins(granted_by);
create index if not exists hidden_realm_passes_issued_by_idx on public.hidden_realm_passes(issued_by);
create index if not exists coin_treasury_ledger_created_source_idx on public.coin_treasury_ledger(created_at desc,source_category);
