-- Capture shipping details and require them for every physical store order.
alter table public.store_purchases
 add column if not exists shipping_name text,
 add column if not exists shipping_phone text,
 add column if not exists shipping_address text,
 add column if not exists shipping_note text;

drop function if exists public.purchase_store_product(uuid,uuid,integer,text);
drop function if exists apes_internal.purchase_store_product_impl(uuid,uuid,integer,text);

create or replace function apes_internal.purchase_store_product_impl(
 p_user_id uuid,p_product_id uuid,p_quantity integer,p_idempotency_key text,
 p_shipping_name text,p_shipping_phone text,p_shipping_address text,p_shipping_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_product public.store_products%rowtype; v_wallet public.wallets%rowtype; v_purchase public.store_purchases%rowtype;
 v_blue_crown boolean:=false; v_discount smallint:=0; v_unit_price bigint; v_total_gold bigint; v_group uuid:=pg_catalog.gen_random_uuid();
begin
 if auth.uid() is null or auth.uid()<>p_user_id then raise exception 'purchase_user_mismatch'; end if;
 if p_user_id is null or p_product_id is null or p_quantity is null or p_quantity<1 or p_quantity>10
  or p_idempotency_key is null or pg_catalog.length(p_idempotency_key)<12 or pg_catalog.length(p_idempotency_key)>128
  or p_shipping_name is null or pg_catalog.length(pg_catalog.btrim(p_shipping_name))<2 or pg_catalog.length(p_shipping_name)>120
  or p_shipping_phone is null or pg_catalog.length(pg_catalog.btrim(p_shipping_phone))<8 or pg_catalog.length(p_shipping_phone)>30
  or p_shipping_address is null or pg_catalog.length(pg_catalog.btrim(p_shipping_address))<8 or pg_catalog.length(p_shipping_address)>1000
  or (p_shipping_note is not null and pg_catalog.length(p_shipping_note)>500) then raise exception 'invalid_purchase_request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text||':'||p_idempotency_key,0));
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
 insert into public.store_purchases(user_id,product_id,product_title,unit_price_gold,original_unit_price_gold,discount_percent,blue_crown_discount_applied,quantity,total_gold,status,idempotency_key,shipping_name,shipping_phone,shipping_address,shipping_note)
 values(p_user_id,p_product_id,v_product.title,v_unit_price,v_product.price_gold,v_discount,v_blue_crown,p_quantity,v_total_gold,'paid',p_idempotency_key,pg_catalog.btrim(p_shipping_name),pg_catalog.btrim(p_shipping_phone),pg_catalog.btrim(p_shipping_address),nullif(pg_catalog.btrim(coalesce(p_shipping_note,'')),'')) returning * into v_purchase;
 insert into public.coin_ledger(transaction_group_id,user_id,bucket,amount,entry_type,reference_type,reference_id,idempotency_key,description,metadata)
 values(v_group,p_user_id,'paid',-v_total_gold,'product_purchase','store_purchase',v_purchase.id::text,p_idempotency_key||':gold','ซื้อสินค้า: '||v_product.title||' ด้วยเหรียญทอง',
 pg_catalog.jsonb_build_object('product_id',p_product_id,'quantity',p_quantity,'unit_price_gold',v_unit_price,'original_unit_price_gold',v_product.price_gold,'discount_percent',v_discount,'blue_crown_discount_applied',v_blue_crown));
 return pg_catalog.jsonb_build_object('ok',true,'purchase_id',v_purchase.id,'product_title',v_product.title,'quantity',p_quantity,'total_gold',v_total_gold,'unit_price_gold',v_unit_price,'original_unit_price_gold',v_product.price_gold,'discount_percent',v_discount,'blue_crown_discount_applied',v_blue_crown,'gold_balance',v_wallet.paid_balance-v_total_gold,'status','paid','reused',false);
end;$function$;
revoke all on function apes_internal.purchase_store_product_impl(uuid,uuid,integer,text,text,text,text,text) from public,anon;
grant execute on function apes_internal.purchase_store_product_impl(uuid,uuid,integer,text,text,text,text,text) to authenticated;
create or replace function public.purchase_store_product(p_user_id uuid,p_product_id uuid,p_quantity integer,p_idempotency_key text,p_shipping_name text,p_shipping_phone text,p_shipping_address text,p_shipping_note text default null)
returns jsonb language sql security invoker set search_path='' as $function$
select apes_internal.purchase_store_product_impl(p_user_id,p_product_id,p_quantity,p_idempotency_key,p_shipping_name,p_shipping_phone,p_shipping_address,p_shipping_note);
$function$;
revoke all on function public.purchase_store_product(uuid,uuid,integer,text,text,text,text,text) from public,anon;
grant execute on function public.purchase_store_product(uuid,uuid,integer,text,text,text,text,text) to authenticated;
