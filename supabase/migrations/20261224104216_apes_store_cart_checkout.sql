-- APES ONE multi-item cart checkout.
alter table public.store_purchases
  add column if not exists order_group_id uuid;

update public.store_purchases set order_group_id = id where order_group_id is null;

alter table public.store_purchases
  alter column order_group_id set default pg_catalog.gen_random_uuid(),
  alter column order_group_id set not null;

create index if not exists store_purchases_order_group_id_idx
  on public.store_purchases(order_group_id, created_at desc);

CREATE OR REPLACE FUNCTION apes_internal.purchase_store_cart_impl(p_user_id uuid, p_items jsonb, p_idempotency_key text, p_shipping_name text, p_shipping_phone text, p_shipping_address text, p_shipping_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_wallet public.wallets%rowtype;
  v_product public.store_products%rowtype;
  v_input record;
  v_line record;
  v_order_group_id uuid := pg_catalog.gen_random_uuid();
  v_cart_key text;
  v_blue_crown boolean := false;
  v_discount smallint := 0;
  v_unit_price bigint;
  v_line_total bigint;
  v_line_total_numeric numeric;
  v_total numeric := 0;
  v_original_total numeric := 0;
  v_total_quantity integer := 0;
  v_item_count integer := 0;
  v_distinct_items integer := 0;
  v_line_no integer := 0;
  v_purchase_id uuid;
  v_items jsonb := '[]'::jsonb;
  v_existing_group uuid;
  v_balance numeric;
  v_existing_total numeric;
  v_existing_original_total numeric;
  v_existing_quantity bigint;
  v_existing_items jsonb;
  v_existing_discount smallint;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'purchase_user_mismatch';
  end if;

  if p_user_id is null
    or p_items is null
    or pg_catalog.jsonb_typeof(p_items) <> 'array'
    or pg_catalog.jsonb_array_length(p_items) < 1
    or pg_catalog.jsonb_array_length(p_items) > 20
    or p_idempotency_key is null
    or p_idempotency_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or p_shipping_name is null
    or pg_catalog.length(pg_catalog.btrim(p_shipping_name)) < 2
    or pg_catalog.length(p_shipping_name) > 120
    or p_shipping_phone is null
    or pg_catalog.length(pg_catalog.btrim(p_shipping_phone)) < 8
    or pg_catalog.length(p_shipping_phone) > 30
    or p_shipping_address is null
    or pg_catalog.length(pg_catalog.btrim(p_shipping_address)) < 8
    or pg_catalog.length(p_shipping_address) > 1000
    or (p_shipping_note is not null and pg_catalog.length(p_shipping_note) > 500)
  then
    raise exception 'invalid_cart_request';
  end if;

  select count(*), count(distinct x.product_id)
    into v_item_count, v_distinct_items
  from pg_catalog.jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer);

  if v_item_count < 1 or v_item_count > 20 or v_distinct_items <> v_item_count
    or exists (
      select 1
      from pg_catalog.jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
      where x.product_id is null or x.quantity is null or x.quantity < 1 or x.quantity > 10
    )
  then
    raise exception 'invalid_cart_items';
  end if;

  v_cart_key := pg_catalog.lower(p_idempotency_key);
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || v_cart_key, 0)
  );

  -- A retry after a lost network response returns the original order instead
  -- of charging the member a second time.
  select sp.order_group_id
    into v_existing_group
  from public.store_purchases sp
  where sp.user_id = p_user_id
    and sp.idempotency_key like v_cart_key || ':%'
  order by sp.created_at
  limit 1;

  if found then
    select
      coalesce(pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'product_id', sp.product_id,
          'product_title', sp.product_title,
          'quantity', sp.quantity,
          'unit_price_gold', sp.unit_price_gold,
          'original_unit_price_gold', sp.original_unit_price_gold,
          'line_total_gold', sp.total_gold
        ) order by sp.product_title
      ), '[]'::jsonb),
      coalesce(sum(sp.total_gold), 0),
      coalesce(sum(sp.original_unit_price_gold * sp.quantity), 0),
      coalesce(sum(sp.quantity), 0),
      max(sp.discount_percent)
    into v_existing_items, v_existing_total, v_existing_original_total,
         v_existing_quantity, v_existing_discount
    from public.store_purchases sp
    where sp.user_id = p_user_id
      and sp.order_group_id = v_existing_group;

    select w.paid_balance into v_balance
    from public.wallets w
    where w.user_id = p_user_id;

    return pg_catalog.jsonb_build_object(
      'ok', true,
      'order_group_id', v_existing_group,
      'items', v_existing_items,
      'item_count', pg_catalog.jsonb_array_length(v_existing_items),
      'total_quantity', v_existing_quantity,
      'subtotal_gold', v_existing_original_total,
      'discount_gold', v_existing_original_total - v_existing_total,
      'total_gold', v_existing_total,
      'discount_percent', coalesce(v_existing_discount, 0),
      'gold_balance', v_balance,
      'status', 'paid',
      'reused', true
    );
  end if;

  select exists (
    select 1
    from public.apes_member_cosmetics c
    where c.user_id = p_user_id
      and c.cosmetic_key = 'blue_member_promo'
  ) into v_blue_crown;

  if v_blue_crown then
    v_discount := 20;
  end if;

  select * into v_wallet
  from public.wallets
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'wallet_not_found';
  end if;

  -- Lock every product in a stable order and calculate the full total before
  -- changing inventory or the wallet.
  for v_input in
    select x.product_id, x.quantity
    from pg_catalog.jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
    order by x.product_id
  loop
    select * into v_product
    from public.store_products
    where id = v_input.product_id
      and is_active = true
    for update;

    if not found then
      raise exception 'product_unavailable';
    end if;

    if v_product.stock is not null and v_product.stock < v_input.quantity then
      raise exception 'product_out_of_stock';
    end if;

    v_unit_price := case
      when v_discount = 20
        then greatest(1, pg_catalog.round(v_product.price_gold * 0.80)::bigint)
      else v_product.price_gold
    end;

    v_line_total_numeric := v_unit_price::numeric * v_input.quantity::numeric;
    if v_line_total_numeric > 9223372036854775807::numeric then
      raise exception 'cart_total_overflow';
    end if;
    v_line_total := v_line_total_numeric::bigint;
    v_total := v_total + v_line_total_numeric;
    v_original_total := v_original_total
      + (v_product.price_gold::numeric * v_input.quantity::numeric);
    v_total_quantity := v_total_quantity + v_input.quantity;

    v_items := v_items || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'product_id', v_product.id,
        'product_title', v_product.title,
        'quantity', v_input.quantity,
        'unit_price_gold', v_unit_price,
        'original_unit_price_gold', v_product.price_gold,
        'line_total_gold', v_line_total
      )
    );
  end loop;

  if v_total > 9223372036854775807::numeric
    or v_total <= 0
    or v_original_total > 9223372036854775807::numeric
  then
    raise exception 'cart_total_overflow';
  end if;

  if v_wallet.paid_balance < v_total then
    raise exception 'insufficient_gold';
  end if;

  update public.wallets
  set paid_balance = paid_balance - v_total,
      balance = greatest(0, balance - v_total),
      updated_at = pg_catalog.clock_timestamp()
  where user_id = p_user_id;

  -- Create one purchase line per product, tied to one order group. The
  -- existing after-insert trigger credits APES treasury for each line.
  for v_line in
    select x.product_id, x.product_title, x.quantity,
           x.unit_price_gold, x.original_unit_price_gold, x.line_total_gold
    from pg_catalog.jsonb_to_recordset(v_items) as x(
      product_id uuid,
      product_title text,
      quantity integer,
      unit_price_gold bigint,
      original_unit_price_gold bigint,
      line_total_gold bigint
    )
    order by x.product_id
  loop
    v_line_no := v_line_no + 1;

    update public.store_products
    set stock = case when stock is null then null else stock - v_line.quantity end,
        updated_at = pg_catalog.clock_timestamp()
    where id = v_line.product_id
      and stock is not null;

    insert into public.store_purchases(
      order_group_id,
      user_id,
      product_id,
      product_title,
      unit_price_gold,
      original_unit_price_gold,
      discount_percent,
      blue_crown_discount_applied,
      quantity,
      total_gold,
      status,
      idempotency_key,
      shipping_name,
      shipping_phone,
      shipping_address,
      shipping_note
    )
    values (
      v_order_group_id,
      p_user_id,
      v_line.product_id,
      v_line.product_title,
      v_line.unit_price_gold,
      v_line.original_unit_price_gold,
      v_discount,
      v_blue_crown,
      v_line.quantity,
      v_line.line_total_gold,
      'paid',
      v_cart_key || ':' || pg_catalog.lpad(v_line_no::text, 2, '0'),
      pg_catalog.btrim(p_shipping_name),
      pg_catalog.btrim(p_shipping_phone),
      pg_catalog.btrim(p_shipping_address),
      nullif(pg_catalog.btrim(coalesce(p_shipping_note, '')), '')
    )
    returning id into v_purchase_id;

    insert into public.coin_ledger(
      transaction_group_id,
      user_id,
      bucket,
      amount,
      entry_type,
      reference_type,
      reference_id,
      idempotency_key,
      description,
      metadata
    )
    values (
      v_order_group_id,
      p_user_id,
      'paid',
      -v_line.line_total_gold,
      'product_purchase',
      'store_purchase',
      v_purchase_id::text,
      v_cart_key || ':' || pg_catalog.lpad(v_line_no::text, 2, '0') || ':gold',
      'ซื้อสินค้า: ' || v_line.product_title || ' ด้วยเหรียญทอง',
      pg_catalog.jsonb_build_object(
        'order_group_id', v_order_group_id,
        'product_id', v_line.product_id,
        'quantity', v_line.quantity,
        'unit_price_gold', v_line.unit_price_gold,
        'original_unit_price_gold', v_line.original_unit_price_gold,
        'discount_percent', v_discount,
        'blue_crown_discount_applied', v_blue_crown
      )
    );
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'order_group_id', v_order_group_id,
    'items', v_items,
    'item_count', v_item_count,
    'total_quantity', v_total_quantity,
    'subtotal_gold', v_original_total,
    'discount_gold', v_original_total - v_total,
    'total_gold', v_total,
    'discount_percent', v_discount,
    'gold_balance', v_wallet.paid_balance - v_total,
    'status', 'paid',
    'reused', false
  );
end;
$function$
;
revoke all on function apes_internal.purchase_store_cart_impl(uuid,jsonb,text,text,text,text,text) from public, anon;
grant execute on function apes_internal.purchase_store_cart_impl(uuid,jsonb,text,text,text,text,text) to authenticated;

CREATE OR REPLACE FUNCTION public.purchase_store_cart(p_user_id uuid, p_items jsonb, p_idempotency_key text, p_shipping_name text, p_shipping_phone text, p_shipping_address text, p_shipping_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select apes_internal.purchase_store_cart_impl(
    p_user_id, p_items, p_idempotency_key,
    p_shipping_name, p_shipping_phone, p_shipping_address, p_shipping_note
  );
$function$
;
revoke all on function public.purchase_store_cart(uuid,jsonb,text,text,text,text,text) from public, anon;
grant execute on function public.purchase_store_cart(uuid,jsonb,text,text,text,text,text) to authenticated;
