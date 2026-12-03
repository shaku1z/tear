# Weapon-Roster Engineering Evidence Index

**Status:** engineering-only, non-certifying

This is a compact index of five production-path weapon proofs. The
machine-readable source is `docs/tearbench-weapon-roster-evidence-index.json`.

| Weapon | Action family | Scenario | Live proof |
|---|---|---|---|
| Sword | Reversal / Threadcut | `sword-reversal-threadcut` | replay matches live |
| Hammer | Meteor | `hammer-meteor-terrain` | replay matches live |
| Greatsword | Wheel Cut | `greatsword-wheelcut` | replay matches live |
| Chainblade | Hook & Sling | `chainblade-hook-sling` | replay matches live |
| Riftlock | Loose Cannon → Backblast | `riftlock-loose-cannon` | replay matches live |

Each scenario has a headless mechanic proof. Live, one command,
`pnpm build:test:standalone && node tests/browser-replay-matches-live.js`,
records a scripted run of each weapon (tether held, throw, its throw ability,
throw down) and compares every replayed frame with the frame live play drew
at the same tick, at an exact limit. It replaced the per-weapon seek checks of
the old recorder, removed with it in replay overhaul 8b. The index
does not certify C40 or any weapon; it does not establish full mechanic
coverage, performance, parity, accessibility, platform coverage, or release
readiness. It intentionally does not add a generated evidence-catalog rule or
alter the generated C40 dashboard.
