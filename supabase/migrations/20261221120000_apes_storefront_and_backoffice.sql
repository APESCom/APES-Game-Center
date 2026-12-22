-- APES ONE storefront and back-office commerce foundation.
-- Checkout, stock reservation, proof review and order transitions are server-enforced.
create table if not exists public.apes_store_settings (
  singleton boolean primary key default true check (singleton),
  store_name text not null default 'APES STORE' check (char_length(btrim(store_name)) between 2 and 80),
  is_open boolean not null default false,
  payment_instructions text not null default 'ร้านค้ายังไม่ได้ตั้งค่าช่องทางชำระเงิน กรุณาติดต่อผู้ดูแลระบบ',
  shipping_fee_thb numeric(12,2) not null default 0 check (shipping_fee_thb >= 0),
  free_shipping_minimum_thb numeric(12,2) check (free_shipping_minimum_thb is null or free_shipping_minimum_thb >= 0),
  contact_url text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.apes_store_settings(singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.apes_store_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  description text not null default '' check (char_length(description) <= 300),
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.apes_store_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.apes_store_categories(id) on delete set null,
  sku text not null unique check (char_length(btrim(sku)) between 2 and 48),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  short_description text not null default '' check (char_length(short_description) <= 240),
  description text not null default '' check (char_length(description) <= 5000),
  product_type text not null default 'physical' check (product_type in ('physical','digital')),
  price_thb numeric(12,2) not null check (price_thb > 0),
  compare_at_thb numeric(12,2) check (compare_at_thb is null or compare_at_thb >= price_thb),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  track_inventory boolean not null default true,
  cover_path text,
  digital_file_path text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apes_store_digital_download_path_check check (
    product_type <> 'digital' or digital_file_path is null
    or digital_file_path ~ '^products/[0-9a-f-]{36}/[^/]+$'
  )
);
create index if not exists apes_store_products_catalog_idx
  on public.apes_store_products(status, sort_order, created_at desc);
create index if not exists apes_store_products_category_idx
  on public.apes_store_products(category_id, status, sort_order);
create index if not exists apes_store_products_type_idx
  on public.apes_store_products(product_type, status);

create table if not exists public.apes_store_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null,
  shipping_address jsonb not null default '{}'::jsonb,
  subtotal_thb numeric(12,2) not null check (subtotal_thb >= 0),
  shipping_fee_thb numeric(12,2) not null default 0 check (shipping_fee_thb >= 0),
  total_thb numeric(12,2) not null check (total_thb >= 0),
  status text not null default 'pending_payment'
    check (status in ('pending_payment','pending_review','processing','shipped','completed','cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','pending_review','paid','rejected')),
  payment_method text not null default 'bank_transfer' check (payment_method = 'bank_transfer'),
  customer_note text not null default '' check (char_length(customer_note) <= 1000),
  admin_note text not null default '' check (char_length(admin_note) <= 1000),
  shipping_provider text,
  tracking_number text,
  paid_at timestamptz,
  shipped_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  idempotency_key text not null check (char_length(idempotency_key) between 12 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (buyer_id, idempotency_key),
  constraint apes_store_order_total_check check (total_thb = subtotal_thb + shipping_fee_thb)
);
create index if not exists apes_store_orders_buyer_created_idx
  on public.apes_store_orders(buyer_id, created_at desc);
create index if not exists apes_store_orders_status_created_idx
  on public.apes_store_orders(status, created_at desc);
create index if not exists apes_store_orders_payment_created_idx
  on public.apes_store_orders(payment_status, created_at desc);

create table if not exists public.apes_store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.apes_store_orders(id) on delete restrict,
  product_id uuid references public.apes_store_products(id) on delete set null,
  sku_snapshot text not null,
  name_snapshot text not null,
  product_type_snapshot text not null check (product_type_snapshot in ('physical','digital')),
  cover_path_snapshot text,
  digital_file_path_snapshot text,
  track_inventory_snapshot boolean not null,
  unit_price_thb numeric(12,2) not null check (unit_price_thb > 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total_thb numeric(12,2) not null check (line_total_thb = unit_price_thb * quantity),
  created_at timestamptz not null default now()
);
create index if not exists apes_store_order_items_order_idx
  on public.apes_store_order_items(order_id);
create index if not exists apes_store_order_items_product_idx
  on public.apes_store_order_items(product_id);

create table if not exists public.apes_store_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.apes_store_orders(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  storage_path text not null unique,
  transfer_reference text not null default '' check (char_length(transfer_reference) <= 100),
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected')),
  review_note text not null default '' check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists apes_store_payment_proofs_order_idx
  on public.apes_store_payment_proofs(order_id, created_at desc);
create index if not exists apes_store_payment_proofs_review_idx
  on public.apes_store_payment_proofs(status, created_at);

create table if not exists public.apes_store_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.apes_store_products(id) on delete restrict,
  order_id uuid references public.apes_store_orders(id) on delete set null,
  quantity_delta integer not null check (quantity_delta <> 0),
  movement_type text not null check (movement_type in ('order_reserved','order_released','admin_adjustment')),
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists apes_store_inventory_product_idx
  on public.apes_store_inventory_movements(product_id, created_at desc);

create table if not exists public.apes_store_order_audit (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.apes_store_orders(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists apes_store_order_audit_order_idx
  on public.apes_store_order_audit(order_id, created_at desc);

create or replace function public.is_apes_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.is_sticker_admin();
$function$;
revoke all on function public.is_apes_store_admin() from public, anon;
grant execute on function public.is_apes_store_admin() to authenticated;

alter table public.apes_store_settings enable row level security;
alter table public.apes_store_categories enable row level security;
alter table public.apes_store_products enable row level security;
alter table public.apes_store_orders enable row level security;
alter table public.apes_store_order_items enable row level security;
alter table public.apes_store_payment_proofs enable row level security;
alter table public.apes_store_inventory_movements enable row level security;
alter table public.apes_store_order_audit enable row level security;

grant select on public.apes_store_settings, public.apes_store_categories, public.apes_store_products
  to anon, authenticated;
grant insert, update, delete on public.apes_store_categories, public.apes_store_products to authenticated;
grant select on public.apes_store_orders, public.apes_store_order_items,
  public.apes_store_payment_proofs, public.apes_store_inventory_movements,
  public.apes_store_order_audit to authenticated;

drop policy if exists "Public read APES store settings" on public.apes_store_settings;
create policy "Public read APES store settings" on public.apes_store_settings
for select to anon, authenticated using (singleton);
drop policy if exists "APES store admins manage settings" on public.apes_store_settings;
create policy "APES store admins manage settings" on public.apes_store_settings
for all to authenticated using (public.is_apes_store_admin())
with check (public.is_apes_store_admin());

drop policy if exists "Public read active APES store categories" on public.apes_store_categories;
create policy "Public read active APES store categories" on public.apes_store_categories
for select to anon, authenticated using (is_active or public.is_apes_store_admin());
drop policy if exists "APES store admins manage categories" on public.apes_store_categories;
create policy "APES store admins manage categories" on public.apes_store_categories
for all to authenticated using (public.is_apes_store_admin())
with check (public.is_apes_store_admin());

drop policy if exists "Public read active APES store products" on public.apes_store_products;
create policy "Public read active APES store products" on public.apes_store_products
for select to anon, authenticated using (status = 'active' or public.is_apes_store_admin());
drop policy if exists "APES store admins manage products" on public.apes_store_products;
create policy "APES store admins manage products" on public.apes_store_products
for all to authenticated using (public.is_apes_store_admin())
with check (public.is_apes_store_admin());

drop policy if exists "Buyers and store admins view APES store orders" on public.apes_store_orders;
create policy "Buyers and store admins view APES store orders" on public.apes_store_orders
for select to authenticated using (buyer_id = (select auth.uid()) or public.is_apes_store_admin());
drop policy if exists "Buyers and store admins view APES store order items" on public.apes_store_order_items;
create policy "Buyers and store admins view APES store order items" on public.apes_store_order_items
for select to authenticated using (
  exists (select 1 from public.apes_store_orders o
    where o.id = order_id and (o.buyer_id = (select auth.uid()) or public.is_apes_store_admin()))
);
drop policy if exists "Buyers and store admins view APES store payment proofs" on public.apes_store_payment_proofs;
create policy "Buyers and store admins view APES store payment proofs" on public.apes_store_payment_proofs
for select to authenticated using (buyer_id = (select auth.uid()) or public.is_apes_store_admin());
drop policy if exists "Store admins view APES inventory movements" on public.apes_store_inventory_movements;
create policy "Store admins view APES inventory movements" on public.apes_store_inventory_movements
for select to authenticated using (public.is_apes_store_admin());
drop policy if exists "Store admins view APES order audit" on public.apes_store_order_audit;
create policy "Store admins view APES order audit" on public.apes_store_order_audit
for select to authenticated using (public.is_apes_store_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('apes-store-images','apes-store-images',true,4194304,array['image/jpeg','image/png','image/webp','image/gif']),
  ('apes-store-private','apes-store-private',false,52428800,array['image/jpeg','image/png','image/webp','application/pdf','application/zip','application/x-zip-compressed'])
on conflict(id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read APES store images" on storage.objects;
create policy "Public read APES store images" on storage.objects
for select to anon, authenticated using (bucket_id = 'apes-store-images');
drop policy if exists "Store admins manage APES store images" on storage.objects;
create policy "Store admins manage APES store images" on storage.objects
for all to authenticated using (bucket_id = 'apes-store-images' and public.is_apes_store_admin())
with check (bucket_id = 'apes-store-images' and public.is_apes_store_admin());

drop policy if exists "Store admins manage APES private store files" on storage.objects;
create policy "Store admins manage APES private store files" on storage.objects
for all to authenticated using (bucket_id = 'apes-store-private' and public.is_apes_store_admin())
with check (bucket_id = 'apes-store-private' and public.is_apes_store_admin());
drop policy if exists "Buyers upload APES payment proofs" on storage.objects;
create policy "Buyers upload APES payment proofs" on storage.objects
for insert to authenticated with check (
  bucket_id = 'apes-store-private'
  and (storage.foldername(name))[1] = 'payments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.apes_store_orders o
    where o.id = ((storage.foldername(name))[3])::uuid
      and o.buyer_id = (select auth.uid())
      and o.status = 'pending_payment'
      and o.payment_status in ('unpaid','rejected')
  )
);
drop policy if exists "Buyers read own APES payment proofs" on storage.objects;
create policy "Buyers read own APES payment proofs" on storage.objects
for select to authenticated using (
  bucket_id = 'apes-store-private'
  and (storage.foldername(name))[1] = 'payments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.apes_store_orders o
    where o.id = ((storage.foldername(name))[3])::uuid and o.buyer_id = (select auth.uid())
  )
);
drop policy if exists "Buyers download purchased APES digital products" on storage.objects;
create policy "Buyers download purchased APES digital products" on storage.objects
for select to authenticated using (
  bucket_id = 'apes-store-private'
  and (storage.foldername(name))[1] = 'products'
  and exists (
    select 1
    from public.apes_store_order_items i
    join public.apes_store_orders o on o.id = i.order_id
    where o.buyer_id = (select auth.uid())
      and o.payment_status = 'paid'
      and i.product_id = ((storage.foldername(name))[2])::uuid
      and i.digital_file_path_snapshot = storage.objects.name
  )
);

create or replace function public.apes_store_checkout(
  p_items jsonb,
  p_customer jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_raw jsonb;
  v_line record;
  v_product public.apes_store_products%rowtype;
  v_existing public.apes_store_orders%rowtype;
  v_order public.apes_store_orders%rowtype;
  v_settings public.apes_store_settings%rowtype;
  v_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_has_physical boolean := false;
  v_code text;
  v_name text;
  v_email text;
  v_phone text;
  v_address jsonb;
  v_note text;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) < 1
     or pg_catalog.jsonb_array_length(p_items) > 20 then
    raise exception 'invalid_cart';
  end if;
  if p_customer is null or pg_catalog.jsonb_typeof(p_customer) <> 'object'
     or p_idempotency_key is null
     or pg_catalog.length(p_idempotency_key) < 12
     or pg_catalog.length(p_idempotency_key) > 128 then
    raise exception 'invalid_checkout_request';
  end if;

  v_name := pg_catalog.btrim(coalesce(p_customer->>'full_name',''));
  v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(p_customer->>'email','')));
  v_phone := pg_catalog.btrim(coalesce(p_customer->>'phone',''));
  v_address := coalesce(p_customer->'shipping_address','{}'::jsonb);
  v_note := pg_catalog.left(pg_catalog.btrim(coalesce(p_customer->>'customer_note','')),1000);
  if pg_catalog.length(v_name) not between 2 and 120
     or pg_catalog.length(v_email) not between 5 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or pg_catalog.length(v_phone) not between 6 and 30 then
    raise exception 'invalid_customer_details';
  end if;

  for v_raw in select value from pg_catalog.jsonb_array_elements(p_items) as e(value) loop
    if pg_catalog.jsonb_typeof(v_raw) <> 'object'
       or coalesce(v_raw->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_raw->>'quantity','') !~ '^[0-9]{1,2}$'
       or (v_raw->>'quantity')::integer not between 1 and 10 then
      raise exception 'invalid_cart_line';
    end if;
  end loop;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user::text || ':' || p_idempotency_key, 0)
  );
  select * into v_existing from public.apes_store_orders
    where buyer_id = v_user and idempotency_key = p_idempotency_key;
  if found then
    return pg_catalog.jsonb_build_object(
      'ok',true,'order_id',v_existing.id,'order_code',v_existing.order_code,
      'subtotal_thb',v_existing.subtotal_thb,'shipping_fee_thb',v_existing.shipping_fee_thb,
      'total_thb',v_existing.total_thb,'status',v_existing.status,'reused',true
    );
  end if;

  select * into v_settings from public.apes_store_settings where singleton = true;
  if not found or not v_settings.is_open then raise exception 'store_closed'; end if;

  for v_line in
    select (e.value->>'product_id')::uuid as product_id,
           sum((e.value->>'quantity')::integer)::integer as quantity
    from pg_catalog.jsonb_array_elements(p_items) as e(value)
    group by 1 order by 1
  loop
    select * into v_product from public.apes_store_products
      where id = v_line.product_id and status = 'active'
      for update;
    if not found then raise exception 'product_unavailable'; end if;
    if v_product.product_type = 'digital' and v_product.digital_file_path is null then
      raise exception 'digital_product_not_ready';
    end if;
    if v_line.quantity not between 1 and 10 then raise exception 'quantity_limit_exceeded'; end if;
    if v_product.track_inventory and v_product.stock_quantity < v_line.quantity then
      raise exception 'insufficient_stock:%',v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.price_thb * v_line.quantity);
    v_has_physical := v_has_physical or v_product.product_type = 'physical';
  end loop;

  if v_has_physical then
    if pg_catalog.jsonb_typeof(v_address) <> 'object'
       or pg_catalog.length(pg_catalog.btrim(coalesce(v_address->>'address_line',''))) < 5
       or pg_catalog.length(pg_catalog.btrim(coalesce(v_address->>'district',''))) < 2
       or pg_catalog.length(pg_catalog.btrim(coalesce(v_address->>'province',''))) < 2
       or pg_catalog.length(pg_catalog.btrim(coalesce(v_address->>'postal_code',''))) <> 5 then
      raise exception 'shipping_address_required';
    end if;
    if v_settings.free_shipping_minimum_thb is null
       or v_subtotal < v_settings.free_shipping_minimum_thb then
      v_shipping := v_settings.shipping_fee_thb;
    end if;
  end if;

  v_code := 'AP' || pg_catalog.to_char(pg_catalog.now() at time zone 'Asia/Bangkok','YYMMDD')
    || '-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-',''),1,6));
  insert into public.apes_store_orders(
    order_code,buyer_id,buyer_name,buyer_email,buyer_phone,shipping_address,
    subtotal_thb,shipping_fee_thb,total_thb,customer_note,idempotency_key
  ) values (
    v_code,v_user,v_name,v_email,v_phone,
    case when v_has_physical then v_address else '{}'::jsonb end,
    v_subtotal,v_shipping,v_subtotal+v_shipping,v_note,p_idempotency_key
  ) returning * into v_order;

  for v_line in
    select (e.value->>'product_id')::uuid as product_id,
           sum((e.value->>'quantity')::integer)::integer as quantity
    from pg_catalog.jsonb_array_elements(p_items) as e(value)
    group by 1 order by 1
  loop
    select * into v_product from public.apes_store_products where id = v_line.product_id for update;
    insert into public.apes_store_order_items(
      order_id,product_id,sku_snapshot,name_snapshot,product_type_snapshot,
      cover_path_snapshot,digital_file_path_snapshot,track_inventory_snapshot,
      unit_price_thb,quantity,line_total_thb
    ) values (
      v_order.id,v_product.id,v_product.sku,v_product.name,v_product.product_type,
      v_product.cover_path,v_product.digital_file_path,v_product.track_inventory,
      v_product.price_thb,v_line.quantity,v_product.price_thb*v_line.quantity
    );
    if v_product.track_inventory then
      update public.apes_store_products
      set stock_quantity = stock_quantity - v_line.quantity, updated_at = pg_catalog.now()
      where id = v_product.id;
      insert into public.apes_store_inventory_movements(
        product_id,order_id,quantity_delta,movement_type,note,created_by
      ) values (
        v_product.id,v_order.id,-v_line.quantity,'order_reserved','จองสินค้าเมื่อสร้างคำสั่งซื้อ',v_user
      );
    end if;
  end loop;

  insert into public.apes_store_order_audit(order_id,actor_user_id,action,details)
  values (v_order.id,v_user,'order_created',pg_catalog.jsonb_build_object('items',pg_catalog.jsonb_array_length(p_items)));
  return pg_catalog.jsonb_build_object(
    'ok',true,'order_id',v_order.id,'order_code',v_order.order_code,
    'subtotal_thb',v_order.subtotal_thb,'shipping_fee_thb',v_order.shipping_fee_thb,
    'total_thb',v_order.total_thb,'status',v_order.status,'reused',false
  );
end;
$function$;
revoke all on function public.apes_store_checkout(jsonb,jsonb,text) from public, anon;
grant execute on function public.apes_store_checkout(jsonb,jsonb,text) to authenticated;

create or replace function public.apes_store_submit_payment_proof(
  p_order_id uuid,
  p_storage_path text,
  p_transfer_reference text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_order public.apes_store_orders%rowtype;
  v_proof public.apes_store_payment_proofs%rowtype;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if p_order_id is null or p_storage_path is null
     or pg_catalog.length(p_transfer_reference) > 100
     or p_storage_path !~ ('^payments/' || v_user::text || '/' || p_order_id::text || '/[^/]+$') then
    raise exception 'invalid_payment_proof';
  end if;
  select * into v_order from public.apes_store_orders
    where id = p_order_id and buyer_id = v_user for update;
  if not found then raise exception 'order_not_found'; end if;
  if v_order.status <> 'pending_payment' or v_order.payment_status not in ('unpaid','rejected') then
    raise exception 'order_not_accepting_payment_proof';
  end if;

  insert into public.apes_store_payment_proofs(order_id,buyer_id,storage_path,transfer_reference)
  values (p_order_id,v_user,p_storage_path,pg_catalog.left(pg_catalog.btrim(coalesce(p_transfer_reference,'')),100))
  returning * into v_proof;
  update public.apes_store_orders
  set status = 'pending_review', payment_status = 'pending_review', updated_at = pg_catalog.now()
  where id = p_order_id;
  insert into public.apes_store_order_audit(order_id,actor_user_id,action,details)
  values (p_order_id,v_user,'payment_proof_submitted',pg_catalog.jsonb_build_object('proof_id',v_proof.id));
  return pg_catalog.jsonb_build_object('ok',true,'proof_id',v_proof.id,'status','pending_review');
end;
$function$;
revoke all on function public.apes_store_submit_payment_proof(uuid,text,text) from public, anon;
grant execute on function public.apes_store_submit_payment_proof(uuid,text,text) to authenticated;

create or replace function public.apes_store_review_payment(
  p_proof_id uuid,
  p_decision text,
  p_review_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_proof public.apes_store_payment_proofs%rowtype;
  v_order public.apes_store_orders%rowtype;
  v_has_physical boolean := false;
  v_now timestamptz := pg_catalog.now();
begin
  if not public.is_apes_store_admin() then raise exception 'store_admin_required'; end if;
  if p_proof_id is null or p_decision not in ('approve','reject')
     or pg_catalog.length(coalesce(p_review_note,'')) > 1000 then
    raise exception 'invalid_payment_review';
  end if;
  select * into v_proof from public.apes_store_payment_proofs where id = p_proof_id for update;
  if not found or v_proof.status <> 'pending_review' then raise exception 'payment_proof_not_pending'; end if;
  select * into v_order from public.apes_store_orders where id = v_proof.order_id for update;
  if not found or v_order.payment_status <> 'pending_review' then raise exception 'order_not_pending_review'; end if;

  if p_decision = 'approve' then
    select exists (
      select 1 from public.apes_store_order_items
      where order_id = v_order.id and product_type_snapshot = 'physical'
    ) into v_has_physical;
    update public.apes_store_payment_proofs
    set status = 'approved', review_note = pg_catalog.left(pg_catalog.btrim(coalesce(p_review_note,'')),1000),
        reviewed_by = auth.uid(), reviewed_at = v_now
    where id = p_proof_id;
    update public.apes_store_orders
    set payment_status = 'paid',
        status = case when v_has_physical then 'processing' else 'completed' end,
        paid_at = v_now,
        completed_at = case when v_has_physical then null else v_now end,
        updated_at = v_now,
        admin_note = pg_catalog.left(pg_catalog.btrim(coalesce(p_review_note,'')),1000)
    where id = v_order.id;
  else
    update public.apes_store_payment_proofs
    set status = 'rejected', review_note = pg_catalog.left(pg_catalog.btrim(coalesce(p_review_note,'')),1000),
        reviewed_by = auth.uid(), reviewed_at = v_now
    where id = p_proof_id;
    update public.apes_store_orders
    set payment_status = 'rejected', status = 'pending_payment',
        updated_at = v_now, admin_note = pg_catalog.left(pg_catalog.btrim(coalesce(p_review_note,'')),1000)
    where id = v_order.id;
  end if;
  insert into public.apes_store_order_audit(order_id,actor_user_id,action,details)
  values (v_order.id,auth.uid(),'payment_' || p_decision,
    pg_catalog.jsonb_build_object('proof_id',p_proof_id,'note',pg_catalog.left(pg_catalog.btrim(coalesce(p_review_note,'')),1000)));
  return pg_catalog.jsonb_build_object('ok',true,'order_id',v_order.id,'payment_status',case when p_decision='approve' then 'paid' else 'rejected' end);
end;
$function$;
revoke all on function public.apes_store_review_payment(uuid,text,text) from public, anon;
grant execute on function public.apes_store_review_payment(uuid,text,text) to authenticated;

create or replace function public.apes_store_admin_update_order(
  p_order_id uuid,
  p_action text,
  p_shipping_provider text default '',
  p_tracking_number text default '',
  p_admin_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.apes_store_orders%rowtype;
  v_item record;
  v_now timestamptz := pg_catalog.now();
begin
  if not public.is_apes_store_admin() then raise exception 'store_admin_required'; end if;
  if p_order_id is null or p_action not in ('ship','complete','cancel')
     or pg_catalog.length(coalesce(p_shipping_provider,'')) > 80
     or pg_catalog.length(coalesce(p_tracking_number,'')) > 120
     or pg_catalog.length(coalesce(p_admin_note,'')) > 1000 then
    raise exception 'invalid_order_update';
  end if;
  select * into v_order from public.apes_store_orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;

  if p_action = 'ship' then
    if v_order.status <> 'processing' or v_order.payment_status <> 'paid' then
      raise exception 'order_not_ready_to_ship';
    end if;
    update public.apes_store_orders
    set status='shipped',shipping_provider=pg_catalog.left(pg_catalog.btrim(coalesce(p_shipping_provider,'')),80),
        tracking_number=pg_catalog.left(pg_catalog.btrim(coalesce(p_tracking_number,'')),120),
        shipped_at=v_now,updated_at=v_now,
        admin_note=pg_catalog.left(pg_catalog.btrim(coalesce(p_admin_note,'')),1000)
    where id=p_order_id;
  elsif p_action = 'complete' then
    if v_order.status <> 'shipped' then raise exception 'order_not_shipped'; end if;
    update public.apes_store_orders
    set status='completed',completed_at=v_now,updated_at=v_now,
        admin_note=pg_catalog.left(pg_catalog.btrim(coalesce(p_admin_note,'')),1000)
    where id=p_order_id;
  else
    if v_order.status <> 'pending_payment' or v_order.payment_status not in ('unpaid','rejected') then
      raise exception 'only_unpaid_orders_can_be_cancelled';
    end if;
    for v_item in
      select product_id,quantity from public.apes_store_order_items
      where order_id=p_order_id and track_inventory_snapshot and product_id is not null
    loop
      update public.apes_store_products
      set stock_quantity=stock_quantity+v_item.quantity,updated_at=v_now
      where id=v_item.product_id;
      insert into public.apes_store_inventory_movements(
        product_id,order_id,quantity_delta,movement_type,note,created_by
      ) values (v_item.product_id,p_order_id,v_item.quantity,'order_released','คืนสต็อกจากการยกเลิกคำสั่งซื้อ',auth.uid());
    end loop;
    update public.apes_store_orders
    set status='cancelled',cancelled_at=v_now,updated_at=v_now,
        admin_note=pg_catalog.left(pg_catalog.btrim(coalesce(p_admin_note,'')),1000)
    where id=p_order_id;
  end if;

  insert into public.apes_store_order_audit(order_id,actor_user_id,action,details)
  values (p_order_id,auth.uid(),'order_' || p_action,
    pg_catalog.jsonb_build_object('shipping_provider',p_shipping_provider,'tracking_number',p_tracking_number,'note',p_admin_note));
  return pg_catalog.jsonb_build_object('ok',true,'order_id',p_order_id,'action',p_action);
end;
$function$;
revoke all on function public.apes_store_admin_update_order(uuid,text,text,text,text) from public, anon;
grant execute on function public.apes_store_admin_update_order(uuid,text,text,text,text) to authenticated;

create or replace function public.apes_store_adjust_stock(
  p_product_id uuid,
  p_quantity_delta integer,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_product public.apes_store_products%rowtype;
begin
  if not public.is_apes_store_admin() then raise exception 'store_admin_required'; end if;
  if p_product_id is null or p_quantity_delta is null
     or p_quantity_delta = 0 or p_quantity_delta not between -100000 and 100000
     or pg_catalog.length(coalesce(p_note,'')) > 500 then
    raise exception 'invalid_stock_adjustment';
  end if;
  select * into v_product from public.apes_store_products where id=p_product_id for update;
  if not found then raise exception 'product_not_found'; end if;
  if v_product.stock_quantity + p_quantity_delta < 0 then raise exception 'stock_cannot_be_negative'; end if;
  update public.apes_store_products
  set stock_quantity=stock_quantity+p_quantity_delta,updated_at=pg_catalog.now(),updated_by=auth.uid()
  where id=p_product_id;
  insert into public.apes_store_inventory_movements(
    product_id,quantity_delta,movement_type,note,created_by
  ) values (p_product_id,p_quantity_delta,'admin_adjustment',pg_catalog.left(pg_catalog.btrim(coalesce(p_note,'')),500),auth.uid());
  return pg_catalog.jsonb_build_object('ok',true,'product_id',p_product_id,'stock_quantity',v_product.stock_quantity+p_quantity_delta);
end;
$function$;
revoke all on function public.apes_store_adjust_stock(uuid,integer,text) from public, anon;
grant execute on function public.apes_store_adjust_stock(uuid,integer,text) to authenticated;

comment on table public.apes_store_products is 'APES ONE physical and digital goods catalog. Sticker packs remain in the dedicated sticker market.';
comment on table public.apes_store_orders is 'Customer orders with manual payment-proof verification; payment is never auto-confirmed.';
comment on table public.apes_store_inventory_movements is 'Append-only stock reservation, release and adjustment history.';
