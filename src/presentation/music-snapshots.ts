import type {
  MusicChannelView,
  MusicCollectionView,
  MusicCoverView,
  MusicPage,
  MusicPlaylistView,
  MusicRailEntry,
  MusicScreenView,
  MusicSongView,
  ScreenAction,
  SettingRowView,
} from "./screens/contracts";
import { musicListener, playerChannels } from "../audio/music/music-source";
import { MUSIC_SCREEN_TITLE } from "../audio/music/settings";
import type { MusicLibrary } from "../audio/music/library";
import {
  buildMusicCollections,
  buildMusicShelves,
  findMusicCollection,
  playlistCollection,
  splitCover,
} from "./music-collections";
import { hasCoverPainting } from "./music-cover-art";
import type { MusicPlaylist } from "../domain/music-playlists";
import type { NowPlayingLayer } from "../audio/music/now-playing";
import { buildMusicPlayerView, musicModeNote } from "./music-player-view";
import { buildMusicSongViews } from "./music-song-views";
export { musicWherePlays } from "./music-song-views";
import {
  buildPlacePage,
  buildSoundtrackView,
  buildSourcePage,
  readSoundtrackPage,
  soundtrackSources,
} from "./music-soundtrack-view";

export interface MusicPlaybackSettings {
  readonly menuMusic?: string;
  readonly musicMode?: string;
  /** Each place's own choice (`soundtrack.ts`). */
  readonly soundtrack?: unknown;
}

/**
 * Playback & mix's rows: the default soundtrack behavior. What plays, and where, is the Soundtrack
 * page's (`music-soundtrack-view.ts`).
 */
export function buildMusicPlaybackRows(settings: MusicPlaybackSettings): readonly SettingRowView[] {
  return [
    {
      key: "musicMode",
      label: "Soundtrack behavior",
      value: (settings.musicMode ?? "adaptive").toUpperCase(),
      kind: "cycle",
      note: musicModeNote(settings.musicMode),
    },
  ];
}

export interface MusicScreenSource {
  readonly settings: MusicPlaybackSettings;
  readonly playlists?: readonly MusicPlaylist[];
  readonly deletingPlaylist?: string;
  readonly library: MusicLibrary | null;
  readonly nowPlaying: Readonly<{
    workId: string;
    title: string;
    since?: number;
    channelId?: string | null;
    channelName?: string | null;
    tier?: number;
    layers?: readonly NowPlayingLayer[];
    upcoming?: readonly string[];
  }>;
  readonly preview: string | null;
  /** The full Now Playing view's tab while it is open; null or absent while closed. */
  readonly player?: "next" | "layers" | "details" | null;
  /** The songs the player owns (bought with Shards), and what one costs; songs are not sold without a price. */
  readonly ownedSongs?: ReadonlySet<string>;
  readonly songPrice?: number;
  /** Reset all was pressed once on the Soundtrack page. */
  readonly resetArmed?: boolean;
  /** The page a Soundtrack place or source page was opened from; BACK returns there. */
  readonly editFrom?: string;
  /** The page: "home", "radio", "songs", "settings", "soundtrack", "collection:<id>" or a Soundtrack page. */
  readonly page?: string;
  /** The page a collection was opened from; BACK returns there. */
  readonly openedFrom?: string;
  /** The queue the preview started from. */
  readonly queue?: readonly string[];
  /** performance.now(), for the loop position. */
  readonly now?: number;
  readonly bossName?: (id: string) => string;
}

const RAIL: readonly (readonly [string, string, MusicRailEntry["group"]])[] = [
  ["home", "Home", "browse"],
  ["radio", "Radio", "browse"],
  ["songs", "Songs", "browse"],
  ["playlists", "Playlists", "browse"],
  ["soundtrack", "Soundtrack", "game"],
  ["settings", "Playback & mix", "game"],
];

/**
 * YOUR LIBRARY: the collection open now when it is not a playlist (so the rail always shows where the
 * player is), every playlist, then New playlist.
 */
function libraryRail(
  playlists: readonly MusicPlaylistView[] | undefined,
  opened: MusicCollectionView | null,
  openedId: string | null,
): MusicRailEntry[] {
  if (playlists === undefined) return [];
  const entry = (collection: MusicCollectionView): MusicRailEntry => ({
    id: `collection:${collection.id}`,
    label: collection.title,
    group: "library",
    cover: collection.cover,
    selected: collection.id === openedId,
  });
  const visiting = opened && !playlists.some((list) => list.id === opened.id) ? [entry(opened)] : [];
  return [
    ...visiting,
    ...playlists.map(entry),
    {
      id: "new-playlist",
      label: "New playlist",
      group: "library",
      action: { type: "music.editPlaylist", op: "create" },
    },
  ];
}

/** The channels the player can tune to, each with how many of their songs it holds and whether it is the pick. */
function radioChannels(
  library: MusicLibrary | null,
  songs: readonly MusicSongView[],
  /** Saved values of the sources that play somewhere in Tear. */
  used: readonly string[],
  playlists: readonly MusicPlaylistView[] = [],
): readonly MusicChannelView[] {
  if (library === null) return [];
  // A playlist on the Radio wears the cover its player chose for it.
  const playlistCover = (rule: Readonly<Record<string, unknown>>): MusicCoverView | undefined =>
    playlists.find((list) => list.playlistId === rule.playlist)?.cover;
  return playerChannels(library).map(({ channel, songs: held }) => ({
    id: channel.id,
    name: channel.name,
    description: channel.description,
    songs: held.length,
    queue: held.map((entry) => entry.id),
    cover:
      playlistCover(channel.rule) ??
      splitCover(
        songs.filter((song) => held.some((entry) => entry.id === song.id)),
        "♪",
      ),
    picked: used.includes(`channel:${channel.id}`),
  }));
}

const musicTab = (tab: string) => ({ type: "navigate", to: "music", tab }) as const;

export function buildMusicScreenView(source: MusicScreenSource): MusicScreenView {
  const { library, nowPlaying, preview } = source;
  const found = library ? musicListener(library).found : () => false;
  const songs: MusicSongView[] = library
    ? buildMusicSongViews(library, {
        preview,
        playing: nowPlaying.workId,
        ...(source.bossName ? { bossName: source.bossName } : {}),
      })
    : [];
  const collections = library ? buildMusicCollections(songs, library.routing) : null;
  const playing = songs.find((song) => song.playing) ?? null;
  const requested = source.page ?? "home";
  const openedId = requested.startsWith("collection:") ? requested.slice("collection:".length) : null;
  const byId = new Map(songs.map((song) => [song.id, song]));
  const playlists: MusicPlaylistView[] | undefined = source.playlists?.map((list) => {
    const members = list.songIds.flatMap((id) => {
      const song = byId.get(id);
      return song && found(id) ? [song] : [];
    });
    const chosen =
      list.coverId && hasCoverPainting(list.coverId) ? { hues: [], glyph: "♪", art: [list.coverId] } : null;
    return playlistCollection(list, members, chosen);
  });
  const activePlaylist = playlists?.find((list) => list.id === openedId);
  const opened = collections
    ? openedId !== null
      ? findMusicCollection(collections, openedId)
      : requested === "songs"
        ? collections.all
        : null
    : null;
  const inSoundtrack = soundtrackSources(source.settings);
  const radio = radioChannels(library, songs, inSoundtrack, playlists);
  const editing = readSoundtrackPage(requested);
  const page: MusicPage =
    activePlaylist || (playlists && requested === "playlists")
      ? "playlists"
      : opened
        ? "collection"
        : editing
          ? "soundtrack"
          : requested === "settings" || requested === "soundtrack"
            ? requested
            : requested === "radio" && radio.length > 0
              ? "radio"
              : "home";
  const railTab = openedId !== null ? "" : page === "home" || page === "soundtrack" ? page : requested;
  const back: ScreenAction = source.player
    ? { type: "music.player", tab: null }
    : activePlaylist
      ? musicTab("playlists")
      : openedId !== null
        ? musicTab(source.openedFrom ?? "home")
        : editing
          ? musicTab(source.editFrom ?? "soundtrack")
          : ({ type: "navigate.back" } as const);
  const seconds = playing?.seconds ?? null;
  const since = nowPlaying.since ?? 0;
  const progress =
    seconds && source.now !== undefined && since > 0 ? (((source.now - since) / 1000) % seconds) / seconds : null;
  const facts = {
    library,
    songs,
    playlists: playlists ?? [],
    channels: radio,
    stages: collections?.stages ?? [],
    ...(source.ownedSongs ? { owned: source.ownedSongs } : {}),
    ...(source.songPrice !== undefined && Number.isFinite(source.songPrice) ? { songPrice: source.songPrice } : {}),
  };
  const playable = songs.filter((song) => song.unlockHint === undefined).map((song) => song.id);
  return {
    id: "music",
    player: source.player
      ? buildMusicPlayerView({
          tab: source.player,
          songs,
          library: library?.songs ?? [],
          playing: nowPlaying,
          preview,
          queue: source.queue ?? [],
          behavior: source.settings.musicMode,
        })
      : null,
    places:
      page === "soundtrack" && !editing
        ? buildSoundtrackView(source.settings, facts, source.resetArmed === true)
        : null,
    placePage: editing?.kind === "place" ? buildPlacePage(editing.id, source.settings, facts) : null,
    sourcePage: editing?.kind === "source" ? buildSourcePage(editing.id, source.settings, facts) : null,
    inSoundtrack,
    page,
    title: MUSIC_SCREEN_TITLE,
    // No channel to tune to, no Radio entry: the rail never offers an empty page.
    rail: [
      ...RAIL.filter(
        ([id]) => (id !== "radio" || radio.length > 0) && (id !== "playlists" || playlists !== undefined),
      ).map(([id, label, group]): MusicRailEntry => ({
        id,
        label,
        group,
        selected: id === railTab || (id === "playlists" && page === "playlists" && !activePlaylist),
      })),
      ...libraryRail(playlists, opened === collections?.all ? null : (activePlaylist ?? opened), openedId),
    ],
    stages: collections?.stages ?? [],
    shelves: collections ? buildMusicShelves(collections, playing, playlists, radio) : [],
    soundtrack: collections?.all ?? null,
    collection: opened,
    radio,
    ...(playlists === undefined ? {} : { playlists }),
    ...(activePlaylist === undefined
      ? {}
      : {
          activePlaylist,
          playlistAvailable: songs.filter(
            (song) => found(song.id) && !activePlaylist.songs.some((entry) => entry.id === song.id),
          ),
        }),
    ...(source.deletingPlaylist === undefined ? {} : { deletingPlaylist: source.deletingPlaylist }),
    back,
    nowPlaying:
      nowPlaying.workId && !songs.some((song) => song.id === nowPlaying.workId && song.unlockHint !== undefined)
        ? {
            title: nowPlaying.title,
            where: playing?.where ?? "",
            art: playing?.art ?? null,
            previewing: preview !== null && preview === nowPlaying.workId,
            channel: preview === null ? (nowPlaying.channelName ?? null) : null,
            progress,
            seconds,
          }
        : null,
    canStep: (source.queue?.filter(found).length ?? 0) > 1,
    radioNext: preview === null && Boolean(nowPlaying.channelId),
    start: playable[0] ? { id: playable[0], queue: playable } : null,
    songs,
    loading: library === null,
    playback: buildMusicPlaybackRows(source.settings),
  };
}
