-- APES Store UI metadata and administrator settings write permission.
alter table public.apes_store_products
  add column if not exists is_featured boolean not null default false;

grant update on public.apes_store_settings to authenticated;
