import type { ScreenAction } from "../../domain/screen-actions";
import type { AppScreen } from "../../domain/screen-catalog";
import type { NameSubject } from "../../domain/display-names";
import type { TutorialSessionView } from "../../gameplay/training/tutorial-controller";
import type { ScreenUiPort } from "./screen-ui-port";
export type { ScreenAction } from "../../domain/screen-actions";
export type { ScreenUiPort, ScreenUiTokens } from "./screen-ui-port";
import type { ShardsView } from "./shard-contracts";
import type { BannerBand } from "../cosmetic-banner";
import type { MusicScreenView } from "./music-contracts";
export type {
  MusicCoverView,
  MusicSongView,
  MusicCollectionView,
  MusicFeatureView,
  MusicShelfView,
  MusicChannelView,
  MusicPage,
  MusicPlaylistView,
  MusicRailEntry,
  MusicPlayerTab,
  MusicPlayerView,
  MusicPlaceView,
  MusicSoundtrackView,
  MusicPlacePageView,
  MusicSourceOption,
  MusicSourcePageView,
  MusicScreenView,
} from "./music-contracts";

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
  /** The rarity's colour, locked or not (`accent` is muted while locked). */
  readonly rarityColor?: string;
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
  /** The run's colour: its difficulty's, washing its preview. */
  readonly accent?: string;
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
  /** The profile card: balances, achievements, showcase seals, account actions and what the player wears. */
  readonly card?: {
    readonly coins: number;
    readonly shards: number;
    readonly achievements: string;
    readonly renameLabel?: string;
    readonly canRename: boolean;
    readonly canSignIn: boolean;
    readonly canSignOut: boolean;
    readonly signInLabel?: string;
    readonly showcases: readonly { readonly glyph: string; readonly color: string }[];
    /** What the player wears on the card; a part that is absent draws the plain card. */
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
