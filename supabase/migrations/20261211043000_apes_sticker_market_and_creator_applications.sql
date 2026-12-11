-- APES Sticker Market and Creator Applications
create or replace function apes_internal.is_coin_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.coin_admins a
    where a.user_id = auth.uid() and a.admin_role in ('owner','admin')
  );
$$;

revoke all on function apes_internal.is_coin_admin() from public;
grant usage on schema apes_internal to authenticated;
grant execute on function apes_internal.is_coin_admin() to authenticated;

create table public.sticker_creator_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  creator_name text not null check (char_length(btrim(creator_name)) between 2 and 60),
  contact_email text not null check (char_length(btrim(contact_email)) between 5 and 254),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  line_id text check (line_id is null or char_length(line_id) <= 80),
  portfolio_url text check (portfolio_url is null or char_length(portfolio_url) <= 500),
  sample_work_url text check (sample_work_url is null or char_length(sample_work_url) <= 500),
  introduction text not null check (char_length(btrim(introduction)) between 20 and 1200),
  accepted_creator_terms boolean not null default false check (accepted_creator_terms = true),
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index sticker_creator_one_pending_application
  on public.sticker_creator_applications(user_id) where status = 'pending_review';
create index sticker_creator_applications_status_created_idx
  on public.sticker_creator_applications(status, created_at desc);

create table public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users(id) on delete set null,
  source text not null check (source in ('apes_official','creator')),
  title text not null check (char_length(btrim(title)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  description text check (description is null or char_length(description) <= 1200),
  cover_path text,
  price_gold bigint not null default 0 check (price_gold >= 0),
  status text not null default 'draft'
    check (status in ('draft','pending_review','approved','rejected','archived')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sticker_pack_source_owner_price_check check (
    (source = 'apes_official' and creator_id is null and price_gold = 0)
    or (source = 'creator' and creator_id is not null and price_gold >= 1)
  )
);
create index sticker_packs_public_catalog_idx on public.sticker_packs(source, status, created_at desc);
create index sticker_packs_creator_idx on public.sticker_packs(creator_id, status, updated_at desc);

create table public.sticker_pack_items (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.sticker_packs(id) on delete cascade,
  object_path text not null unique,
  sticker_name text check (sticker_name is null or char_length(sticker_name) <= 80),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index sticker_pack_items_order_idx on public.sticker_pack_items(pack_id, sort_order, created_at);

create table public.sticker_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete restrict,
  pack_id uuid not null references public.sticker_packs(id) on delete restrict,
  creator_id uuid references auth.users(id) on delete set null,
  pack_title text not null,
  unit_price_gold bigint not null check (unit_price_gold > 0),
  total_gold bigint not null check (total_gold > 0),
  status text not null default 'paid' check (status in ('paid','refunded','cancelled')),
  idempotency_key text not null check (char_length(idempotency_key) between 12 and 128),
  created_at timestamptz not null default now(),
  unique (buyer_id, idempotency_key)
);
create index sticker_purchases_buyer_created_idx on public.sticker_purchases(buyer_id, created_at desc);
create index sticker_purchases_creator_created_idx on public.sticker_purchases(creator_id, created_at desc);

alter table public.sticker_creator_applications enable row level security;
alter table public.sticker_packs enable row level security;
alter table public.sticker_pack_items enable row level security;
alter table public.sticker_purchases enable row level security;

grant select, insert, update on public.sticker_creator_applications to authenticated;
grant select, insert, update on public.sticker_packs to authenticated;
grant select, insert, update, delete on public.sticker_pack_items to authenticated;
grant select on public.sticker_purchases to authenticated;
grant select on public.sticker_packs to anon;
grant select on public.sticker_pack_items to anon;

create policy "Applicants view own application or admins view all" on public.sticker_creator_applications
for select to authenticated using (user_id = (select auth.uid()) or apes_internal.is_coin_admin());
create policy "Members submit own creator application" on public.sticker_creator_applications
for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending_review' and reviewed_by is null and reviewed_at is null);
create policy "Admins review creator applications" on public.sticker_creator_applications
for update to authenticated using (apes_internal.is_coin_admin()) with check (apes_internal.is_coin_admin());

create policy "Public view approved sticker packs" on public.sticker_packs
for select to anon, authenticated using (status = 'approved');
create policy "Creators view own sticker drafts" on public.sticker_packs
for select to authenticated using (creator_id = (select auth.uid()));
create policy "Admins manage sticker packs" on public.sticker_packs
for all to authenticated using (apes_internal.is_coin_admin()) with check (apes_internal.is_coin_admin());
create policy "Approved creators create own sticker packs" on public.sticker_packs
for insert to authenticated with check (
  source = 'creator' and creator_id = (select auth.uid()) and status = 'draft'
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Creators update own unapproved sticker packs" on public.sticker_packs
for update to authenticated
using (creator_id = (select auth.uid()) and status in ('draft','rejected')
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved'))
with check (creator_id = (select auth.uid()) and source = 'creator' and status in ('draft','rejected','pending_review')
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved'));

create policy "Public view items in approved packs" on public.sticker_pack_items
for select to anon, authenticated using (exists (select 1 from public.sticker_packs p where p.id = pack_id and p.status = 'approved'));
create policy "Creators view items in own packs" on public.sticker_pack_items
for select to authenticated using (exists (select 1 from public.sticker_packs p where p.id = pack_id and p.creator_id = (select auth.uid())));
create policy "Admins manage sticker pack items" on public.sticker_pack_items
for all to authenticated using (apes_internal.is_coin_admin()) with check (apes_internal.is_coin_admin());
create policy "Approved creators add items to own drafts" on public.sticker_pack_items
for insert to authenticated with check (
  exists (select 1 from public.sticker_packs p where p.id = pack_id and p.creator_id = (select auth.uid()) and p.status in ('draft','rejected'))
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Approved creators update items in own drafts" on public.sticker_pack_items
for update to authenticated using (
  exists (select 1 from public.sticker_packs p where p.id = pack_id and p.creator_id = (select auth.uid()) and p.status in ('draft','rejected'))
) with check (
  exists (select 1 from public.sticker_packs p where p.id = pack_id and p.creator_id = (select auth.uid()) and p.status in ('draft','rejected'))
);
create policy "Approved creators delete items in own drafts" on public.sticker_pack_items
for delete to authenticated using (
  exists (select 1 from public.sticker_packs p where p.id = pack_id and p.creator_id = (select auth.uid()) and p.status in ('draft','rejected'))
);
create policy "Buyers view own sticker purchases" on public.sticker_purchases
for select to authenticated using (buyer_id = (select auth.uid()) or creator_id = (select auth.uid()) or apes_internal.is_coin_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('apes-sticker-assets','apes-sticker-assets',true,1048576,array['image/png','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Public view APES sticker assets" on storage.objects
for select to anon, authenticated using (bucket_id = 'apes-sticker-assets');
create policy "Approved creators upload own sticker assets" on storage.objects
for insert to authenticated with check (
  bucket_id = 'apes-sticker-assets' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Approved creators update own sticker assets" on storage.objects
for update to authenticated using (
  bucket_id = 'apes-sticker-assets' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
) with check (
  bucket_id = 'apes-sticker-assets' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Approved creators delete own sticker assets" on storage.objects
for delete to authenticated using (
  bucket_id = 'apes-sticker-assets' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.sticker_creator_applications a where a.user_id = (select auth.uid()) and a.status = 'approved')
);
create policy "Sticker admins manage all sticker assets" on storage.objects
for all to authenticated using (bucket_id = 'apes-sticker-assets' and apes_internal.is_coin_admin())
with check (bucket_id = 'apes-sticker-assets' and apes_internal.is_coin_admin());
