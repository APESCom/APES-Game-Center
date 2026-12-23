-- Store admin order fulfillment permissions.
drop policy if exists "Store admins manage all purchase records" on public.store_purchases;
create policy "Store admins manage all purchase records"
on public.store_purchases for update to authenticated
using (public.is_sticker_admin())
with check (public.is_sticker_admin());
grant update on public.store_purchases to authenticated;
