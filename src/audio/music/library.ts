import type { MusicCatalog, MusicUnlock } from "./catalog";
import type { MusicRoutingManifest } from "./music-routing-types";
import { parseRadioProgramme, type RadioProgramme } from "./radio";

/** One song as the MUSIC screen and the Radio see it, in catalog order. */
export interface MusicLibrarySong {
  readonly id: string;
  readonly title: string;
  readonly tags: readonly string[];
  /** `calm` or `intense`; absent in catalogs from before the Radio. */
  readonly mood?: string;
  readonly stage?: string;
  readonly cover?: string;
  /** What the player must have done to hear it (`musicUnlocked` answers it). */
  readonly unlock: MusicUnlock;
  /** Length of one loop, in seconds, from the song's cue; absent when the cue is missing. */
  readonly seconds?: number;
  /** Beats per minute and key, as the catalog states them. */
  readonly tempo?: number;
  readonly key?: string;
  /** The ids of the versions the catalog marks available, for example `adaptive-game`, `canonical-ost`. */
  readonly versions?: readonly string[];
}

export interface MusicLibrary {
  readonly songs: readonly MusicLibrarySong[];
  readonly routing: MusicRoutingManifest;
  /** The Radio's channels; none until the published index carries them. */
  readonly radio: RadioProgramme;
}

let library: MusicLibrary | null = null;

/** Published by the music index loader once `audio/music.json` has arrived; returns what it published. */
export function publishMusicLibrary(
  catalog: Pick<MusicCatalog, "works" | "channels" | "radio">,
  routing: MusicRoutingManifest,
  seconds: Readonly<Record<string, number>> = {},
): MusicLibrary {
  library = buildMusicLibrary(catalog, routing, seconds);
  return library;
}

/** The library for a catalog and routing, without publishing it. */
export function buildMusicLibrary(
  catalog: Pick<MusicCatalog, "works" | "channels" | "radio">,
  routing: MusicRoutingManifest,
  seconds: Readonly<Record<string, number>> = {},
): MusicLibrary {
  return Object.freeze({
    songs: Object.freeze(
      catalog.works.map(({ id, title, tags, mood, stage, cover, unlock, tempo, key, versions }) => {
        const length = seconds[id];
        const available = Object.entries(versions ?? {})
          .filter(([, version]) => version.available)
          .map(([name]) => name);
        return Object.freeze({
          id,
          title,
          tags: Object.freeze([...tags]),
          unlock,
          ...(typeof tempo === "number" && Number.isFinite(tempo) ? { tempo } : {}),
          // The catalog writes "unknown" where no key is stated: that is no fact to show.
          ...(typeof key === "string" && key !== "" && key.toLowerCase() !== "unknown" ? { key } : {}),
          ...(available.length === 0 ? {} : { versions: Object.freeze(available) }),
          ...(mood === undefined ? {} : { mood }),
          ...(typeof stage === "string" ? { stage } : {}),
          ...(typeof cover === "string" ? { cover } : {}),
          ...(length === undefined ? {} : { seconds: length }),
        });
      }),
    ),
    routing,
    radio: parseRadioProgramme(catalog.channels, catalog.radio),
  });
}

/** The catalog in catalog order, or null until the music index has loaded. */
export function getMusicLibrary(): MusicLibrary | null {
  return library;
}
