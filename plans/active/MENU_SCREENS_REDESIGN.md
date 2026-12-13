# Menu screens redesign

## Authority metadata

- **Owner:** Lead (the single working session)
- **Status:** Active
- **Closure condition:** Every "done when" line below holds, the owner has approved each screen's pictures from a build, and `pnpm check:functional` passes from the final pull request.

## Why

The owner, 2026-12-13, after the Music redesign: "I think you should better redesign the other main menu UI
screens with some juice. The music screen looks substantially better." For Select Run: "I don't want much
changed there, but i'm sure it could still have some juice applied to it."

On the type, the same day: the Music screen's clean sans "just throws it off a little, making it feel like a
different game and aesthetic". The owner wants more of the original type, with the sans used subtly or not
at all. So the other screens take what made Music better (its rounded surface over the live backdrop, quiet
rows with a soft highlight, the focus ring, page motion), in Tear's own type. Music comes back to that type
too.

Today each other screen (Settings, Achievements, Leaderboards, Codex, Profile, Multiplayer, the Shop) is a
white sheet in mono capitals with hard black boxes, drawn by the shared page frame
(`src/presentation/screens/page-frame.ts`). Music draws its own surface with music-only helpers
(`src/presentation/screens/music/style.ts`, `motion.ts`, `src/presentation/music-palette.ts`).

**Players see:**
- The main menu, Shop, Achievements, Leaderboards (with its Feed), Codex, Settings, Profile and Multiplayer
  float over the live backdrop on the rounded surface Music uses, with its rows, highlight, focus ring and
  page motion.
- Tear's mono carries titles, names, tabs, buttons and numbers everywhere, Music included. A sans appears at
  most in long running text, and only where a side-by-side picture shows it reads better.
- Select Run keeps its layout and every option; only its type, controls and motion change.
- Nothing moves, is renamed or disappears. The in-run HUD, pause and results are not part of this.

## Failure modes (write these first)

1. A second look: the new screens copy Music's helpers, and the two copies drift. Caught by the step 1 rule:
   one shared surface module, and Music draws through it (no music-only copy left of anything shared).
2. Music changes in ways nobody asked for while its helpers move. Caught by comparing pictures of every
   Music page before and after step 1. The only change allowed is the type, which the owner sees side by
   side.
3. A screen loses a control, a label or a route. Caught by each screen's renderer tests (every control it
   had before is still queued with the same action) and the browser journeys over it.
4. Focus, scroll or keyboard and controller reach breaks on a redrawn screen. Caught by
   `pnpm test:browser:input` and the screen's journey on a test build.
5. The release gets slower: production is already held on a failed performance run. Caught by recording the
   frame interval of each redrawn screen against main on the same machine in each pull request.
6. The surface fails on phone layouts. The owner set phone polish aside, but nothing may break: caught by
   `pnpm test:browser:responsive`.

## Done when

- [ ] Step 1, one shared surface: Music's surface, rows, controls, focus ring and motion live in one shared
      module under `src/presentation/`, and Music draws through it. Music's titles, names, tabs and buttons
      are in Tear's mono; the owner has seen every Music page before and after, side by side.
- [ ] Step 2, Settings, the sample screen, in the shared surface: its renderer tests and the settings
      journey pass, and the owner approved its pictures before step 3 starts.
- [ ] Step 3, one pull request each, in the shared surface, with tests and pictures: Achievements (daily
      challenges, the Shards header, the cards); Codex (four tabs and the inspector); Leaderboards, the Feed
      and Profile; the Shop (keeping the layout approved in #458); Multiplayer.
- [ ] Step 4, the main menu: motion on its buttons, the profile card, the now-playing row with its cover;
      the live backdrop stays.
- [ ] Step 5, Select Run with a light touch: type, controls and motion only; the same layout, options and
      actions (its renderer tests unchanged apart from drawing).
- [ ] Each step records frame time on the redrawn screen against main, on the same machine, in its pull
      request.

## Scope

- **Changes:** `src/presentation/screens/` (the page frame, the menu screens, Music's drawing helpers), a
  shared surface module under `src/presentation/`, the screen facts in `src/domain/screen-catalog.ts` (which
  screens paint their own surface), their tests and journeys.
- **Does not change:** what any screen does (actions, routes, stores), the in-run HUD, pause and results, the
  live backdrop, the published music catalog.

## Checks

- **While iterating:** the screen's renderer tests, `pnpm exec vitest run tests/unit/screen-renderers.test.ts`.
- **Before each pull request:** `pnpm check:quick`, `pnpm test:related`, then `pnpm build:test:standalone`
  and the screen's browser journey, `pnpm test:browser:input` and `pnpm test:browser:responsive`, and the
  bundle budget after `pnpm build:standalone` and `pnpm build:crazygames`.
- **Could not run here:** a real controller pass; the owner. The release itself waits on a passing
  controlled-host performance run (the ledger task `ui-production-release`).

## Log

- 2026-12-13 Card written from the owner's request and type direction. The Music redesign closed in the same
  pull request.
