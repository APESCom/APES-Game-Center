# Neo X Always-On — Implementation Plan

Status: Phase 0 inspected; isolated implementation branch created. This document is a plan, not a claim that Always-On is active.

## Existing production systems (preserve)
- Supabase project: `kjnhcsyknsmaxvhylzup` (ap-southeast-1, ACTIVE_HEALTHY).
- Existing Edge Function `apes-neo` is ACTIVE, version 8. It currently handles Gemini chat and image generation; image generation charges 2 Gold through existing wallet RPCs and refunds on provider failure.
- Existing browser widget: `assets/neo-assistant.js` calls `/functions/v1/apes-neo`.
- The deployed Edge Function source differs materially from the older `supabase/functions/apes-neo/index.ts` in GitHub main. Never deploy the stale repository copy over production. First reconcile deployed source into version control.
- Existing Gold/Silver wallet, top-up verification, game settlement, member profiles and all social/game data are out of scope for modifications.

## Target architecture
1. Keep `apes-neo` as the interactive member-facing assistant. Do not change its Gold charging or image-generation behavior as part of this phase.
2. Add a separate worker endpoint (proposed slug: `neo-x-worker`) for short, idempotent background jobs. It must authenticate service-to-service requests and must never accept public arbitrary task execution.
3. Add isolated `neo_x_*` tables in a later migration:
   - task queue: pending/running/retry/needs_approval/completed/failed; attempts, next_run_at, lease_until, idempotency_key, safe JSON payload/result, created/updated timestamps.
   - task event log: append-only status transitions and sanitized errors.
   - health checks: endpoint name, status, latency, checked_at, details safe for display.
   - notification outbox: channel, recipient reference, template/payload, delivery state, attempts, next_run_at.
   - owner approval requests for privileged actions.
4. Use Supabase Postgres + Edge Functions for the initial low-cost worker. Supabase Vault stores service credentials. Scheduler uses pg_cron + pg_net only after confirming plan availability, enabling extensions and configuring a Vault secret. Do not put service-role keys or LINE channel tokens in browser code, Git history, SQL literals, or logs.
5. Add LINE notifications and an APES owner dashboard. LINE delivery cannot be enabled until the owner supplies/configures a LINE Messaging API channel access token and destination user/group ID as Supabase secrets. Never ask for those secrets in chat.
6. Use health checks with sensible intervals and timeouts. Avoid excessive polling; record status changes and alert on repeated failures.
7. Use a durable task queue with leases, retry/backoff, dead-letter state, and idempotency. The worker must finish each invocation within the platform execution limit and checkpoint before exit.
8. Implement owner approval gates: read-only monitoring and code analysis can run automatically; deployments, destructive DB changes, coin/wallet operations, payment approvals, user moderation and other irreversible actions require explicit owner approval. Never auto-mint Gold/Silver or approve payment slips.
9. Add observability: worker heartbeat, last successful run, queue depth, failed jobs, notification delivery, and scheduler run history.

## Deployment and safety sequence
- Phase 0 (done): inspect production project, existing functions, current migrations/extensions, repository and widget; create isolated branch.
- Phase 1: reconcile deployed `apes-neo` version 8 with repository; create schema/migration and RLS tests on an isolated branch or non-production database. No production schema writes until a backup/rollback plan and migration diff are reviewed.
- Phase 2: deploy a separate worker with health-only behavior; verify authentication, idempotency, logs and limits.
- Phase 3: enable scheduler and run a harmless heartbeat job; verify multiple cycles.
- Phase 4: add notification outbox and LINE integration after owner configures secrets and recipient.
- Phase 5: add owner dashboard and task submission/resume controls.
- Phase 6: add approved automation capabilities one at a time, with explicit scopes and audit records.

## Current blockers / facts to verify
- Supabase Vault is installed. `pg_cron` and `pg_net` are available in the extension catalogue but are not currently installed in this project.
- Check current Supabase plan/usage before enabling scheduled invocations. Free Edge Function workers have finite execution limits; they are not persistent always-running processes.
- LINE credentials and recipient are not yet configured/verified.
- The existing Gemini key is referenced by the deployed function, but secret values are not readable and must never be exported.
- Current Supabase security warnings include leaked-password protection disabled and a pre-existing multiple-permissive-policies warning on `profile_friendships`; neither is introduced by this plan.

## Acceptance criteria before owner may turn off the PC
- Worker runs independently of the browser and PC.
- Scheduler has completed repeated successful heartbeat cycles.
- Queue survives worker restarts and resumes safely without duplicate effects.
- LINE and APES dashboard notifications are verified end-to-end.
- Owner can pause/resume automation and inspect audit history.
- All sensitive actions are approval-gated.
- Production wallet balances, payment approvals and game settlement tests remain unchanged.
