# APES Platform Blueprint

## Direction
Evolve APES GAME CENTER into one member platform while preserving the current production site and existing games.

## Four-frame shell
1. Top identity bar: member avatar, avatar wardrobe entry, member level, Silver/Gold wallet summaries. Wallet figures must come from the existing trusted wallet data; never display invented balances.
2. Left rail: APES Sticker Shop and sponsored/promotional cards. Clearly label paid placements. Do not imply that advertised products are endorsed.
3. Center workspace: route container for Social Feed, Groups, Pages, Games, Tournaments, Market, Sticker Shop, Wallet, and member profile.
4. Right rail: service navigation above; Neo AI assistant anchored below.

## Social features
- Personal profiles, friends/following, feed posts, comments, reactions, sharing and notifications.
- Groups: public/private visibility, join requests, member roles, moderation, pinned announcements.
- Pages: public business/creator presence, follows, multiple page managers, posts, products/promotions and insights.
- Group and Page permissions must be enforced server-side and by RLS, not only hidden in the UI.

## Avatar system
One member-owned avatar identity, with cosmetic inventory (clothes, accessories, backgrounds) and game-ready representation. Purchases and inventory grants must be server-validated. Do not let cosmetic purchases alter competitive game stats unless explicitly designed and balanced.

## Existing systems to preserve
- Current GitHub Pages site and all existing game pages.
- Existing Supabase Auth and profiles.
- Existing Gold/Silver wallet and transaction rules.
- Admin-confirmed top-ups only after actual transfer verification. Never credit currency from an uploaded slip before admin confirmation.
- Practice green coins remain isolated from paid wallets.
- Existing games and tournament rules remain unchanged unless separately approved.

## Architecture plan
- Keep GitHub Pages as the initial static frontend host; a custom domain can later point to it.
- Keep Supabase as Auth, Postgres, Storage, Realtime and Edge Functions.
- Add social/avatar schema only after inspecting the live schema, current RLS policies, storage buckets and auth flows.
- Use migrations for schema changes and test RLS with anon, authenticated owner, non-owner and admin cases.
- Prefer a shared shell and reusable components. Existing game pages should be integrated incrementally, not rewritten in one pass.
- Use route-level feature flags while the new shell is in preview.
- Never put service-role keys or secrets in browser code.

## Delivery stages
1. Foundation preview (this branch): visual four-frame shell and documented architecture; not wired to live social data.
2. Audit: inspect all current frontend routes, Supabase tables, policies, functions, buckets and auth.
3. Shared shell: integrate navigation and existing Neo assistant without changing game logic.
4. Social MVP: profiles, feed, reactions/comments, Groups and Pages with secure RLS.
5. Avatar inventory and cosmetics.
6. Sticker shop, promotions, marketplace and insights.
7. Responsive/mobile QA, accessibility, performance and security review.
8. Custom domain setup after domain ownership and DNS are confirmed.

## Domain
A custom domain such as apes.com is possible only if it is available and successfully registered by the owner. Keep the current GitHub Pages URL active until DNS, HTTPS, redirects, Supabase auth redirect URLs and storage/CORS settings are tested. Do not assume apes.com is available.

## Public login and registration entry

- The public `index.html` is intentionally limited to the APES logo, email/password login form, and the two actions: Login and Register.
- Registration collects full name, email, phone number, date of birth, address, password, and password confirmation.
- Registration details are stored as Supabase Auth user metadata. They are not copied into the public `profiles` table, whose current read policies may expose profile fields.
- The existing `handle_new_user()` trigger continues to create the member profile and a zero-balance wallet. Registration does not mint or grant coins.
- Supabase Auth uses persistent browser storage, automatic token refresh, and URL session detection. Closing and reopening the browser keeps the member signed in while the session remains valid.
- `game-center.html` is the preserved existing member/game center and is protected by `assets/apes-route-guard.js`. Logout revokes the current browser session only and returns the member to `index.html`.
- The new login flow is staged on `apes-platform-foundation`; it is not published to the production GitHub Pages site until reviewed and approved.
