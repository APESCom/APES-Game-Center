# APES ONE Storefront & Back Office

This module adds a general APES ONE store without replacing the existing sticker marketplace.
The sticker marketplace remains at `sticker-shop.html`; general physical and digital goods are served by `store.html`.

## Included

- Public storefront with product search, category filters, sorting and featured items.
- Shopping cart with local persistence and physical/digital product handling.
- Authenticated checkout through the database RPC `apes_store_checkout`.
- Server-side price and stock checks, idempotency protection and stock reservation.
- Buyer order history and private payment-proof upload.
- Manual payment confirmation by an APES store administrator.
- Private digital downloads become available only after payment approval.
- Back office at `store-admin.html` for products, categories, inventory, orders, payment review, shipping and store settings.
- Audit trail and inventory movement records.
- Store is **closed by default** until an administrator configures payment instructions and explicitly opens it.

## Database deployment

Apply these migrations to the APES Supabase project in order:

1. `supabase/migrations/20261221120000_apes_storefront_and_backoffice.sql`
2. `supabase/migrations/20261221120100_apes_store_ui_metadata_and_settings_grant.sql`

The migrations rely on the existing `public.is_sticker_admin()` function and `public.coin_admins` owner/admin permissions. No Supabase service-role key is exposed to the browser.

The migrations create two Storage buckets:

- `apes-store-images`: public product cover images.
- `apes-store-private`: private payment proof and paid digital product files.

## First-time setup

1. Sign into APES ONE with an account that already has the APES owner/admin role.
2. Open `store-admin.html`.
3. Add product categories.
4. Add products, SKU, slug, price, cover image and inventory quantity. For digital goods, attach the file before changing status to **active**.
5. Set payment instructions with the real bank/PromptPay details supplied by the store owner.
6. Set shipping fee and optional free-shipping threshold.
7. Test a small order and payment-proof review with a controlled test account.
8. Open the store only after the payment details and fulfillment process have been checked.

## Important payment limitation

This release uses manual bank-transfer/PromptPay instructions and manual proof review. It does not connect a payment gateway, verify bank transfers automatically, or mark an order paid from a client-side action. Do not open the store until the actual recipient/payment information has been configured and verified.

## Order lifecycle

- New checkout: `pending_payment` / `unpaid`; stock is reserved.
- Proof submitted: `pending_review`; administrator reviews the proof.
- Approved physical or mixed order: `processing` / `paid`, then `shipped`, then `completed`.
- Approved digital-only order: `completed` / `paid`; paid digital downloads become available.
- Rejected proof: returns to `pending_payment` / `rejected` so the buyer can submit a corrected proof.
- Cancel an unpaid order from the back office to release reserved inventory.

## Separation from other APES modules

- Sticker marketplace and creator 70/30 revenue logic are unchanged.
- Gold top-up and coin-ledger workflows are unchanged.
- The new store is linked from the APES market section and mobile exploration menu.
- This change is on a dedicated feature branch and should be reviewed before merging into `main`.

## Verification still required before production

The GitHub change can be reviewed independently, but production readiness also requires applying the migrations to Supabase, confirming bucket/policy creation, setting actual payment instructions, and completing a real end-to-end test of an order, proof review, stock release/shipping and digital download.
