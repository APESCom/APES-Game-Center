# APES Coins — implementation status

Last updated: 2026-12-07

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
- `coin_admins` and `coin_admin_audit_logs`: future administration controls.

Existing `rewards` and `reward_redemptions` include discount and coupon fields. Redemption occurs through a server-side RPC; clients cannot insert redemption records directly.

Edge Function `apes-coins` is deployed with JWT verification enabled. It exposes the authenticated wallet/history/rewards view and reward redemption. The public web client does not query the financial ledger directly.

The score finalizer creates the leaderboard score and, only when the game reward rule is enabled, creates the earned-coin credit in the same database transaction. It serializes daily reward calculations per player.

## Safe defaults — do not switch on without owner approval

- All game coin reward rules are disabled. The seeded NEO METEOR DODGE values (5 points per coin, maximum 20 per run, 100 per Bangkok day) are placeholders only.
- All coin packages are inactive. No payment provider credentials or signed webhook adapter have been configured.
- `apes-coins` returns `503 payment_provider_not_configured` for order creation.
- No user-to-user coin transfer or stake/wager feature is implemented.
- No APES coin administrator is assigned in `coin_admins`.
- No production discount reward has been configured in `rewards`.

## Security model

- The browser uses only the Supabase publishable key.
- Secret keys remain in Supabase project secrets and are used only server-side.
- Financial tables have RLS enabled and no direct `anon`/`authenticated` table grants.
- Financial mutation RPCs are executable only by `service_role`.
- Payment credit must only be called after an independently verified provider webhook and payment status. The database RPC is an internal trusted operation, not a webhook verifier.
- Every credit, debit, or coupon redemption must be idempotent and recorded in `coin_ledger`.
- Historical ledger rows should not be edited or deleted; corrections should be compensating entries.

## Go-live checklist

1. Obtain APES owner approval for points-to-coin rates, per-run limits, and daily limits.
2. Obtain legal/payment-provider review for selling coins that can be used for merchandise discounts.
3. Select and onboard a payment provider; request required merchant payment methods (for example PromptPay) and accept its merchant terms.
4. Store provider secrets in Supabase Secrets, never in the website or GitHub.
5. Implement and test the provider-specific signed webhook verifier and independent payment-status verification before enabling package sales.
6. Configure real coin packages and then enable `coin_packages.is_active`.
7. Configure actual APES discount/item rewards and coupon redemption conditions.
8. Assign the APES owner account to `coin_admins` after confirming the exact registered member account.
9. Perform end-to-end tests for successful payment, duplicate webhook, wrong amount, expired order, refund/reversal, redemption race, stock race, and daily reward limits.
10. Keep player-versus-player coin staking disabled until Thai legal counsel confirms the model is lawful and payment-provider terms allow it.

## Verification completed

- Database wallet totals satisfy the component sum constraint.
- A rollback-only integration test passed for simulated payment credit, duplicate provider-event protection, reward redemption/coupon generation, and wallet balance invariants.
- A rollback-only game reward test passed for two runs, two earned coins, and two distinct score-ledger references. No test transactions or coins were retained.
- Supabase security checks reported no coin-ledger public policies; the remaining warning is the pre-existing disabled leaked-password protection setting.
- Edge Function deployment and website JavaScript syntax / GitHub Pages build were verified.
