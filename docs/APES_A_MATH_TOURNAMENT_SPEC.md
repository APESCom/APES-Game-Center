# APES A-MATH BATTLE — Tournament Specification

Version: 0.1
Status: Tournament database and Owner Center draft management implemented; registration, matches, and payouts not live
Project: APES GAME CENTER

## 1. Purpose

Provide fair, free-to-enter A-Math competitions that reward mathematical skill. Tournament rewards are sponsored by APES, not funded by player entry fees.

## 2. Initial tournament format

- Format: single-elimination bracket for the first release.
- Capacity: owner-configurable, initially 8, 16, or 32 verified accounts.
- Registration: free; one entry per authenticated account.
- Registration closes at the published cutoff. Late entries are rejected.
- Bracket seeding: randomized for the first release; publish the bracket after registration closes.
- Match: one authoritative A-Math match per bracket pairing. A match must be finalized by the server before advancing a player.
- No-show: configurable grace period; default 10 minutes after the scheduled start. Both absent means double-forfeit.
- Disconnects: reconnect to the same server-held match state; disconnect alone does not immediately decide the winner.
- Tie: use a server-defined tie-break round or replay; never let the client choose a winner.
- Tournament cancellation: if APES cancels before play starts, no entry fee is due and no player balance is debited.

## 3. Sponsored prizes

- Initial prize currency: APES Silver only.
- No Gold is created, awarded, or converted by tournaments.
- No entry fee, stake, paid ticket, paid tile pack, or paid advantage.
- The owner must set the complete prize distribution and total sponsored Silver budget before opening registration.
- Prize distribution is shown publicly before registration; changes after registration opens are prohibited except cancellation.
- Only the owner-authorized tournament service may finalize placements and issue prizes.
- Payouts are transactional, recorded in the existing coin ledger, and idempotent by tournament + placement. Repeated payout calls must never pay twice.
- Tournament rewards should have a separate budget and audit trail; they must not consume or bypass the existing daily admin Gold-release quota.
- If APES later adds physical products or discount vouchers, they must be explicitly configured as separate prize types with stock and fulfillment tracking.

## 4. Fair-play and integrity

- Authenticated accounts only; one registration per account.
- Server controls the tile bag, rack, board state, turn order, clocks, scores, and match result.
- Client-submitted scores and winner claims are ignored.
- Each move is validated by the same deterministic arithmetic rules engine on the server.
- Idempotency keys protect registration, match finalization, bracket advancement, and payout.
- Store an immutable event/audit trail for registration, seeding, match completion, disqualification, cancellation, and payouts.
- Detect repeated account/device patterns and suspicious collusion; provide a manual review path before prize release.
- Public leaderboards show display names only, not email addresses or account identifiers.

## 5. Owner controls

Owner dashboard should support:
- Create/edit a draft tournament.
- Set title, description, registration window, start time, capacity, match duration, no-show grace period, and rules.
- Configure the exact Silver prize distribution and sponsored budget.
- Preview the bracket and participant list.
- Open/close registration, publish bracket, pause, cancel, and complete a tournament.
- Review match results and resolve disputes before finalization.
- Release prizes only after the final standings are locked.
- Inspect payout receipts and the audit trail.

Admin roles other than owner may assist with moderation only if explicitly granted; they must not change prize budgets or issue payouts.

## 6. Release gates

A tournament must not be advertised as playable or open for registration until all of these are complete:
1. A-Math playable interface and deterministic legal-move engine.
2. Server-authoritative online match creation, turn validation, reconnect, timeout, and result finalization.
3. Tournament registration, bracket generation, match scheduling, and advancement.
4. Atomic Silver prize payout integrated with the existing wallet and coin ledger.
5. Owner-only controls, audit trail, anti-abuse checks, and idempotency tests.
6. Desktop/mobile end-to-end tests with multiple authenticated accounts.

Until these gates pass, this document is a plan only. No tournament entry, match, or prize is live.
