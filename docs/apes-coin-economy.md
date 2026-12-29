# APES Coins — implementation status

Last updated: 2026-12-29

## Product model

APES Coins have separate balance buckets:

- `earned_balance`: coins earned from games and approved activities.
- `paid_balance`: coins purchased through an approved payment provider.
- `promo_balance`: promotional or package bonus coins.
- `legacy_balance`: any pre-existing total balance migrated before bucket separation.

`wallets.balance` remains the total and is constrained to equal the sum of the four buckets.

## Live implementation

Supabase project: `kjnhcsyknsmaxvhylzup`

Applied migrations:
- `20261207063728_apes_coin_economy_v1`
- `20261207064322_serialize_daily_game_coin_rewards`

Tables added:
- `coin_ledger`: append-only source-aware coin movements with unique idempotency keys.
- `game_reward_rules`: server-side game conversion rules.
- `coin_packages`: coin package catalogue.
- `coin_orders`: immutable package/amount snapshot for purchases.
- `payment_events`: unique provider event records to prevent duplicate credits.
- `coin_admins` and `coin_admin_audit_logs`: administration roles and immutable management history.

Existing `rewards` and `reward_redemptions` include discount and coupon fields. Redemption occurs through a server-side RPC; clients cannot insert redemption records directly.

Edge Functions:
- `apes-coins` (JWT verification enabled): authenticated wallet/history/rewards view and reward redemption. The public web client does not query the financial ledger directly.
- `apes-game-score` (JWT verification enabled): starts game sessions and submits scores to the server-side finalizer.
- `apes-admin` v4 (JWT verification enabled): verifies the signed-in user and checks `coin_admins` on every request. Dashboard data and privileged operations are restricted to the `owner` role; owners manage game reward rules, rewards, packages, and administrator roles. All management changes are written to `coin_admin_audit_logs`.

The score finalizer creates the leaderboard score and earned-coin credit in the same database transaction. It serializes daily reward calculations per player using a wallet row lock.

## Active game reward rule

NEO METEOR DODGE is enabled with the following initial operating rate:

| Setting | Active value |
|---|---:|
| Score required per coin | 10 points |
| Maximum earned per run | 10 coins |
| Maximum earned per Bangkok-local day | 30 coins |

The finalizer uses whole-coin rounding down: 47 points earns 4 coins; 196 points calculates to 19 but is capped at 10 for that run. The daily cap is shared across completed runs for the player. Only new completed runs are eligible; historical scores were not credited retroactively.

This is a conservative launch setting, not a permanent exchange valuation. Review it after collecting several weeks of player activity and actual redemption-cost data. Do not use paid-coin value as an implied valuation for earned coins until the store's reward costs and margins have been reviewed.

## Owner dashboard

- Public Pages route: `/owner.html`
- Main website navigation includes a link labelled “เจ้าของระบบ”.
- The page uses only the Supabase publishable key; all privileged operations run server-side.
- A confirmed APES member account has been assigned the `owner` role in `coin_admins`.
- Owners can change game reward rules, create/edit/activate or deactivate item and fixed-baht discount rewards, save inactive coin package drafts, and assign/remove Owner, Finance, and Moderator roles.
- Percent-discount rewards are not currently offered in the dashboard because the reward schema does not yet enforce a maximum discount amount.
- New rewards are inactive by default. Coin package drafts are always saved inactive in the current API.

## Safe defaults and payment boundaries

- All coin packages remain inactive. No payment provider credentials or signed webhook adapter have been configured.
- `apes-coins` returns `503 payment_provider_not_configured` for order creation.
- The owner dashboard cannot activate coin packages. Payment sales remain disabled until a provider is onboarded and a signed webhook adapter is implemented and verified.
- Actual shop discounts and item rewards must be based on APES-approved products, services, prices, and redemption conditions. Do not populate placeholder discounts as if they were real offers.
- Peer-to-peer transfer is enabled for earned Silver (`earned_balance`) and paid Gold (`paid_balance`) only. Authenticated `send_coins` calls the server-side `transfer_member_coins` transaction; sender identity comes from the verified JWT, wallet rows are locked, both ledger entries are written atomically, and idempotency/rate/amount limits are enforced. Per-transfer limits are 100,000 Silver or 1,000 Gold, with 10 transfers per sender per minute. Promo and legacy buckets remain non-transferable. Gold transfer is internal APES credit movement, not a cash-withdrawal feature; because Gold can be pre-funded and used as store value, assess BOT Payment Systems Act / e-money applicability before broad commercial rollout. Silver staking/wagering remains disabled pending legal review.

## Security model

- The browser uses only the Supabase publishable key.
- Secret keys remain in Supabase project secrets and are used only server-side.
- Financial tables have RLS enabled and no direct `anon`/`authenticated` table grants.
- Financial mutation RPCs are executable only by `service_role`.
- The owner endpoint verifies the user's Auth session and checks the database role; it does not trust user-editable metadata.
- Payment credit must only be called after an independently verified provider webhook and payment status. The database RPC is an internal trusted operation, not a webhook verifier.
- Every credit, debit, redemption, and owner action must be idempotent or traceable in the ledger/audit history.
- Historical ledger rows should not be edited or deleted; corrections should be compensating entries.

## Exchange market status

- The old self-service `convert_silver_to_gold` mint path has been blocked and its direct RPC execution revoked for `anon` and `authenticated`.
- The player-to-player Gold-backed exchange offer flow and the shared 100-Gold/day admin release quota are not deployed yet. The member-page conversion control is intentionally disabled until those counterparty-backed flows are implemented.

## Exchange market status

- The old self-service `convert_silver_to_gold` mint path has been blocked and its direct RPC execution revoked for `anon` and `authenticated`.
- The player-to-player Gold-backed exchange offer flow and the shared 100-Gold/day admin release quota are not deployed yet. The member-page conversion control is intentionally disabled until those counterparty-backed flows are implemented.

## Remaining go-live checklist

1. Collect real player activity and redemption-cost data; review the game rate and caps after an initial observation period.
2. Obtain legal/payment-provider review for selling coins that can be used for merchandise discounts.
3. Select and onboard a payment provider; request required merchant payment methods (for example PromptPay) and accept its merchant terms.
4. Store provider secrets in Supabase Secrets, never in the website or GitHub.
5. Implement and test the provider-specific signed webhook verifier and independent payment-status verification before enabling package sales.
6. Configure real coin packages and only activate sales after the payment flow has passed end-to-end tests.
7. Configure actual APES discount/item rewards and coupon redemption conditions from shop-approved offers.
8. Test successful payment, duplicate webhook, wrong amount, expired order, refund/reversal, redemption race, stock race, admin-role changes, and daily reward limits.
9. Keep player-versus-player coin staking disabled until Thai legal counsel confirms the model is lawful and payment-provider terms allow it.

## Verification completed

- Database wallet totals satisfy the component sum constraint.
- The active game rule was read back from the database and verified as 10 points/coin, 100/run, 2,500/day, enabled.
- A rollback-only integration test passed for simulated payment credit, duplicate provider-event protection, reward redemption/coupon generation, and wallet balance invariants. No test transactions or coins were retained.
- A rollback-only game reward test passed for two runs, two earned coins, and two distinct score-ledger references. No test transactions or coins were retained.
- Supabase security checks reported no coin-ledger public policies; the remaining warning is the pre-existing disabled leaked-password protection setting.
- The new owner page's inline JavaScript passed a syntax compilation check. Edge Function `apes-admin` is deployed and active with JWT verification enabled.
