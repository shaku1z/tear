/**
 * The player's soundtrack: what plays in each place (the menu, each stage) and how it behaves there.
 * A place either sets its own source or behavior or inherits the default, each one on its own: the
 * default source is the pick (`settings.menuMusic`, `music-source.ts`) and the default behavior is
 * `settings.musicMode` (`music-mode.ts`). Saved as `settings.soundtrack`, place id to choice, holding
 * only what a place sets; a place with nothing set is not stored at all.
 *
 * Resolution, the one place it lives: an authored boss, victory or defeat cue first (the caller asks
 * `pickPlaysInRun`), then the place's own source, then the default, then the authored routing. A choice
 * the player cannot hear right now (a song not found yet, an empty playlist) plays the authored music
 * and stays saved, so it comes back once it can be heard.
 */
import { isMusicId } from "../../domain/identifiers";
import { isRecord } from "../../domain/records";
import { getMusicMode, type MusicMode } from "../music-mode";
import type { MusicLibrary } from "./library";
import {
  DEFAULT_MUSIC_SOURCE,
  getMusicSource,
  heardSource,
  musicSourceValue,
  ownsSong,
  parseMusicSource,
  playlistQueue,
  type MusicSource,
} from "./music-source";

/** The menu's place id; a stage's is its biome id, as the music snapshot reports it ("the-grounds"). */
export const MENU_PLACE = "menu";

/** Soundtrack behaviors, in the order every control lists them. */
export const MUSIC_BEHAVIORS: readonly MusicMode[] = ["adaptive", "full", "calm", "dynamic"];

/** What one place sets: a source (saved like the pick: `default` is the original soundtrack) and a behavior. */
export type SoundtrackChoice = Readonly<{ source?: string; behavior?: MusicMode }>;
export type Soundtrack = Readonly<Record<string, SoundtrackChoice>>;

const isBehavior = (value: unknown): value is MusicMode => MUSIC_BEHAVIORS.some((mode) => mode === value);

/**
 * A saved soundtrack as this build reads it: place ids and sources in their saved shape, behaviors it
 * knows. A source this build does not know (a later catalog's song) is kept, as the pick keeps it.
 */
export function readSoundtrack(value: unknown): Soundtrack {
  if (!isRecord(value)) return {};
  const places: Record<string, SoundtrackChoice> = {};
  for (const [place, raw] of Object.entries(value)) {
    if (!isMusicId(place) || !isRecord(raw)) continue;
    const { source, behavior } = raw;
    // A malformed source is dropped (the place inherits), never read as an explicit original soundtrack.
    const saved = typeof source === "string" ? musicSourceValue(parseMusicSource(source)) : undefined;
    const choice: SoundtrackChoice = {
      ...(saved !== undefined && (saved !== "default" || source === "default") ? { source: saved } : {}),
      ...(isBehavior(behavior) ? { behavior } : {}),
    };
    if (choice.source !== undefined || choice.behavior !== undefined) places[place] = Object.freeze(choice);
  }
  return Object.freeze(places);
}

/** `soundtrack` with one place changed: a value sets it, null returns it to the default, absent leaves it. */
export function withPlaceChoice(
  soundtrack: Soundtrack,
  place: string,
  change: Readonly<{ source?: string | null; behavior?: MusicMode | null }>,
): Soundtrack {
  const now = soundtrack[place] ?? {};
  const next = {
    source: change.source === undefined ? now.source : (change.source ?? undefined),
    behavior: change.behavior === undefined ? now.behavior : (change.behavior ?? undefined),
  };
  const others = Object.fromEntries(Object.entries(soundtrack).filter(([key]) => key !== place));
  return readSoundtrack(
    next.source === undefined && next.behavior === undefined ? others : { ...others, [place]: next },
  );
}

let current: Soundtrack = {};
const listeners = new Set<() => void>();

/** Sets the soundtrack from its saved value. */
export function setSoundtrack(value: unknown): void {
  const next = readSoundtrack(value);
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  for (const listener of listeners) listener();
}

export function getSoundtrack(): Soundtrack {
  return current;
}

export function onSoundtrackChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What a place plays, before asking whether the player can hear it: its own source, else the default pick. */
export function placeSource(place: string, soundtrack: Soundtrack = current): MusicSource {
  const own = soundtrack[place]?.source;
  return own === undefined ? getMusicSource() : parseMusicSource(own);
}

/**
 * Whether a place's own pick can play there: "plays"; "not found" (a song or playlist the player cannot hear
 * yet, a channel gone); or "not owned" (a song they have not bought, or a playlist holding none they have).
 */
export type OwnPickStatus = "plays" | "not found" | "not owned";
export function ownPickStatus(value: string, library: MusicLibrary | null): OwnPickStatus {
  const source = parseMusicSource(value);
  if (source.kind === "default") return "plays";
  if (library === null || heardSource(source, library).kind === "default") return "not found";
  if (source.kind === "song") return ownsSong(source.workId) ? "plays" : "not owned";
  if (source.kind === "playlist")
    return playlistQueue(library, source.playlistId).some(ownsSong) ? "plays" : "not owned";
  return "plays";
}

/**
 * What a place plays, as the player hears it: its own pick when that can play there; the original while it
 * is not found yet (as before songs were sold); the default pick while it is not owned. `ownedOnly`: the
 * pick is the place's own song or playlist, so only the songs the player owns play in it. A channel, the
 * original and the default pick need nothing bought.
 */
export function heardInPlace(
  place: string,
  library: MusicLibrary | null,
  soundtrack: Soundtrack = current,
): Readonly<{ source: MusicSource; ownedOnly: boolean }> {
  const own = soundtrack[place]?.source;
  const status = own === undefined ? null : ownPickStatus(own, library);
  if (own !== undefined && status === "plays") {
    const source = parseMusicSource(own);
    return { source, ownedOnly: source.kind === "song" || source.kind === "playlist" };
  }
  if (status === "not found") return { source: DEFAULT_MUSIC_SOURCE, ownedOnly: false };
  return { source: heardSource(getMusicSource(), library), ownedOnly: false };
}

/** How the music behaves in a place: its own behavior, else the default. */
export function placeBehavior(place: string, soundtrack: Soundtrack = current): MusicMode {
  return soundtrack[place]?.behavior ?? getMusicMode();
}
