# APES A-MATH BATTLE — Game Design

Version: 0.1 — Initial design
Status: Local practice prototype and tournament-management foundation implemented; online multiplayer and prize issuance remain locked
Project: APES GAME CENTER

## 1. Game identity

**Name:** APES A-MATH BATTLE  
**Format:** Mathematical crossword tile game inspired by arithmetic equation-building board games. This is an original APES implementation, not a claim of official tournament rules.  
**Modes:** Practice against computer and online 1-vs-1 multiplayer.  
**Core goal:** Reward mathematical skill, planning, and learning—not spending.

## 2. Core board and turn concept

- Use a 15 × 15 grid for the initial board.
- Players draw number and operator tiles from a shared finite tile bag.
- Initial rack target: 8 tiles per player (subject to playtesting).
- The opening move must cover the center square.
- On a turn, a player places one or more tiles in a single straight horizontal or vertical line, connected to existing tiles after the opening move.
- Every new horizontal and vertical sequence that forms a complete equation must be valid.
- A pass or tile exchange may be allowed when no suitable move is available; exchange rules are finalized during implementation.
- The match ends when the bag is empty and a player uses all tiles, or when both players pass consecutively / a configured turn limit is reached.

## 3. Equation validation

Initial supported operators: addition (+), subtraction (−), multiplication (×), division (÷), and equality (=).

- A completed equation must contain exactly one equality sign.
- Both sides must parse as valid arithmetic expressions and evaluate to the same value.
- Standard precedence applies: multiplication and division before addition and subtraction; parentheses are not included in the first release.
- Division by zero is invalid.
- Division must produce an integer result in the first release.
- Numbers are formed from adjacent digit tiles; leading zeroes are invalid except for the number zero itself.
- All arithmetic uses safe integer calculations and configured value limits to prevent overflow.
- The server is authoritative for online move validation and scoring. Never trust a client-submitted score or equation-valid flag.

## 4. Scoring concept

- Each number/operator tile has a configured point value.
- Board premium squares may multiply a tile or the completed equation score.
- A move scores the sum of all newly formed valid equations, with shared tiles counted according to the finalized scoring rules.
- A move that creates no complete valid equation is rejected.
- Exact tile values, tile distribution, premium-square layout, and score examples will be locked after a playable prototype and balance tests.

## 5. Game modes

### Practice vs computer
- Single-player mode with selectable difficulty: Beginner, Intermediate, Advanced, and Expert.
- The computer must choose legal moves using the same validator as human players.
- Difficulty changes move quality and planning depth, not the rules or tile values.
- Practice rewards, if enabled, are server-issued and subject to daily limits; local-only play must not be able to mint Silver.

### Online 1-vs-1
- Matchmaking and direct challenge can be considered for the first online release.
- Turn state, rack ownership, tile bag, move validation, score, timeout, and match result are stored/verified server-side.
- Realtime updates notify both players of accepted moves and whose turn it is.
- Reconnect support should restore the authoritative match state.
- A player cannot submit a move for the opponent or alter their rack.

## 6. APES Silver reward policy

- No entry fee and no mandatory stake: players do not lose Silver by joining a match.
- Silver rewards are earned for verified participation, learning milestones, and/or match results under server-side rules.
- Rewards must be capped per user per day and per match; limits are configurable by the owner.
- Practice and online rewards must share a game-specific daily ceiling to prevent farming across modes.
- No Gold is minted or awarded by this game.
- Existing APES economy rules remain in force: Silver-to-Gold exchange only transfers real Gold from a holder or approved admin quota; game rewards never create Gold.
- Anti-abuse controls: authenticated user identity, idempotent reward records, server-calculated results, minimum meaningful match activity, repeat-opponent/farming checks, and audit logs.

**Initial reward amounts are intentionally not fixed in this design document.** They should be set only after estimating average match duration, realistic daily play volume, and the existing APES Silver budget.

## 7. Fairness, safety, and accessibility

- No paid tile packs, paid power-ups, or paid advantages.
- All players use the same tile distribution and board rules.
- Clear equation feedback should explain why an invalid move failed.
- Use large, high-contrast tiles and responsive controls for mobile.
- Avoid public display of children's personal details; leaderboard display names should follow account privacy settings.
- Add rate limits and server-side checks to reduce bots, collusion, and repeated reward farming.

## 8. Planned implementation architecture

- Frontend page: `amath.html`, linked from the APES GAME CENTER home page.
- Online game state and authoritative validation: Supabase database functions and/or Edge Function, with Realtime for turn notifications.
- Practice AI: legal-move generator and difficulty-based move evaluator; server verification remains required for any Silver reward.
- Owner controls: enable/disable rewards, configure daily Silver ceiling and per-match rewards, and review reward/audit history.
- Documentation: keep game rules, economy rules, and implementation status synchronized.

## 9. Delivery phases

1. **Rules and math engine — initial core implemented:** expression parsing, precedence-aware integer arithmetic, equation validation, 15 × 15 board placement checks, rack tile checks, opening-center rule, connection/continuity checks, basic tile scoring, and shuffled tile-bag/draw helpers. Automated test cases are added; execution status is tracked separately from source review.
2. **Playable local prototype — implemented:** `amath.html` provides a 15 × 15 board, rack selection, placement validation, tile draws, scoring, pass turns, and a legal-move computer opponent. Local practice does not issue Silver.
3. **Online matches — not released:** secure match creation/joining, authoritative turns, reconnect, timeouts, and result finalization are still required before public competition.
4. **Silver rewards:** server-side reward policy, daily caps, idempotency, audit trail, and owner configuration.
5. **Polish and release:** mobile usability, accessibility, anti-abuse tests, leaderboard, and end-to-end verification.

## 10. Acceptance criteria

- Invalid equations and illegal placements are rejected by the authoritative game engine.
- The same move produces the same score on client and server, with the server authoritative.
- Players cannot alter rack contents, scores, match results, or Silver balances from the browser.
- A repeated result/reward request cannot issue Silver twice.
- Practice mode cannot issue Silver based only on a client-side score.
- No game mode charges Silver as an entry fee in the initial release.
- The game works on desktop and mobile before public release.
