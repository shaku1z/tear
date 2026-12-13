import type { ScreenAction } from "../../domain/screen-actions";
import type { ChoiceView, SettingRowView } from "./contracts";

/**
 * The view contracts of the MUSIC screen: songs, collections, the Radio, playlists, Now Playing and the
 * soundtrack. Kept apart from the other screen contracts so the screen's shape has one home.
 */

/**
 * How a song or collection is pictured: one hue per band (a single stage is one band; a mixed
 * collection splits into up to four) and one glyph, and, where its stages have paintings, `art`
 * (up to four stage ids), drawn instead of the bands once loaded. Null draws the default.
 */
export type MusicCoverView = Readonly<{
  hues: readonly string[];
  glyph: string;
  art?: readonly string[];
  locked?: boolean;
}> | null;
/** One song wherever the MUSIC screen shows it: a track row, a shelf row or the transport. */
export interface MusicSongView {
  readonly unlockHint?: string;
  readonly id: string;
  readonly number: number;
  readonly title: string;
  /** For example "The Grounds", "Boss · Echo" or "Menu"; empty when no route plays it. */
  readonly where: string;
  readonly art: MusicCoverView;
  readonly stageId?: string;
  /** Length of one loop of the song, in seconds; null before the music index has loaded. */
  readonly seconds: number | null;
  readonly previewing: boolean;
  readonly playing: boolean;
}
/** A set of songs with a page of its own: the whole soundtrack, one stage, the boss themes. */
export interface MusicCollectionView {
  readonly id: string;
  readonly title: string;
  /** Small line above the title: "Stage", "Soundtrack", "Collection". */
  readonly kicker: string;
  readonly cover: MusicCoverView;
  readonly songs: readonly MusicSongView[];
  /** Sum of the songs' loop lengths. */
  readonly seconds: number;
}
/**
 * One of Home's two featured cards: a collection (the stage of what is playing, else the stage the player
 * has found most of) or a Radio channel. Both are real catalog entries, pictured by their own cover.
 */
export type MusicFeatureView =
  | Readonly<{ kind: "collection"; kicker: string; collection: MusicCollectionView; line: string }>
  | Readonly<{ kind: "channel"; kicker: string; channel: MusicChannelView }>;
/** One Home shelf. Three layouts only; a new shelf is data. */
export type MusicShelfView =
  | Readonly<{ layout: "features"; features: readonly MusicFeatureView[] }>
  | Readonly<{ layout: "tiles"; heading: string; collections: readonly MusicCollectionView[]; open?: string }>
  | Readonly<{ layout: "rows"; heading: string; open: string; songs: readonly MusicSongView[] }>;
/** One Radio channel the player can tune to: a catalog rule over the songs they have found. */
export interface MusicChannelView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** How many of its songs the player has found (never 0: an empty channel is not shown). */
  readonly songs: number;
  /** The found songs it holds, in channel order: what Listen previews. */
  readonly queue: readonly string[];
  readonly cover: MusicCoverView;
  /** It plays somewhere in Tear: as the default source or as a place's own. */
  readonly picked: boolean;
}
/** Home (shelves), the Radio, a collection's page (Songs is the whole soundtrack's) or the playback settings. */
export type MusicPage = "home" | "radio" | "collection" | "settings" | "playlists" | "soundtrack";
/** A player's playlist is a collection like a stage (id `playlist:<playlistId>`, kicker "Playlist"). */
export interface MusicPlaylistView extends MusicCollectionView {
  readonly playlistId: string;
}
/**
 * One rail line. `browse` are the pages (the phone's chip strip shows these and `game`), `game` the
 * player's own settings, `library` their playlists and the collection open now; `action` when it is not
 * a page of its own (New playlist).
 */
export interface MusicRailEntry extends ChoiceView {
  readonly group: "browse" | "game" | "library";
  readonly cover?: MusicCoverView;
  readonly action?: ScreenAction;
}
export type MusicPlayerTab = "next" | "layers" | "details";
/** Now Playing, read from what plays: the queue, the cue's layers at the engine's tier, the catalog. */
export interface MusicPlayerView {
  readonly tab: MusicPlayerTab;
  /** Found songs to come, in order. */
  readonly upNext: readonly MusicSongView[];
  /** "Radio · Calm", "This queue" or "". */
  readonly upNextFrom: string;
  readonly behaviors: readonly Readonly<{ value: string; label: string; note: string; selected: boolean }>[];
  /** The tier now (0..4) and the five names; null for a cue without layers. */
  readonly tier: Readonly<{ index: number; names: readonly string[] }> | null;
  /** Planned level in dB at this tier; null when silent. */
  readonly layers: readonly Readonly<{ role: string; holds: string; db: number | null }>[];
  readonly details: readonly Readonly<{ label: string; value: string }>[];
}
/** One place on the Soundtrack page: what plays there and how, its own choice or the default's. */
export interface MusicPlaceView {
  /** `menu` or a stage's place id ("the-grounds"). */
  readonly place: string;
  readonly name: string;
  readonly cover: MusicCoverView;
  /** It sets its own source or behavior. */
  readonly custom: boolean;
  /** "Your pick", "Same as default", or why its choice is not heard yet. */
  readonly status: string;
  /** "Fillet", "Original soundtrack", "My Mix", "Calm · Radio". */
  readonly source: string;
  /** "Full", or "Adaptive · default" where it inherits. */
  readonly behavior: string;
  /** Opens the place's own page. */
  readonly open: ScreenAction;
}
/** The Soundtrack page: the default source, then each place. */
export interface MusicSoundtrackView {
  readonly defaultSource: string;
  readonly defaultBehavior: string;
  readonly openDefault: ScreenAction;
  readonly places: readonly MusicPlaceView[];
  /** Places with a choice of their own: what Reset all would return. */
  readonly customCount: number;
  /** Reset all was pressed once: the next press resets. */
  readonly resetArmed: boolean;
}
/** A source a place's page lists: a tap plays it there. */
export interface MusicSourceOption {
  readonly name: string;
  /** What it is or where it comes from: "Playlist · 12 songs", "The Verdant Sanctum". */
  readonly note: string;
  readonly cover: MusicCoverView;
  readonly selected: boolean;
  readonly action: ScreenAction;
  /** "⬡ 150": a song the player does not own yet; the row opens it in the Shop. */
  readonly price?: string;
}
/** A place's own page: how its music plays and what plays; a tap sets either, at once. */
export interface MusicPlacePageView {
  readonly name: string;
  readonly cover: MusicCoverView;
  /** "Your pick: Spring · Full", "Same as default: Original soundtrack · Adaptive". */
  readonly summary: string;
  readonly behaviors: readonly Readonly<{ label: string; selected: boolean; action: ScreenAction }>[];
  readonly groups: readonly Readonly<{ label: string; options: readonly MusicSourceOption[] }>[];
  /** Hear what plays there now in the player; null when nothing found can stand for it. */
  readonly listen: ScreenAction | null;
  /** Back to the default; null for the default itself and for a place already on it. */
  readonly reset: ScreenAction | null;
  /** "4 songs not found yet join this list as you find them."; empty when every song is found. */
  readonly locked: string;
}
/** A source's page: the default and every place, ticked where it plays; a tap ticks or unticks, at once. */
export interface MusicSourcePageView {
  readonly name: string;
  /** "Song", "Playlist", "Radio". */
  readonly kind: string;
  readonly cover: MusicCoverView;
  readonly listen: ScreenAction | null;
  readonly places: readonly Readonly<{
    name: string;
    cover: MusicCoverView;
    on: boolean;
    /** "Plays here", or what plays there now. */
    note: string;
    action: ScreenAction;
    /** "⬡ 150": the song must be bought to play in this place; the row opens it in the Shop. */
    price?: string;
  }>[];
  /** For a song the player does not own: that a place needs it bought, and its price. */
  readonly buy?: string;
}
export interface MusicScreenView {
  readonly id: "music";
  /** Now Playing while open, over the page. */
  readonly player: MusicPlayerView | null;
  /** The Soundtrack page's rows; null on the other pages. */
  readonly places: MusicSoundtrackView | null;
  /** A place's own page, under Soundtrack; null elsewhere. */
  readonly placePage: MusicPlacePageView | null;
  /** A source's page (where a song, playlist or channel plays), under Soundtrack; null elsewhere. */
  readonly sourcePage: MusicSourcePageView | null;
  /** The saved values of every source that plays somewhere in Tear (the default included). */
  readonly inSoundtrack: readonly string[];
  readonly page: MusicPage;
  readonly title: string;
  /** Rail (desktop) or chip strip (phone): Home · Radio · Songs · Settings, the current one selected; Radio only when a channel can be tuned to. */
  readonly rail: readonly MusicRailEntry[];
  /** The stage collections, in campaign order, for the rail's Stages list. */
  readonly stages: readonly MusicCollectionView[];
  readonly shelves: readonly MusicShelfView[];
  /** The whole soundtrack, for Home's last row; null while loading. */
  readonly soundtrack: MusicCollectionView | null;
  /** The open collection on a collection page. */
  readonly collection: MusicCollectionView | null;
  /** The channels the player can tune to, for the Radio page. */
  readonly radio: readonly MusicChannelView[];
  readonly playlists?: readonly MusicPlaylistView[];
  readonly activePlaylist?: MusicPlaylistView;
  readonly playlistAvailable?: readonly MusicSongView[];
  readonly deletingPlaylist?: string;
  /** Where BACK (and controller B) goes: up one level, then out to the menu. */
  readonly back: ScreenAction;
  /** What is sounding now, for the transport; null before anything has played. */
  readonly nowPlaying: Readonly<{
    title: string;
    where: string;
    art: MusicCoverView;
    previewing: boolean;
    /** The Radio channel it is playing on, by name; null off the Radio. */
    channel: string | null;
    /** Position in the loop, 0..1; null when unknown. */
    progress: number | null;
    /** Length of one loop in seconds; null when unknown. */
    seconds: number | null;
  }> | null;
  /** ◀◀/▶▶ step through the queue the preview started from. */
  readonly canStep: boolean;
  /** ▶▶ moves the Radio channel on to its next song (on a channel, with no preview over it). */
  readonly radioNext: boolean;
  /** The first song of the soundtrack, which ▶ plays when nothing is playing. */
  readonly start: Readonly<{ id: string; queue: readonly string[] }> | null;
  /** Every catalogued song in catalog order; empty while the music index is still loading. */
  readonly songs: readonly MusicSongView[];
  readonly loading: boolean;
  /** Menu music and soundtrack behavior, activated through `settings.activate`. */
  readonly playback: readonly SettingRowView[];
}
