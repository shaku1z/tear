# Music redesign: library, soundtrack and Shards music

## Authority metadata

- **Owner:** Lead (the single working session)
- **Status:** Completed
- **Closure condition:** Every "done when" line below holds, the owner has approved the Home, collection, Now Playing and Soundtrack pictures from a preview build, and `pnpm check:functional` passes from the final pull request.

## Why

The owner approved a new direction for the Music screen on 2026-12-13 (issue #460, design handoff in
[docs/product/TEAR_MUSIC_DESIGN_HANDOFF.md](../../docs/product/TEAR_MUSIC_DESIGN_HANDOFF.md)): an
artwork-led library like a modern music app, kept in Tear's identity over the live backdrop. Issue #460
stays the functional brief: the player picks what plays on the menu and in each biome (a song, a playlist,
a Radio channel or the original soundtrack), picks how it behaves (Adaptive, Full, Calm, Dynamic), and
Shards can buy music. The owner's words: "This is not exclusively a visual redesign." and "I'm trusting
you to add juice to this redesign"; the reference images are the floor, not the ceiling.

**Players see:** one Music screen (no second screen or store). Home with two featured cards and the
stages, album pages colored by their artwork, a mini-player that stays put across pages and opens into a
full Now Playing view, a Soundtrack page that sets the music for the menu and each biome, and music in
the Shards shop.

## Failure modes (write these first)

1. The look matches the pictures but uses invented art, meters or channels; caught by the renderer tests
   reading only snapshot data and by review of the build pictures (no "Into the Void", no fake meters).
2. A locked song leaks its title or art through a new surface (feature card, Now Playing, Up Next,
   Assign list); caught by a snapshot test over every surface with a locked work.
3. Motion that only works at 60 fps or ignores reduced motion; caught by renderer tests at
   `reducedMotion: true` (every eased value at rest) and by a frame check in the browser journey.
4. The mini-player restarts or loses its queue when the page changes; caught by a journey that previews,
   moves through every page and checks the same song and position.
5. An assignment stores a copied song list, so a playlist edit does not reach the biome; caught by a unit
   test that edits the playlist after assigning it.
6. An old save with `menuMusic` loses its pick; caught by a migration test over the old values.
7. An authored boss, victory, defeat or first-run cue is overridden by an assignment; caught by a
   resolution test over every protected route.
8. A Shards music purchase charges twice, sells a cue that cannot play, or paywalls free listening;
   caught by domain tests on purchase, ownership and the free canonical soundtrack.

## Done when

- [x] Slice 1, look: the Music screen floats over the live backdrop on its own rounded surface with the
      grouped rail (pages, YOUR GAME, YOUR LIBRARY), Home has two featured cards from real collections and
      a stage row, album pages are tinted from their cover's hues, the mini-player is the same on every
      page, and motion (page ease, palette crossfade, card lift, playing bars) rests at once under reduced
      motion. Renderer tests pass and fail on main; pictures from a build are on the ledger.
- [x] Slice 2, Now Playing: the mini-player opens a full view with the art, Up Next from the real queue,
      Mix & Layers from the cue's real roles and the engine's live tier, and Details from the catalog;
      closing it keeps the page, scroll and playback.
- [x] Slice 3, Soundtrack: typed per-destination choices (source and behavior, each inherit or override)
      for the menu and the published stages in the music settings, `menuMusic` kept as the default, set
      on a place's page or a source's page with no pop-up (a tap saves), reset one and all (Reset all asks
      once), protected cues keep priority. `pnpm exec vitest run tests/unit/music-soundtrack.test.ts tests/unit/music-source-playback.test.ts`
      covers resolution and migration.
- [x] Slice 4, Shards music: a found song that can play is bought once for 150 Shards (owner,
      2026-12-13; the `song` row of the Shards price list) from the MUSIC shelf of the Shop's SHARDS
      tab, previewed there, and given a place from there. Owning a song lets a place have it as its own,
      alone or in a playlist given to a place (only owned songs play there). Free: listening, the Radio,
      playlists, the original soundtrack, the default source and each place's behavior.
      `pnpm exec vitest run tests/unit/music-ownership.test.ts` covers price, no double charge, the place
      rule and the pages.
- [x] The owner has approved pictures of each slice (2026-12-13, in chat: "i've seen it all"; the pictures came from
      seeded builds with no debug overlay), and preview serves the finished screen (d779fb73).

## Scope

- **Changes:** `src/presentation/screens/music/`, `src/presentation/music-*.ts`, the music parts of
  `src/presentation/screens/contracts.ts`, `src/audio/music/`, the music settings in
  `src/app/screens/settings-controller.ts`, music actions in `src/app/interface/screen-action-bindings.ts`,
  the Shop's Shards music shelf, the music screen facts in `src/domain/screen-catalog.ts`, their tests.
- **Does not change:** the published catalog `public/audio/music.json` and the tear-music repository
  (owner authorization needed), the stem engine's mixing, simulation or multiplayer state, other screens'
  look.

## Checks

- **While iterating:** `pnpm exec vitest run tests/unit/music-screen.test.ts tests/unit/screen-renderers.test.ts`,
  `pnpm test:related <files>`.
- **Before each pull request:** `pnpm format`, `pnpm typecheck`, `pnpm check:quick`,
  `pnpm build:test:standalone` then `node tests/browser-music-screen.js`, per `.agents/skills/tear-change-gate`.
- **Could not run here:** listening on real speakers and a real controller pass; the owner.

## Log

- 2026-12-13 Card written from the approved handoff (issue #460). #488 (playlists as album pages) merged first as the base.
- 2026-12-13 Slice 1 merged (#491). Slice 2, Now Playing, on `codex/music-now-playing`: the mini-player opens it; Up Next from the preview queue or the Radio's round, Mix & Layers from the cue's own layers at the engine's tier (planned dB, no meters) with the behavior pills, Details from the catalog. The owner set phone polish aside for now (2026-12-13); the phone view works and scrolls but is not tuned.
- 2026-12-13 Slice 2 merged (#492). Slice 3, Soundtrack, on `codex/music-soundtrack`: `settings.soundtrack` holds only what a place sets (source, behavior, each on its own), so an old save reads as "everywhere the default" and `menuMusic` stays the default source with no migration step. The places are the menu and the published stages (`STAGES`), so the Pale Traverse gets a row when it is published, not before. A playlist is a source by reference (`playlist:<id>`): editing it reaches every place it plays in. Assign replaces the Radio's "Play in Tear" pick and the Playback & mix "Music" row, which edited the same default from a second screen; the tests that cover resolution moved to `music-soundtrack.test.ts` and `music-source-playback.test.ts`.
- 2026-12-13 Slice 3 merged (#493); pictures approved. Its polish, on `codex/music-soundtrack-flow`, replaces the Assign sheet (a pop-up that stepped through every source with ‹ › and waited for Apply) with two pages under Soundtrack: a place's page (how it plays, then every source grouped, the pick checked) and a source's page (the default and every place, ticked where it plays). A tap saves at once and the menu's music changes as it does; ▶ Listen plays the pick; Reset all asks once; a deleted playlist returns its places to the default; the Radio, a playlist and a song show when they already play in Tear.
- 2026-12-13 Pictures of #495 approved. Slice 4, Shards music, on `codex/music-shards`; the owner chose 150 Shards a song and the free/paid line above. A bought song is an entry in the Shards ownership record (`song_<work id>`), so the record, the balance and the cloud merge are the ones cosmetics use and nothing can be charged twice; no new store. A place whose own song is not owned plays the default pick and says so; a playlist given to a place plays its owned songs; a pick not found yet still plays the original, as before.
- 2026-12-13 Slice 4 merged (#496). The owner approved every slice's pictures and asked for the other menu screens to follow Music's standard, with Tear's original type leading; that work, including bringing Music's type back toward Tear's mono, is [the menu screens redesign](../active/MENU_SCREENS_REDESIGN.md). Plan closed.
