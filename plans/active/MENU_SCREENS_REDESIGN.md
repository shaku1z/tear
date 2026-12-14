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
5. The release gets slower: production is already held on a failed performance run, and the Music screen
   itself fell to a few frames a second (owner, 2026-12-13). Caught by measuring each redrawn screen's frame
   interval against the main menu in the same browser, in its journey, so the check holds on any machine.
6. The surface fails on phone layouts. The owner set phone polish aside, but nothing may break: caught by
   `pnpm test:browser:responsive`.

## Done when

- [x] Step 1, Music in Tear's type and at the menu's frame rate: Music's titles, names, tabs and buttons
      are in Tear's mono (the owner approved the before and after pictures, 2026-12-13), the sans is
      kept as a named font token, and every Music page draws a frame as fast as the main menu in the same
      browser (the Music journey measures Home, a stage's page and Songs against the menu). Costly canvas
      work is painted once into a shared layer cache and copied each frame; no source sets the canvas
      `letterSpacing` (a unit rule).
- [x] Step 2, one shared surface, with Settings as its first other user: Music's surface, rows,
      controls, focus ring and motion move into one shared module under `src/presentation/`, Music and
      Settings both draw through it, Settings keeps pace with the menu by the same measure, and the
      owner approved Settings' pictures before step 3 starts.
- [ ] Step 3, one pull request each, in the shared surface, with tests and pictures: Achievements (daily
      challenges, the Shards header, the cards); Codex (four tabs and the inspector); Leaderboards, the Feed
      and Profile; the Shop (keeping the layout approved in #458); Multiplayer.
- [ ] Step 4, the main menu: motion on its buttons, the profile card, the now-playing row with its cover;
      the live backdrop stays.
- [ ] Step 5, Select Run with a light touch: type, controls and motion only; the same layout, options and
      actions (its renderer tests unchanged apart from drawing).
- [ ] Every redrawn screen's journey measures its frame interval against the main menu's in the same
      browser and fails when it falls behind.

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
- 2026-12-13 The owner approved Music in Tear's mono, asked to keep the sans for later, and reported the Music
  screen drawing at about a tenth of the menu's rate. Step 1 now holds the type and that fix; the shared
  surface moves with Settings, its first other user, in step 2.
- 2026-12-13 Step 1 merged in #498. Step 2 merged in #499: `src/presentation/screens/sheet/` holds the
  surface, rail, type, motion and palette, and Settings draws through it at the menu's pace. The owner
  asked, and approved the pictures for:
  - square corners on the sheet itself;
  - the original sheet's top band (a little brighter than the accent) and its corner crosses;
  - no loss of quality for speed: cached layers now land pixel for pixel as drawing straight to the
    screen would.
- 2026-12-13 Step 3 begins with Achievements: its categories are the rail; the daily challenges and the
  cards are raised tiles; the page owns its scroll.
- 2026-12-13 The owner asked that every redesigned screen have identity colour and motion from its first
  pass; Achievements got a second pass for it, which the owner approved. Achievements, then Codex, also
  cut their per-frame work (progress measured once a frame, text layouts and word wraps cached), so both
  keep the menu's pace. Codex: tabs and categories are the rail, cards and a sliding inspector on the
  page, chapter cards for Story and raised panels for Guide; the old desktop Codex modules are removed.
- 2026-12-13 Leaderboards, the Feed and Profile are on the sheet. On the owner's notes from the pictures,
  every run gets a preview: large on the podium and the Feed's tiles, small in each rank row and on
  Profile's replay cards. Previews are square, show a still frame at rest and play only under the pointer
  or focus. Each run takes its difficulty's colour. A short rail ends in a live card (the Feed's runs, a
  board's ranked count and your rank, Profile's achievements ring). The view's profile card field is now
  `card`, retiring the old replay name; the call-for-call test of the old desktop Profile went with it.
- 2026-12-13 The Shop is on the sheet in the layout #458 approved: tabs and balance across the top, a row
  of categories, the browse grid and an inspector with one action. Upgrades wash the page in the chosen
  category's colour, Shards in the Shards colour; cards deal in and flash gold on a purchase, the
  inspector slides in, the purchase button carries a passing sheen, and the balance glows. Look
  previews have square corners, like run previews. Collections adds a summary of the looks owned per
  shelf. The Shards hue and the coin golds are one constant each in the sheet palette.
- 2026-12-13 The owner found that first Shop bland and soulless ("approve with changes"). It is now a lit
  treasury: a near-black page in the category's colour with embers rising, glass cards that glow, gem
  ranks, the chosen entry on a stage of turning rays, and a purchase that bursts its card, pops its new
  rank and flies coins into the balance's spinning coin. The moments are `shop-sheet-fx.ts`.
- 2026-12-13 The owner did not like the near-black page at all: it did not match the other screens. The
  Shop is back on the light sheet the other screens use, washed in the category's colour, and keeps all
  of the motion. Rule for the remaining screens: soul and juice come from colour and motion on the shared
  sheet, never from a page of a different kind.
- 2026-12-13 The owner hated the glossy orb icons and found the upgrade tiles too small; the purchase
  animation stays. Icons are flat rounded squares in the category colour; upgrade tiles are three to a
  row and taller, with larger type (`SHOP_BROWSER` geometry).
- 2026-12-13 The owner preferred the original's colour, icons and coin mark and found the pass too
  "vintage", not clean, with tiles too round. The Shop is back on the neutral paper with the original
  inline glyphs and the plain coin mark, on square flat cards with flat rank segments and underline
  tabs; no gradients, glows, embers or rays. The larger tiles and the purchase moment (gold wash and
  sparks on the card, the rank popping, coins flying to the balance) stay. Lesson for the remaining
  screens: juice is motion at the moments that matter, on the clean flat sheet, not decoration.
