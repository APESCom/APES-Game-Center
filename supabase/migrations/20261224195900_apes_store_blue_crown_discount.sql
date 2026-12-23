-- APES store catalog access, product images, and blue-crown checkout pricing.
alter table public.store_purchases
  add column if not exists original_unit_price_gold bigint,
  add column if not exists discount_percent smallint not null default 0,
  add column if not exists blue_crown_discount_applied boolean not null default false;
update public.store_purchases set original_unit_price_gold = unit_price_gold where original_unit_price_gold is null;
alter table public.store_purchases
  alter column original_unit_price_gold set not null,
  add constraint store_purchases_discount_percent_check check (discount_percent in (0,20));

drop policy if exists "Store products are visible when active" on public.store_products;
create policy "Store products are visible when active" on public.store_products for select to anon, authenticated using (is_active = true or public.is_sticker_admin());
drop policy if exists "Store admins manage products" on public.store_products;
create policy "Store admins manage products" on public.store_products for all to authenticated using (public.is_sticker_admin()) with check (public.is_sticker_admin());
drop policy if exists "Buyers view own store purchases" on public.store_purchases;
create policy "Buyers view own store purchases" on public.store_purchases for select to authenticated using (user_id = (select auth.uid()) or public.is_sticker_admin());
grant select on public.store_products to anon, authenticated;
grant insert, update, delete on public.store_products to authenticated;
grant select on public.store_purchases to authenticated;

create or replace function apes_internal.purchase_store_product_impl(p_user_id uuid,p_product_id uuid,p_quantity integer,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
 v_product public.store_products%rowtype; v_wallet public.wallets%rowtype; v_purchase public.store_purchases%rowtype;
 v_blue_crown boolean := false; v_discount smallint := 0; v_unit_price bigint; v_total_gold bigint; v_group uuid := pg_catalog.gen_random_uuid();
begin
 if auth.uid() is null or auth.uid() <> p_user_id then raise exception 'purchase_user_mismatch'; end if;
 if p_user_id is null or p_product_id is null or p_quantity is null or p_quantity < 1 or p_quantity > 10
  or p_idempotency_key is null or pg_catalog.length(p_idempotency_key) < 12 or pg_catalog.length(p_idempotency_key) > 128 then raise exception 'invalid_purchase_request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':' || p_idempotency_key,0));
 select * into v_purchase from public.store_purchases where user_id=p_user_id and idempotency_key=p_idempotency_key;
 if found then return pg_catalog.jsonb_build_object('ok',true,'purchase_id',v_purchase.id,'product_title',v_purchase.product_title,'quantity',v_purchase.quantity,'total_gold',v_purchase.total_gold,'unit_price_gold',v_purchase.unit_price_gold,'original_unit_price_gold',v_purchase.original_unit_price_gold,'discount_percent',v_purchase.discount_percent,'blue_crown_discount_applied',v_purchase.blue_crown_discount_applied,'status',v_purchase.status,'reused',true); end if;
 select exists(select 1 from public.apes_member_cosmetics c where c.user_id=p_user_id and c.cosmetic_key='blue_member_promo') into v_blue_crown;
 if v_blue_crown then v_discount:=20; end if;
 select * into v_wallet from public.wallets where user_id=p_user_id for update;
 if not found then raise exception 'wallet_not_found'; end if;
 select * into v_product from public.store_products where id=p_product_id and is_active=true for update;
 if not found then raise exception 'product_unavailable'; end if;
 if v_product.stock is not null and v_product.stock<p_quantity then raise exception 'product_out_of_stock'; end if;
 v_unit_price:=case when v_discount=20 then greatest(1,pg_catalog.round(v_product.price_gold*0.80)::bigint) else v_product.price_gold end;
 v_total_gold:=v_unit_price*p_quantity::bigint;
 if v_wallet.paid_balance<v_total_gold then raise exception 'insufficient_gold'; end if;
 update public.wallets set paid_balance=paid_balance-v_total_gold,balance=greatest(0,balance-v_total_gold),updated_at=pg_catalog.clock_timestamp() where user_id=p_user_id;
 if v_product.stock is not null then update public.store_products set stock=stock-p_quantity,updated_at=pg_catalog.clock_timestamp() where id=p_product_id; end if;
 insert into public.store_purchases(user_id,product_id,product_title,unit_price_gold,original_unit_price_gold,discount_percent,blue_crown_discount_applied,quantity,total_gold,status,idempotency_key)
 values(p_user_id,p_product_id,v_product.title,v_unit_price,v_product.price_gold,v_discount,v_blue_crown,p_quantity,v_total_gold,'paid',p_idempotency_key) returning * into v_purchase;
 insert into public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
 values(v_group,p_user_id,'paid',-v_total_gold,'product_purchase','store_purchase',v_purchase.id::text,p_idempotency_key||':gold','ซื้อสินค้า: '||v_product.title||' ด้วยเหรียญทอง',
 pg_catalog.jsonb_build_object('product_id',p_product_id,'quantity',p_quantity,'unit_price_gold',v_unit_price,'original_unit_price_gold',v_product.price_gold,'discount_percent',v_discount,'blue_crown_discount_applied',v_blue_crown));
 return pg_catalog.jsonb_build_object('ok',true,'purchase_id',v_purchase.id,'product_title',v_product.title,'quantity',p_quantity,'total_gold',v_total_gold,'unit_price_gold',v_unit_price,'original_unit_price_gold',v_product.price_gold,'discount_percent',v_discount,'blue_crown_discount_applied',v_blue_crown,'gold_balance',v_wallet.paid_balance-v_total_gold,'status','paid','reused',false);
end;$function$;
revoke all on function apes_internal.purchase_store_product_impl(uuid,uuid,integer,text) from public,anon;
grant execute on function apes_internal.purchase_store_product_impl(uuid,uuid,integer,text) to authenticated;
create or replace function public.purchase_store_product(p_user_id uuid,p_product_id uuid,p_quantity integer,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $function$ select apes_internal.purchase_store_product_impl(p_user_id,p_product_id,p_quantity,p_idempotency_key); $function$;
revoke all on function public.purchase_store_product(uuid,uuid,integer,text) from public,anon;
grant execute on function public.purchase_store_product(uuid,uuid,integer,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('apes-store-products','apes-store-products',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Public can view APES store product images" on storage.objects;
create policy "Public can view APES store product images" on storage.objects for select to anon,authenticated using(bucket_id='apes-store-products');
drop policy if exists "APES store admins upload product images" on storage.objects;
create policy "APES store admins upload product images" on storage.objects for insert to authenticated with check(bucket_id='apes-store-products' and public.is_sticker_admin());
drop policy if exists "APES store admins update product images" on storage.objects;
create policy "APES store admins update product images" on storage.objects for update to authenticated using(bucket_id='apes-store-products' and public.is_sticker_admin()) with check(bucket_id='apes-store-products' and public.is_sticker_admin());
drop policy if exists "APES store admins delete product images" on storage.objects;
create policy "APES store admins delete product images" on storage.objects for delete to authenticated using(bucket_id='apes-store-products' and public.is_sticker_admin());
