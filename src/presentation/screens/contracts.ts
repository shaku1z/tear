import type { ScreenAction } from "../../domain/screen-actions";
import type { AppScreen } from "../../domain/screen-catalog";
import type { NameSubject } from "../../domain/display-names";
import type { TutorialSessionView } from "../../gameplay/training/tutorial-controller";
import type { ScreenUiPort } from "./screen-ui-port";
export type { ScreenAction } from "../../domain/screen-actions";
export type { ScreenUiPort, ScreenUiTokens } from "./screen-ui-port";
import type { ShardsView } from "./shard-contracts";
import type { BannerBand } from "../cosmetic-banner";

export interface ScreenControl {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly action: ScreenAction;
  readonly enabled?: boolean | undefined;
  readonly selected?: boolean | undefined;
  readonly ghost?: boolean | undefined;
  readonly chip?: boolean | undefined;
  readonly hero?: boolean | undefined;
  readonly glyph?: string | undefined;
  readonly dot?: string | undefined;
  readonly sub?: string | undefined;
  readonly accent?: string | undefined;
  readonly confirm?: boolean | undefined;
  /** The control the screen opens on, unless the player is returning to it. */
  readonly entryFocus?: boolean | undefined;
  readonly hiddenBox?: boolean | undefined;
  readonly size?: number | undefined;
  readonly pips?: Readonly<{ readonly n: number; readonly filled: number; readonly color: string }> | undefined;
}

export interface ScreenRenderContext {
  readonly canvas: CanvasRenderingContext2D;
  readonly ui: ScreenUiPort;
  readonly width: number;
  readonly height: number;
  readonly time: number;
  readonly enterAmount: number;
  /** Raw seconds since the screen was entered (drives staggered deal-in animations). */
  readonly enterSeconds: number;
  /** UI-frame delta seconds (drives hover-animation lerps). */
  readonly deltaSeconds: number;
  /** Logical-space pointer position for canvas hover states. */
  readonly mouse: Readonly<{ x: number; y: number }>;
  readonly scroll: number;
  readonly focus: number;
  readonly touch: boolean;
  readonly reducedMotion: boolean;
  /** Device pixels per logical unit this frame (the canvas backing scale): what image art picks its size by. */
  readonly pixelScale: number;
  /** True physical viewport expressed in logical coordinates, including aspect-ratio overscan. */
  readonly screenRectangle: Readonly<{ x: number; y: number; w: number; h: number }>;
  readonly safeInsets: Readonly<{ l: number; r: number; t: number; b: number }>;
  enqueue(control: ScreenControl): void;
  /** A phone composition owns its scroll extent: it writes back the clamped scroll it measured. */
  setScroll?(value: number): void;
  /** Whether an action's surface is available in this build (layout hint; unavailable controls are never enqueued). */
  available?(action: ScreenAction): boolean;
  renderPreview?(id: string, bounds: Readonly<{ x: number; y: number; w: number; h: number }>): void;
}

export interface ChoiceView {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly glyph?: string | undefined;
  readonly selected?: boolean | undefined;
  readonly enabled?: boolean | undefined;
  readonly accent?: string | undefined;
  readonly sub?: string | undefined;
  readonly detail?: string | undefined;
  readonly debug?: boolean | undefined;
}
export interface CardView extends ChoiceView {
  readonly category?: string;
  readonly badge?: string;
  readonly owned?: number;
  readonly level?: number;
  readonly maxLevel?: number;
  readonly cost?: string;
  readonly tier?: number;
  readonly tierCount?: number;
  readonly footer?: string;
  readonly progress?: number;
  readonly progressLabel?: string;
  readonly locked?: boolean;
  readonly rewardPrimary?: string;
  readonly rewardSecondary?: string;
  readonly rarity?: string;
  readonly previewId?: string;
  readonly shimmer?: number;
  readonly flash?: number;
  /** Bestiary detail (source drawBestiaryEntry): stat chips, kill history, rollable affixes. */
  readonly stats?: readonly Readonly<{ label: string; value: string }>[];
  readonly felled?: Readonly<{ label: string; color: string }>;
  readonly affixes?: readonly Readonly<{ id: string; color: string }>[];
  readonly variants?: string;
  readonly boss?: boolean;
}
export interface StatView {
  readonly label: string;
  readonly value: string;
  readonly detail?: string;
  readonly glyph?: string;
  readonly accent?: string;
}
export interface ReplayView {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly available?: boolean;
  /** The run has a replay file this device can save (a kept record). */
  readonly canDownload?: boolean;
  /** The run can be published to the feed. */
  readonly canShare?: boolean;
  readonly badge?: string;
  readonly timestamp?: string;
  readonly pinned?: boolean;
  readonly shared?: boolean;
  readonly local?: boolean;
  readonly rank?: number;
  readonly mine?: boolean;
  readonly wave?: string;
  readonly time?: string;
  readonly score?: string;
}
export interface ProgressView {
  readonly label: string;
  readonly current: number;
  readonly goal: number;
  readonly detail?: string;
  readonly done?: boolean;
  /** Section heading the row belongs to on the pause/defeat progress panel (source drawRunProgressPanel). */
  readonly kind?: "daily" | "achievement";
  readonly barColor?: string;
  readonly labelColor?: string;
}
export interface DailyChallengeView extends ProgressView {
  readonly reward: string;
}

/** The main menu. Drills are reached from PLAY's setup screen, not from the menu rail (owner, 2026-11-23). */
export interface MenuScreenView {
  readonly id: "menu";
  readonly playerName: string;
  readonly signedIn: boolean;
  readonly coins: number;
  readonly shards: number;
  readonly unlocked: number;
  readonly modeLabel: string;
  readonly difficultyLabel: string;
  readonly biome?: string;
  /** Replaces the PLAY sub-label (mode · difficulty), e.g. the first-run tutorial nudge. */
  readonly playSub?: string;
  /** Tutorial-first: PLAY starts the tutorial at its next lesson instead of opening run setup. */
  readonly playTutorial?: boolean;
  readonly pendingFinale?: boolean;
  readonly nowPlaying?: Readonly<{ label: string; detail: string }>;
}
export interface SetupScreenView {
  readonly practiceAvailable?: boolean;
  readonly id: "setup";
  readonly modes: readonly ChoiceView[];
  readonly difficulties: readonly ChoiceView[];
  readonly weapons: readonly ChoiceView[];
  readonly showDifficulty: boolean;
  readonly startSummary: string;
  /** Context glyph for START; empty unless a controller owns input. */
  readonly startGlyph: string;
  /** One line of plain first-run guidance shown near START. */
  readonly guidance?: string;
  readonly bestSummary?: string;
  readonly bountySummary?: string;
  readonly bossChoices?: readonly ChoiceView[];
  readonly bounties?: readonly Readonly<{ label: string; detail: string; done: boolean }>[];
  /** Co-op for the selected mode: how many players joined after the first, and whether joining is open. */
  readonly coop?: Readonly<{ joined: number; joining: boolean }>;
}
/** A player in an online room: their own pick, as the room last heard it. */
/** One seat of an online room. */
export interface MultiplayerPlayerView {
  /** Player 1 made the room and starts the run. */
  readonly host: boolean;
  /** This device's player. */
  readonly you: boolean;
  /** What the player brings, once their game has sent it; absent while the seat is empty. */
  readonly loadout?: Readonly<{
    name: string;
    /** The title cosmetic they wear, if any. */
    title?: string;
    /** The banner cosmetic they wear, if any, drawn as the Profile screen draws it. */
    banner?: Readonly<{ colors: readonly string[]; pattern: "flat" | "split" | "stripe" }>;
    weapon: string;
    weaponGlyph: string;
    /** Permanent shop ranks owned, out of every rank the shop sells. */
    ranks: number;
    totalRanks: number;
    cosmetics: number;
  }>;
}
/** Where the online room is: no room, opening one, waiting for the friend, or both players in. */
export type MultiplayerRoomPhase = "idle" | "connecting" | "waiting" | "ready";
export type OnlineRoomView = NonNullable<MultiplayerScreenView["online"]>;
export interface MultiplayerScreenView {
  readonly id: "multiplayer";
  /** The mode both kinds of multiplayer start: "ENDLESS". */
  readonly mode: string;
  /** The run both modes start: "ENDLESS · NORMAL · SWORD". */
  readonly runSummary: string;
  readonly local: Readonly<{ joined: number; joining: boolean }>;
  /** Absent when this build has no room relay. */
  readonly online?: Readonly<{
    phase: MultiplayerRoomPhase;
    /** The room code in groups of four, once a room exists. */
    readonly code?: string;
    /** True when this player made the room (they start the run). */
    readonly host: boolean;
    /** What this player last copied from the room, until the room changes. */
    readonly copied?: "link" | "code";
    /** Player 1 then player 2. */
    readonly players: readonly MultiplayerPlayerView[];
    /** The run's difficulty, which the host chose; absent until the host's game has sent it. */
    readonly difficulty?: string;
    /** Round trip and input delay once measured. */
    readonly connection?: Readonly<{ pingMs: number; delayTicks: number }>;
    /** What went wrong, or what the room is waiting for. */
    readonly message?: string;
    /** After a run, the teammate whose game is still on its results: the host's START waits for them. */
    readonly waitingFor?: string;
  }>;
}
export interface PlayingScreenView {
  readonly id: "playing";
}
export interface CodexAbilityView extends CardView {
  /** The complete catalogue copy in progression order, starting with the base effect. */
  readonly effects: readonly string[];
}

export interface CodexScreenView {
  readonly id: "codex";
  readonly tab: string;
  readonly tabs: readonly ChoiceView[];
  readonly filter?: string;
  readonly sort?: string;
  readonly filters?: readonly ChoiceView[];
  readonly cards: readonly CardView[];
  readonly ability?: CodexAbilityView;
  readonly creature?: CardView;
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
  /** The STORY tab: the Adventure's lore pages in reading order. */
  readonly story?: readonly Readonly<{ chapter: string; label: string; text: string; color: string }>[];
  readonly guide?: {
    readonly controls: readonly { readonly keys: readonly string[]; readonly description: string }[];
    readonly controller: readonly string[];
    readonly tricks: readonly {
      readonly glyph: string;
      readonly name: string;
      readonly points: number;
      readonly description: string;
    }[];
    readonly ladder: readonly { readonly name: string; readonly multiplier: number; readonly fraction: number }[];
    readonly variety: string;
  };
}
export interface ShopBrowseSelection {
  readonly category: string;
  readonly item: string | null;
}
export interface ShopBrowserView {
  readonly selection: ShopBrowseSelection;
  readonly categories: readonly (ChoiceView & { readonly count?: number })[];
  readonly upgrades: readonly ShopUpgradeView[];
  /** The actual balance, never the animated display number. */
  readonly realCoins: number;
  readonly listHeight: number;
}
export interface ShopUpgradeView extends CardView {
  readonly category?: string;
  readonly summary?: string;
  readonly effectDescription?: string;
  readonly currentEffect?: string;
  readonly nextEffect?: string;
  readonly costCoins?: number;
}
export interface ShopScreenView {
  readonly tab: string;
  readonly tabs: readonly ChoiceView[];
  readonly shards?: ShardsView;
  readonly browser?: ShopBrowserView;
  readonly onboarding?: string;
  readonly id: "shop";
  readonly coins: number;
  readonly ownedLevels: number;
  readonly totalLevels: number;
  readonly lifetimeEarned: number;
  readonly sections: readonly {
    readonly id?: string;
    readonly label: string;
    readonly items: readonly ShopUpgradeView[];
  }[];
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
}
export interface ProfileScreenView {
  readonly id: "profile";
  readonly tab: string;
  readonly tabs: readonly ChoiceView[];
  readonly name: string;
  readonly signedIn: boolean;
  readonly cloudStatus?: string;
  readonly stats: readonly StatView[];
  readonly message?: string;
  readonly replays?: readonly ReplayView[];
  /** REPLAYS only: set while the replays are being read, or when they could not be. */
  readonly replayList?: "opening" | "failed";
  /** REPLAYS only: the list filters (ALL, BESTS, PINNED), the chosen one selected. */
  readonly replayFilters?: readonly ChoiceView[];
  /** REPLAYS only: this browser can read a replay file. */
  readonly canImport?: boolean;
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
  readonly passport?: {
    readonly coins: number;
    readonly shards: number;
    readonly achievements: string;
    readonly renameLabel?: string;
    readonly canRename: boolean;
    readonly canSignIn: boolean;
    readonly canSignOut: boolean;
    readonly signInLabel?: string;
    readonly showcases: readonly { readonly glyph: string; readonly color: string }[];
    /** What the player wears on the passport; a part that is absent draws today's passport. */
    readonly look?: { readonly title?: string; readonly banner?: BannerBand };
  };
  readonly finest?: { readonly headline: string; readonly detail: string };
  readonly records?: readonly {
    readonly mode: string;
    readonly difficulty: string;
    readonly wave: string;
    readonly time: string;
    readonly score: string;
    readonly accent?: string;
  }[];
  readonly journey?: { readonly biomes: readonly ChoiceView[]; readonly bosses: readonly ChoiceView[] };
  readonly emptyMessage?: string;
}
export interface AchievementsScreenView {
  readonly id: "achievements";
  readonly category: string;
  readonly categories: readonly ChoiceView[];
  readonly unlocked: number;
  readonly total: number;
  readonly cards: readonly CardView[];
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
  readonly shards?: number;
  readonly resetsIn?: string;
  readonly dailies?: readonly DailyChallengeView[];
  readonly nextUp?: string;
}
export interface LeaderboardsScreenView {
  readonly id: "leaderboards";
  readonly tab: string;
  readonly tabs: readonly ChoiceView[];
  /** The board picker (each mode's score board, and one-mode boards such as the Gauntlet's fastest clear). */
  readonly boards?: readonly ChoiceView[];
  /** The ranked table's column headings; the last column holds what the board ranks. */
  readonly headings?: Readonly<{ count: string; time: string; score: string }>;
  readonly rows: readonly ReplayView[];
  readonly message?: string;
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
  readonly difficulties?: readonly ChoiceView[];
  readonly podium?: readonly {
    readonly rank: number;
    readonly name: string;
    readonly detail: string;
    readonly color: string;
    readonly mine?: boolean;
    readonly replayId?: string;
  }[];
  readonly ownRank?: string;
  readonly signInRequired?: boolean;
  /** Distinct designed states: account needed, loading, unreachable, nothing recorded yet, or rows to show. */
  readonly status?: "signin" | "loading" | "offline" | "empty" | "ready";
}
export interface ReplayChapterView {
  readonly fraction: number;
  readonly boss: boolean;
}
export interface ReplayScreenView {
  readonly id: "replay";
  readonly title: string;
  readonly detail: string;
  readonly paused: boolean;
  readonly speed: number;
  readonly elapsed: string;
  readonly duration: string;
  readonly progress: number;
  readonly stage?: string;
  readonly score?: string;
  readonly chapters?: readonly ReplayChapterView[];
  readonly wave?: number;
  readonly infoVisible?: boolean;
  readonly infoRows?: readonly StatView[];
  readonly loadout?: readonly CardView[];
  /** The loadout list's heading and what it says when the list is empty; the run's final loadout when absent. */
  readonly loadoutHeading?: Readonly<{ title: string; empty: string }>;
  /** A kept run, re-simulated on the replay screen: PRACTICE and, in engineering builds, the replay editor. */
  readonly keptRun?: boolean;
  /** Practice starts from the shown moment while it is gameplay (not a scene or a boss's arrival). */
  readonly practiceAvailable?: boolean;
  /** RACE plays a live run against this one on its seed; false for a run that cannot be raced (co-op). */
  readonly raceAvailable?: boolean;
  readonly notice?: string;
  readonly worldVisible?: boolean;
  readonly clipExport?: Readonly<{
    available: boolean;
    status: string;
    markIn: number | undefined;
    thumbnail: string | undefined;
    duration: number | undefined;
  }>;
  /** The replay editor's cut list; encoding stays in the app adapter. */
  readonly cutList?: Readonly<{
    readonly available: boolean;
    readonly sourceReplayId?: string;
    readonly sourceRootHash?: string;
    readonly fromTick?: number;
    readonly toTick?: number;
    readonly cutListHash?: string;
    readonly unavailable?: string;
    readonly clipCount?: number;
  }>;
}
export interface SettingRowView {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** `info` is a read-only fact (the build, for example): drawn as a label and a value, with no control. */
  readonly kind: "stepper" | "toggle" | "cycle" | "info";
  readonly on?: boolean;
  readonly enabled?: boolean;
  readonly note?: string;
  /** A stepper's companion mute switch (toggled through settings.toggle with this key). */
  readonly muteKey?: string;
  readonly muted?: boolean;
}
export interface SettingsScreenView {
  readonly id: "settings";
  readonly tab: string;
  /** False on a read-only tab (Credits): RESET DEFAULTS is not drawn there. */
  readonly resettable: boolean;
  readonly tabs: readonly ChoiceView[];
  readonly sections: readonly { readonly label: string; readonly rows: readonly SettingRowView[] }[];
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
}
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
  /** It is the player's music pick, so it plays in menus and runs. */
  readonly picked: boolean;
}
/** Home (shelves), the Radio, a collection's page (Songs is the whole soundtrack's) or the playback settings. */
export type MusicPage = "home" | "radio" | "collection" | "settings" | "playlists";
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
/**
 * The full Now Playing view, opened from the mini-player over whatever page is open. Everything in it is
 * read from what plays: the queue ▶▶ walks or the Radio's round, the cue's layers as the engine mixes them
 * at its current tier (planned levels in dB, never a measured signal), and the catalog's facts.
 */
export interface MusicPlayerView {
  readonly tab: MusicPlayerTab;
  /** The songs to come, found ones only, in order; empty when nothing is queued. */
  readonly upNext: readonly MusicSongView[];
  /** Where they come from: "Radio · Late Night", "This queue", or "" when empty. */
  readonly upNextFrom: string;
  /** Soundtrack behavior: the saved setting, each value with what it does. */
  readonly behaviors: readonly Readonly<{ value: string; label: string; note: string; selected: boolean }>[];
  /** The engine's intensity tier now (0..4) and the names of all five; null when the cue has no layers. */
  readonly tier: Readonly<{ index: number; names: readonly string[] }> | null;
  /** The cue's layers: its role, what it holds and its level at this tier (null: silent at this tier). */
  readonly layers: readonly Readonly<{ role: string; holds: string; db: number | null }>[];
  /** Catalog facts for the song, label and value, only those the catalog states. */
  readonly details: readonly Readonly<{ label: string; value: string }>[];
}
export interface MusicScreenView {
  readonly id: "music";
  /** The full Now Playing view when it is open; the page under it stays as it was. */
  readonly player: MusicPlayerView | null;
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
export interface RenameScreenView {
  readonly id: "rename";
  readonly value: string;
  readonly length: number;
  readonly maxLength: number;
  readonly firstRun: boolean;
  readonly message?: string;
  readonly minLength?: number;
  /** Whose name this sets; the player's when absent. */
  readonly subject?: NameSubject;
}
export interface DraftCardView extends CardView {
  readonly tier?: number;
  readonly nextTier?: number;
  readonly badgeColor?: string;
}
export interface DraftScreenView {
  /** In a team, the player choosing now, counting from 1; absent for one player. */
  readonly player?: number;
  /** Online, the whole seconds left before a card is taken for the player; absent when there is no limit. */
  readonly timer?: number;
  readonly onboarding?: string;
  readonly id: "draft";
  readonly wave: number;
  readonly cards: readonly DraftCardView[];
  readonly rerolls: number;
}
export interface ReserveScreenView {
  /** In a team, the player choosing now, counting from 1; absent for one player. */
  readonly player?: number;
  /** Online, the whole seconds left before a card is taken for the player; absent when there is no limit. */
  readonly timer?: number;
  readonly id: "reserve";
  readonly cards: readonly DraftCardView[];
}
export interface TierUpScreenView {
  /** In a team, the player choosing now, counting from 1; absent for one player. */
  readonly player?: number;
  /** Online, the whole seconds left before a card is taken for the player; absent when there is no limit. */
  readonly timer?: number;
  readonly id: "tierup";
  readonly cards: readonly DraftCardView[];
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
}
export interface PausedScreenView {
  readonly tutorial?: TutorialSessionView;
  /** A paused Playground run: the pause offers the Playground menu. */
  readonly playground?: boolean;
  /**
   * A shared online run: the teammate's game holds while this one is paused, and says so. RESTART restarts it on
   * both games when the room can (`restart`); a room that cannot offers none, since one device cannot restart it.
   */
  readonly online?: Readonly<{ teammate: string; restart: boolean }>;
  readonly id: "paused";
  readonly runSummary?: string;
  readonly abilities: readonly CardView[];
  readonly progress: readonly ProgressView[];
}
export interface ConfirmQuitScreenView {
  readonly id: "confirmquit";
  readonly practice?: boolean;
  /** Leaving the tutorial: a course in progress keeps its finished lessons; drills keep nothing to lose. */
  readonly tutorial?: "course" | "drills";
}
export interface ContinueScreenView {
  readonly id: "continue";
  readonly seconds: number;
  readonly requesting: boolean;
}
export interface ResultLogView {
  readonly wave: string;
  readonly time: string;
  readonly kills: number;
  readonly peak: string;
  readonly peakColor?: string;
  readonly died?: boolean;
}
export interface GameoverScreenView {
  readonly id: "gameover";
  readonly summary: string;
  readonly isNew: boolean;
  readonly best?: string;
  readonly earned: number;
  readonly coins: number;
  readonly replayAvailable: boolean;
  /** The run scored: rewards get the celebration styling (a 0-point run keeps its coins quietly). */
  readonly celebrate: boolean;
  readonly abilities: readonly CardView[];
  readonly progress: readonly ProgressView[];
  readonly log: readonly ResultLogView[];
  /** In a race: the racer's totals beside the raced replay's. */
  readonly race?: string;
  /**
   * A shared online run whose room can carry another: RETRY starts one with the same settings once both players
   * are ready, and LOBBY returns to the room.
   */
  readonly online?: OnlineNextView;
}
/** What each player of an online room chose after the run, and who starts the next one. */
export type OnlineNextView = Readonly<{
  teammate: string;
  /** This player made the room: their game starts the next run. */
  host: boolean;
  own?: "retry" | "lobby";
  teammateChoice?: "retry" | "lobby";
}>;
export interface WinScreenView {
  readonly id: "win";
  readonly campaign: boolean;
  /** A mode's own title and first line ("GAUNTLET CLEARED"); the generic VICTORY otherwise. */
  readonly title?: string;
  readonly headline?: string;
  readonly score: number;
  readonly time: string;
  readonly isNew: boolean;
  readonly earned: number;
  readonly coins: number;
  readonly difficulty?: string;
  readonly log: readonly ResultLogView[];
  /** In a race: the racer's totals beside the raced replay's. A race earns no reward, so it replaces that line. */
  readonly race?: string;
}
export interface PlaygroundScreenView {
  readonly id: "pgmenu" | "pglab";
  readonly title: string;
  readonly subtitle?: string;
  /** The tabs of the Playground menu (SPAWN … ABILITIES); the selected one is on screen. */
  readonly tabs?: readonly ChoiceView[];
  readonly sections: readonly { readonly label: string; readonly choices: readonly ChoiceView[] }[];
  readonly canScrollUp?: boolean;
  readonly canScrollDown?: boolean;
}
export type ScreenView =
  | MenuScreenView
  | SetupScreenView
  | MultiplayerScreenView
  | PlayingScreenView
  | CodexScreenView
  | ShopScreenView
  | ProfileScreenView
  | AchievementsScreenView
  | LeaderboardsScreenView
  | ReplayScreenView
  | SettingsScreenView
  | MusicScreenView
  | RenameScreenView
  | DraftScreenView
  | ReserveScreenView
  | TierUpScreenView
  | PausedScreenView
  | ConfirmQuitScreenView
  | ContinueScreenView
  | GameoverScreenView
  | WinScreenView
  | PlaygroundScreenView;

export type ScreenViewById<Id extends AppScreen, View = ScreenView> =
  View extends Readonly<{ id: infer ViewId }> ? (Id extends ViewId ? View : never) : never;
export type ScreenRenderer<Id extends AppScreen> = (view: ScreenViewById<Id>) => void;
export type ScreenRendererTable = { readonly [Id in AppScreen]: ScreenRenderer<Id> };
