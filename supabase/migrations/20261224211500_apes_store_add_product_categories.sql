alter table public.store_products
  drop constraint if exists store_products_category_check;
alter table public.store_products
  add constraint store_products_category_check
  check (category = any (array['food'::text,'household'::text,'it'::text,'pc'::text,'laptop'::text,'clothing'::text,'accessories'::text,'other'::text]));
