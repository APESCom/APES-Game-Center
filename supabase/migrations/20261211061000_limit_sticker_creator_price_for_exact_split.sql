alter table public.sticker_packs
  drop constraint if exists sticker_packs_creator_price_multiple_of_ten;
alter table public.sticker_packs
  add constraint sticker_packs_creator_price_multiple_of_ten
  check (
    source <> 'creator'
    or (price_gold between 10 and 100000 and mod(price_gold,10)=0)
  );
