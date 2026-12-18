# APES ONE — MASTER HANDOVER

Last updated: 2026-12-18
Repository: https://github.com/APESCom/APES-Game-Center
Default branch: `main`

## 1. Authority and responsibilities

- **ART — Project Owner:** final decision maker. ART approves production merges and deployments.
- **NEO — Team Lead:** coordinates work, reviews architecture/security/quality, and develops website areas not assigned to FRIDAY.
- **FRIDAY — AI Developer:** develops APES ONE STORE and APES ONE STICKER in the assigned feature branches.

This file is the repository-level handover baseline. It replaces reliance on the deleted ChatGPT Project for shared project rules. It does not grant any agent GitHub access; each agent must have its own authorized GitHub connection.

## 2. Branch ownership

- `feature/friday-apes-store` — FRIDAY: APES ONE STORE.
- `feature/friday-apes-sticker` — FRIDAY: APES ONE STICKER.
- `feature/neo-workspace` — NEO: other website work and coordination.
- `chore/apes-team-handover` — governance documentation only.

All feature work starts from the current `main` and is submitted as a Pull Request to `main`. Do not push feature work directly to `main`. Do not use another agent's branch.

If a task touches shared files, coordinate ownership before editing. Avoid simultaneous edits to the same file. Rebase/update a feature branch from `main` before requesting final review when appropriate.

## 3. Required development workflow

1. Read the existing implementation, related migrations, policies, and tests before changing anything.
2. Preserve working behavior and established UI, data contracts, and business rules unless ART explicitly approves a change.
3. Make focused changes in the assigned branch.
4. Add or update tests for changed behavior; run relevant checks and report exact commands and outcomes.
5. Review the diff for security, privacy, accessibility, mobile layout, performance, and accidental unrelated changes.
6. Open a PR with: purpose, files changed, implementation notes, tests/results, risks, database/storage/auth impact, screenshots, and a preview URL if a preview system is configured.
7. NEO reviews the work and reports findings to ART.
8. ART explicitly approves before merge to `main` or production deployment.

Do not claim tests, previews, merges, or deployments that were not actually run and verified.

## 4. Production and data safety

- No production deployment without ART's explicit approval.
- No direct edits to `main`.
- No production database schema, data, RLS, Auth, Storage, Edge Function, secrets, or billing/Gold-ledger changes without explicit ART authorization for that specific change.
- Prefer additive, reversible migrations. Explain rollback steps and data impact in the PR.
- Never place credentials, service-role keys, access tokens, private customer data, or secrets in source code, commits, logs, or PR descriptions.
- Use least-privilege GitHub access. FRIDAY needs only the repository permissions required to read code, write its own branches, and open PRs; do not grant repository administration or production credentials.

## 5. FRIDAY scope — STORE and STICKER

Before implementation, FRIDAY must inspect the existing Store/Sticker pages, JavaScript/CSS, Supabase migrations, RPCs, RLS policies, and purchase/moderation flows. Extend existing components where appropriate; do not replace working systems or create parallel Gold/payment ledgers.

For STORE, preserve the existing APES Gold accounting and approval model. Any change to Gold balances, purchases, sales, refunds, or ledger rules requires a separate explicit ART approval.

For STICKER, inspect the existing creator, studio, admin, shop, marketplace, moderation, preview/original storage, and creator revenue-split implementation before changes. Preserve existing access controls and moderation rules.

## 6. NEO scope

NEO owns website work outside FRIDAY's assigned Store/Sticker scope, coordinates shared-file boundaries, reviews PRs, and reports blockers. NEO must not modify FRIDAY's active work branches.

## 7. Preview and branch protection status

A PR preview URL must only be reported when a preview workflow/hosting integration is configured and a successful preview deployment is verified.

Branch protection for `main` must be enabled by the repository owner in GitHub settings. The current connected GitHub integration cannot read or administer branch-protection settings, so this handover does not claim that protection is enabled. Until ART verifies protection in GitHub, every contributor must follow the no-direct-push rule manually.

## 8. Handover report format

Every PR must include:

- **Summary:** what and why.
- **Scope:** exact files/features changed.
- **Validation:** commands run and pass/fail results.
- **Security/data:** auth, RLS, storage, database, Gold, and privacy impact.
- **Visual review:** desktop/mobile screenshots where relevant.
- **Preview:** verified URL or state that no preview is configured.
- **Rollback:** how to revert safely, especially for migrations.

## 9. Current setup status (2026-12-18)

- Repository access through NEO's connected GitHub integration was verified.
- Team feature branches were created from `main`.
- FRIDAY's independent GitHub connection/access has **not** been verified or granted by this document.
- Branch protection and PR preview hosting have **not** been verified.
- This document is proposed through a Pull Request and is not yet part of `main` until ART approves and merges it.
