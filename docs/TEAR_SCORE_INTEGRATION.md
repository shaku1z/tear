# Music in the game

Music is recorded stems, authored and built in the separate `tear-music`
repository and published into this one. The game plays them with its own Web
Audio player; there is no vendored music engine and no Tone.js.

## What ships

- `public/audio/music.json`: the one music index. It holds the station catalog,
  the routing rules (which song plays for each biome, boss and scene) and every
  cue's manifest. `tear-music` generates it; never edit it by hand.
- `public/audio/cues/<id>/`: one folder per song, holding `cue.json` (the same
  manifest), `opus/` (the web encode, 96 kb/s), `opus-crazygames/` (the
  CrazyGames encode, provisionally 64 kb/s) and an optional boss intro.
- `public/audio/stingers/`: short one-shots (boss arrival, victory, TEARING).

`scripts/audio-profile.mjs` runs during each build. The CrazyGames build moves
`opus-crazygames/` over `opus/`; every other build drops the mirror. Each build
carries exactly one encode.

## How it plays

`src/entrypoints/bootstrap.ts` installs `DeferredStemBackend`
(`src/audio/install-stem-cue.ts`) without any network request, so music never
blocks the first frame. After first paint, or when audio is first initialized if
that comes sooner, it fetches `music.json` and builds `BiomeStemBackend`. The
first menu cue starts as soon as the layers audible at its opening tier have
arrived. The remaining layers join in phase and fade in over one bar.

`BiomeStemBackend` (`src/audio/stems/`) works in three steps:

1. It routes each game snapshot to a cue with `resolveMusicRoute`.
2. It maps the snapshot to an intensity tier from 0 to 4 with `tierFromSnapshot`.
3. It crossfades layer gains with `planTierGains`, optionally adjusted by a
   `StemMixPreset`.

A boss or terminal scene with no rule of its own inherits its biome's gameplay
song. A stage with no song at all plays the index's `defaultWorkId`.

If `music.json` cannot be loaded, initialization fails and `AudioSystem` falls
back to its built-in synthesized music. It never runs two music backends or
creates a second `AudioContext`.

## Changing the music

1. Follow `docs/ADD_A_SONG.md` in `tear-music`: add or edit the song there,
   build and verify.
2. Publish it here with `node tools/music.mjs publish --game <this worktree>`.
3. In this repository, run `pnpm check:music`, the music unit tests and
   `pnpm test:browser:audio`.
4. Include the CrazyGames build size in the pull request.

`pnpm check:music` fails when any of these is true:

- a cue is missing a file;
- the index and the cue folders disagree;
- a CrazyGames mirror is incomplete;
- a cue exceeds its byte budget;
- a file is unreferenced;
- a shipped file carries a source-tool tag or a contact address.

## MUSIC covers

The soundtrack catalog assigns a song to a stage and can name a track cover.
When the catalog does not name a stage, the game reads the song’s stage route.
A track cover takes priority over the stage painting. A missing painting falls
back to the existing hue cover.

Each painting has one row in `src/presentation/assets/music-covers/covers.json`,
keyed by the catalog cover ID or the game stage ID. The manifest records which
sizes are encoded, the byte limit, and where the painting came from.

```bash
pnpm music:cover add <coverId> <painting.png> --description "<what it shows>" --licence "<who owns it and on what terms>"
```

The tool encodes each listed size and writes the row. The source stays outside
the repository. `tests/unit/music-covers.test.ts` checks the files against the
manifest and enforces the per-cover size limit.

## Music playlists

A profile stores a playlist’s name, ordered tracks, and cover as one edit. The
latest edit for each playlist wins independently during a profile merge.
Deleting a playlist retains its deletion marker so an older device cannot
restore it. Older profiles start with an empty My Mix.

On the MUSIC screen a playlist is a collection like a stage: it opens on the same
album page, shows as a tile on Playlists and on Home, and a Radio channel whose
rule is one playlist takes that playlist's name and cover
(`asPlayerSees` in `src/audio/music/music-source.ts`), so the channel and the
playlist never read as two things.
