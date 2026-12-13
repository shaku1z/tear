/**
 * Music Now Playing state.
 *
 * The audio backend publishes what is actually sounding; UI reads it. Kept as a
 * tiny store so the presentation layer never imports the audio engine.
 */
import { MUSIC_SCREEN_TITLE } from "./settings";

/**
 * One recorded layer of the cue that is sounding, as the engine mixes it at the current tier: its role
 * and what it holds from the cue file, and its planned level in dB (the tier's balance plus the layer's
 * trim). Null when the tier leaves it silent. A planned level, never a measured signal.
 */
export interface NowPlayingLayer {
  readonly id: string;
  readonly role: string;
  readonly kinds: readonly string[];
  readonly db: number | null;
}

export interface NowPlaying {
  readonly workId: string;
  readonly title: string;
  /** The Radio channel playing it, or null when it is not playing on the Radio. */
  readonly channelId: string | null;
  readonly channelName: string | null;
  /** 0..4 arrangement tier currently sounding. */
  readonly tier: number;
  /** `performance.now()` when this work started sounding (for the loop position). */
  readonly since?: number;
  /** The cue's layers at the current tier; empty for a cue without stems or before one loads. */
  readonly layers?: readonly NowPlayingLayer[];
  /** On the Radio: the songs still to come in this round of the channel, in order. */
  readonly upcoming?: readonly string[];
}

const EMPTY: NowPlaying = { workId: "", title: "—", channelId: null, channelName: null, tier: 0, since: 0 };

let current: NowPlaying = EMPTY;
const listeners = new Set<() => void>();

export function setNowPlaying(next: Partial<NowPlaying>): void {
  const merged = { ...current, ...next };
  if (
    merged.workId === current.workId &&
    merged.title === current.title &&
    merged.channelId === current.channelId &&
    merged.tier === current.tier &&
    sameLayers(merged.layers, current.layers) &&
    (merged.upcoming ?? []).join("\n") === (current.upcoming ?? []).join("\n")
  )
    return;
  current = merged.workId === current.workId ? merged : { ...merged, since: globalThis.performance.now() };
  for (const listener of listeners) listener();
}

function sameLayers(a: readonly NowPlayingLayer[] = [], b: readonly NowPlayingLayer[] = []): boolean {
  return a.length === b.length && a.every((layer, index) => layer.id === b[index]?.id && layer.db === b[index]?.db);
}

export function getNowPlaying(): NowPlaying {
  return current;
}

export function onNowPlayingChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The five arrangement tiers, calmest first: the one list every read-out names them from. */
export const TIER_NAMES: readonly string[] = ["Breath", "Prepared", "Combat", "Pressure", "Apex"];

/** Compact label for the menu card, e.g. `BESERKER · CALM`. */
export function nowPlayingLabel(state: NowPlaying = current): string {
  if (!state.workId) return "MUSIC — NO TRACK";
  const channel = state.channelName ? ` · ${state.channelName.toUpperCase()}` : "";
  return `${state.title.toUpperCase()}${channel}`;
}

/** Tier read-out for the card's sub-line. */
export function nowPlayingDetail(state: NowPlaying = current): string {
  return `◈ ${TIER_NAMES[state.tier]?.toUpperCase() ?? "—"}  ·  ${MUSIC_SCREEN_TITLE} ›`;
}
