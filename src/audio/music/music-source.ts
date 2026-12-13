/**
 * What the player picked to hear: the game's own choice, one song, a Radio channel or a playlist. The
 * default pick is one saved value (`settings.menuMusic`) and one store; a place (the menu, a stage) may
 * set its own (`soundtrack.ts`). Both music slots read them: the menu slot and, during runs, the
 * gameplay slot (the boss, victory and defeat cues still take over). A MUSIC-screen
 * preview is a temporary source on the menu slot (`preview.ts`).
 *
 * A pick the player cannot hear right now (a song they have not found, a channel hidden for them,
 * an id this build does not know) plays as the default, and the saved value is left alone, so an
 * old save needs no migration and a pick comes back once it can be heard.
 */
import { isMusicId } from "../../domain/identifiers";
import { conditionMet, type ProgressFacts } from "../../domain/unlock-condition";
import type { MusicScene } from "../music-contracts";
import type { MusicUnlock } from "./catalog";
import type { MusicLibrary } from "./library";
import { tunableChannels, type RadioChannel, type RadioListener, type TunableChannel } from "./radio";

export type MusicSource =
  | { readonly kind: "default" }
  | { readonly kind: "song"; readonly workId: string }
  | { readonly kind: "channel"; readonly channelId: string }
  /** One of the player's playlists, by its stable id: its found songs in a shuffled round, like a channel. */
  | { readonly kind: "playlist"; readonly playlistId: string };

export const DEFAULT_MUSIC_SOURCE: MusicSource = Object.freeze({ kind: "default" });

/** A boss, a win and a loss bring their own music: the story wins over the pick. */
const STORY_SCENES: ReadonlySet<MusicScene> = new Set(["boss", "victory", "defeat"]);

/**
 * Whether the player's pick may play at this point in a run; elsewhere the canonical cue plays. The
 * one place this rule lives. Every run hears the pick the same way, races included.
 */
export function pickPlaysInRun(scene: MusicScene): boolean {
  return !STORY_SCENES.has(scene);
}

const CHANNEL_PREFIX = "channel:";
const PLAYLIST_PREFIX = "playlist:";

/** A saved value as a source: `default`, a song's id, `channel:<id>` or `playlist:<id>`; anything else is the default. */
export function parseMusicSource(value: unknown): MusicSource {
  if (typeof value !== "string" || value === "default") return DEFAULT_MUSIC_SOURCE;
  if (value.startsWith(PLAYLIST_PREFIX)) {
    const playlistId = value.slice(PLAYLIST_PREFIX.length);
    return isMusicId(playlistId) ? Object.freeze({ kind: "playlist", playlistId }) : DEFAULT_MUSIC_SOURCE;
  }
  if (value.startsWith(CHANNEL_PREFIX)) {
    const channelId = value.slice(CHANNEL_PREFIX.length);
    return isMusicId(channelId) ? Object.freeze({ kind: "channel", channelId }) : DEFAULT_MUSIC_SOURCE;
  }
  return isMusicId(value) ? Object.freeze({ kind: "song", workId: value }) : DEFAULT_MUSIC_SOURCE;
}

/** The value a source is saved as; `parseMusicSource` reads it back. */
export function musicSourceValue(source: MusicSource): string {
  if (source.kind === "song") return source.workId;
  if (source.kind === "channel") return `${CHANNEL_PREFIX}${source.channelId}`;
  if (source.kind === "playlist") return `${PLAYLIST_PREFIX}${source.playlistId}`;
  return "default";
}

let picked: MusicSource = DEFAULT_MUSIC_SOURCE;
const listeners = new Set<() => void>();

/** Sets the pick from its saved value. */
export function setMusicSource(value: string): void {
  const next = parseMusicSource(value);
  if (musicSourceValue(next) === musicSourceValue(picked)) return;
  picked = next;
  for (const listener of listeners) listener();
}

/** The pick as saved, before asking whether the player can hear it (see `heardSource`). */
export function getMusicSource(): MusicSource {
  return picked;
}

export function refreshMusicSource(): void {
  for (const listener of listeners) listener();
}

export function onMusicSourceChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether a song with this unlock has been found, by these facts. An unreadable unlock never is. */
export function musicUnlocked(unlock: MusicUnlock, facts: ProgressFacts | null): boolean {
  if (unlock.type === "unreadable") return false;
  // Before saved progress is known, only songs that need nothing count as found.
  return facts === null ? unlock.type === "default" : conditionMet(unlock, facts);
}

/** A player playlist as the Radio needs it: its name and its songs in order. */
export type MusicPlaylistLookup = (playlistId: string) => Readonly<{ name: string; songIds: readonly string[] }> | null;

let findPlaylist: MusicPlaylistLookup = () => null;

/** Composition hands over the player's playlists, so the audio layer never reads the profile. */
export function setMusicPlaylists(provider: MusicPlaylistLookup): void {
  findPlaylist = provider;
  refreshMusicSource();
}

const playlistSongs: RadioListener["playlist"] = (id) => findPlaylist(id)?.songIds ?? null;

/**
 * A channel whose whole rule is one playlist is that playlist on the Radio, so it carries the
 * playlist's own name: one thing, one name, wherever the channel is shown.
 */
function asPlayerSees(channel: RadioChannel): RadioChannel {
  const id = channel.rule.playlist;
  if (Object.keys(channel.rule).length !== 1 || typeof id !== "string") return channel;
  const playlist = findPlaylist(id);
  return playlist ? { ...channel, name: playlist.name, description: "Your playlist." } : channel;
}

let progressFacts: (() => ProgressFacts) | null = null;

/** Composition hands over the player's live saved progress, so the audio layer never reads the profile. */
export function setMusicProgressFacts(provider: (() => ProgressFacts) | null): void {
  progressFacts = provider;
  for (const listener of listeners) listener();
}

let ownedSongs: () => ReadonlySet<string> = () => new Set();

/** Composition hands over the songs the player owns (bought with Shards), so the audio layer never reads the ledger. */
export function setOwnedSongs(provider: () => ReadonlySet<string>): void {
  ownedSongs = provider;
  refreshMusicSource();
}

/** Whether the player owns a song: only an owned song can be a place's own pick. */
export const ownsSong = (workId: string): boolean => ownedSongs().has(workId);

/** Whether a song can be sold to a player with `facts`: they have found it and its cue is published. */
export function songPlayable(library: Pick<MusicLibrary, "songs">, workId: string, facts: ProgressFacts): boolean {
  const song = library.songs.find((entry) => entry.id === workId);
  return song?.seconds !== undefined && musicUnlocked(song.unlock, facts);
}

/** The player as the Radio and the pick see them: the songs they have found, and their playlists. */
export function musicListener(library: Pick<MusicLibrary, "songs">): RadioListener {
  const facts = progressFacts?.() ?? null;
  return {
    found: (songId) => {
      const song = library.songs.find((entry) => entry.id === songId);
      return song !== undefined && musicUnlocked(song.unlock, facts);
    },
    playlist: playlistSongs,
  };
}

/** The channels this player can tune to now. */
export function playerChannels(library: Pick<MusicLibrary, "songs" | "radio">): readonly TunableChannel[] {
  return tunableChannels(library.radio, library.songs, musicListener(library)).map((tuned) => ({
    ...tuned,
    channel: asPlayerSees(tuned.channel),
  }));
}

const nextSongListeners = new Set<() => void>();

/** The transport's Next on a Radio channel: the backend moves the channel to its next song. */
export function requestNextSong(): void {
  for (const listener of nextSongListeners) listener();
}

export function onNextSongRequest(listener: () => void): () => void {
  nextSongListeners.add(listener);
  return () => nextSongListeners.delete(listener);
}

/**
 * Every pick the player can make now, as saved values: the default, each channel, each of `playlistIds`
 * that holds a song they have found, each song they have found.
 */
export function musicPickChoices(
  library: Pick<MusicLibrary, "songs" | "radio"> | null,
  playlistIds: readonly string[] = [],
): readonly string[] {
  if (library === null) return ["default"];
  const listener = musicListener(library);
  return [
    "default",
    ...playerChannels(library).map(({ channel }) => musicSourceValue({ kind: "channel", channelId: channel.id })),
    ...playlistIds
      .filter((playlistId) => playlistQueue(library, playlistId).length > 0)
      .map((playlistId) => musicSourceValue({ kind: "playlist", playlistId })),
    ...library.songs.filter((song) => listener.found(song.id)).map((song) => song.id),
  ];
}

/** A playlist's songs the player has found, in its order; empty for a playlist they do not have. */
export function playlistQueue(library: Pick<MusicLibrary, "songs">, playlistId: string): readonly string[] {
  const { found } = musicListener(library);
  return (findPlaylist(playlistId)?.songIds ?? []).filter(found);
}

/** A playlist's name, for what plays; null for one the player does not have. */
export const playlistName = (playlistId: string): string | null => findPlaylist(playlistId)?.name ?? null;

/** The pick as the player can hear it now; one they cannot is the default. */
export function heardSource(source: MusicSource, library: Pick<MusicLibrary, "songs" | "radio"> | null): MusicSource {
  if (source.kind === "default" || library === null) return DEFAULT_MUSIC_SOURCE;
  if (source.kind === "song") return musicListener(library).found(source.workId) ? source : DEFAULT_MUSIC_SOURCE;
  if (source.kind === "playlist")
    return playlistQueue(library, source.playlistId).length > 0 ? source : DEFAULT_MUSIC_SOURCE;
  return playerChannels(library).some(({ channel }) => channel.id === source.channelId) ? source : DEFAULT_MUSIC_SOURCE;
}
