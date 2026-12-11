# Release compatibility

What a new build promises about data that an earlier release left in a player's browser, and the
fixtures that test it. The [release matrix](RELEASE_MATRIX.md) uses this page for its save and
replay compatibility requirements.

## The promise

A build may ship only if, given the browser storage an earlier supported release wrote, it:

1. **Loads the profile with its progress.** Shards, run count, coins earned and the set of modes
   played come through unchanged, whether the profile was written as the current envelope, an
   older envelope version, or the legacy `tear_profile` key.
2. **Keeps the audio settings.** Every volume and mute value is carried over.
3. **Keeps coins earned and spent** (`tear_meta`).
4. **Keeps best scores** (`tear_best_<mode>_<difficulty>`).

The replay overhaul retired the one-time export notice for recordings from the old systems.
The game leaves any data in that retired storage untouched. The current REPLAYS list opens records
supported by the current ruleset and gives a reason when an imported or shared file cannot be played.

The following are outside this local release compatibility check:

- **Cloud records** (Firebase, CrazyGames, shared cloud). Those have their own contract tests
  under `tests/contract/` and are never exercised against live services.
- **Downgrades.** An older build reading data written by a newer one is not supported; envelopes
  reject unsupported future versions.
- **Developer-only storage** (test-build storage isolation, debug overlays).
- **Cross-release compatibility for kept records** in the `tear-replays` database.
  Profile → REPLAYS lists local records and opens ones the current ruleset supports.
  The production release fixtures below do not establish forward playback across releases for
  these records. The [feature inventory](FEATURE_INVENTORY.md#persistence-and-online-behavior)
  describes the current local store and its limits.

## The fixtures

Each folder under `tests/fixtures/releases/` is named `<date>-<commit>` and holds:

- `storage.json`: the production build's browser data for the promises above, collected after a short
  scripted session. The historical fixtures omit the retired replay stores;
- `expected.json`: the facts the test checks, taken from that export.

| Fixture | Build | What the session did |
| --- | --- | --- |
| `2026-08-30-9e7d6a70` | Production at tearblade.com from 2026-08-30 to 2026-11-13 | Fresh profile, one completed Endless run on Normal. |
| `2026-11-13-84761549` | Production at tearblade.com from 2026-11-13 | The same session on that build; also unlocks an achievement, so the profile carries shards and a reward receipt. |

The test is `tests/contract/release-compatibility.test.ts`. It runs every fixture folder against
the current code with in-memory storage, so it needs no browser and runs in the normal unit and
contract suites.

## Adding a release

When a build is deployed to production, add its fixture in the same pull request that records
the deploy in `config/position/production.json`:

1. Build that exact commit (`pnpm build:standalone`) in a scratch worktree.
2. Serve `dist/standalone` locally and complete an Endless run. Capture the profile, audio settings,
   coins and best-score entries from browser storage as written by that build. Use a fresh browser
   profile, block external hosts and keep the test offline from account services.
3. Save the export as `storage.json`, write `expected.json` from it, and keep the folder under
   the `tests/fixtures/` size cap in `config/size-caps.json`.

Never delete a fixture for a release that players may still have data from. If a promise has to
change, change this page and the test in the same reviewed pull request.
