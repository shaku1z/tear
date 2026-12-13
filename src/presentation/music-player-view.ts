import type { MusicPlayerTab, MusicPlayerView, MusicSongView } from "./screens/contracts";
import type { MusicLibrarySong } from "../audio/music/library";
import { TIER_NAMES, type NowPlayingLayer } from "../audio/music/now-playing";

/**
 * The full Now Playing view's facts, read from what plays and from the catalog. Nothing here is a
 * sample: the queue is the one ▶▶ walks (or the Radio's round), the layers are the cue's own as the
 * engine mixes them at its current tier, and the details are only those the catalog states.
 */

/** Soundtrack behaviors in the order the Playback & mix row cycles them, each with what it does. */
const BEHAVIORS: readonly (readonly [string, string, string])[] = [
  ["adaptive", "Adaptive", "LAYERS FOLLOW THE FIGHT"],
  ["full", "Full", "EVERY LAYER, ALWAYS"],
  ["calm", "Calm", "STAY RELAXED — NEVER ESCALATES"],
  ["dynamic", "Dynamic", "BARER LULLS, BIGGER PEAKS"],
];

/** What a behavior does, in the Playback & mix row's words; an unknown value reads as Adaptive. */
export const musicModeNote = (mode: string | undefined): string =>
  (BEHAVIORS.find(([value]) => value === mode) ?? BEHAVIORS[0])?.[2] ?? "";

/** The catalog's version ids in player words; an id the game does not name is left out. */
const VERSION_NAMES: Readonly<Record<string, string>> = {
  "adaptive-game": "Adaptive stems",
  "canonical-ost": "Original mix",
};

const capital = (word: string): string => (word === "" ? word : word[0]?.toUpperCase() + word.slice(1));

const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, "0")}`;
};

/** The songs after `current` in `queue`, wrapping round as ▶▶ does, without `current` itself. */
function after(queue: readonly string[], current: string): readonly string[] {
  const at = queue.indexOf(current);
  if (at < 0) return queue.filter((id) => id !== current);
  return [...queue.slice(at + 1), ...queue.slice(0, at)];
}

export interface MusicPlayerSource {
  readonly tab: MusicPlayerTab;
  /** Every song as the screen shows it; a locked one has an `unlockHint` and never appears here. */
  readonly songs: readonly MusicSongView[];
  readonly library: readonly MusicLibrarySong[];
  readonly playing: Readonly<{
    workId: string;
    tier?: number;
    layers?: readonly NowPlayingLayer[];
    upcoming?: readonly string[];
    channelName?: string | null;
  }>;
  /** The song previewing now and the queue it started from; null off a preview. */
  readonly preview: string | null;
  readonly queue: readonly string[];
  readonly behavior: string | undefined;
}

export function buildMusicPlayerView(source: MusicPlayerSource): MusicPlayerView {
  const { playing, songs } = source;
  const byId = new Map(songs.filter((song) => song.unlockHint === undefined).map((song) => [song.id, song]));
  const onRadio = source.preview === null && Boolean(playing.channelName);
  const ids =
    source.preview !== null
      ? after(source.queue, source.preview)
      : onRadio
        ? (playing.upcoming ?? []).filter((id) => id !== playing.workId)
        : [];
  const upNext = ids.flatMap((id) => {
    const song = byId.get(id);
    return song ? [song] : [];
  });
  const layers = playing.layers ?? [];
  const song = byId.has(playing.workId) ? source.library.find((entry) => entry.id === playing.workId) : undefined;
  const shown = byId.get(playing.workId);
  const versions = (song?.versions ?? []).flatMap((id) => (VERSION_NAMES[id] ? [VERSION_NAMES[id]] : []));
  const details: [string, string | undefined][] = [
    ["Plays", shown?.where || undefined],
    ["Tempo", song?.tempo === undefined ? undefined : `${String(Math.round(song.tempo))} BPM`],
    ["Key", song?.key],
    ["Mood", song?.mood === undefined ? undefined : capital(song.mood)],
    ["Loop", song?.seconds === undefined ? undefined : clock(song.seconds)],
    ["Layers", layers.length === 0 ? undefined : layers.map((layer) => capital(layer.role)).join(" · ")],
    ["Versions", versions.length === 0 ? undefined : versions.join(" · ")],
  ];
  const behavior = BEHAVIORS.some(([value]) => value === source.behavior) ? source.behavior : "adaptive";
  return {
    tab: source.tab,
    upNext,
    upNextFrom: upNext.length === 0 ? "" : onRadio ? `Radio · ${playing.channelName ?? ""}` : "This queue",
    behaviors: BEHAVIORS.map(([value, label, note]) => ({ value, label, note, selected: value === behavior })),
    tier: layers.length === 0 ? null : { index: Math.max(0, Math.min(4, playing.tier ?? 0)), names: TIER_NAMES },
    layers: layers.map((layer) => ({
      role: capital(layer.role),
      holds: layer.kinds.map(capital).join(", "),
      db: layer.db,
    })),
    details: details.flatMap(([label, value]) => (value ? [{ label, value }] : [])),
  };
}
