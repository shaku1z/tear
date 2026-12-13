import { COSMETIC_CATALOG } from "../../gameplay/progression/cosmetic-catalog";
import { ownedSongs, songPrice } from "../../domain/music-ownership";
import { createMusicPlaylistController } from "./music-playlist-controller";
import type { ScreenAction } from "../../domain/screen-actions";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { createLiveScreenRenderers } from "../../presentation/screens/live-screen-renderers";
import type { AppScreen } from "../../domain/screen-catalog";
import { RenameController, type RenameSnapshot } from "./rename-controller";
import type { NameTarget } from "../../domain/display-names";
import { MUSIC_MODE_VALUES, type GameSettings, type SettingsController } from "./settings-controller";
import {
  buildSettingsSections,
  CREDITS_TAB,
  LICENCE_KEY_PREFIX,
  RESET_CANCEL_KEY,
  RESET_PROGRESS_KEY,
  rebindNote,
  rebindRowKey,
  type KeyboardRowsState,
} from "../../presentation/settings-snapshots";
import { isRebindableAction, type RebindableAction } from "../../domain/keyboard-remap";
import type { BrowserInput } from "../../input/browser-input-contracts";
import { resetProgress } from "../progress/progress-reset";
import { createResetProgressFlow } from "../progress/progress-reset-flow";
import { formatBuildLabel } from "../../platform/build-identity";
import { creditsFor } from "../../platform/credits";
import { createMusicSoundtrackController } from "./music-soundtrack-controller";
import { normalizeMusicSettingsTab } from "../../audio/music/settings";
import { getMusicLibrary } from "../../audio/music/library";
import { getNowPlaying } from "../../audio/music/now-playing";
import { getMusicPreview, getMusicQueue } from "../../audio/music/preview";
import { buildMusicScreenView } from "../../presentation/music-snapshots";
import { readSoundtrackPage } from "../../presentation/music-soundtrack-pages";

type Dependencies = Pick<
  GameRuntimeDependencies,
  "APP" | "CG" | "GFX" | "Input" | "META" | "PAD" | "PROFILE" | "Cloud" | "PwaUpdate" | "UI" | "build" | "privacy"
>;
type Renderers = ReturnType<typeof createLiveScreenRenderers>;

export interface SettingsRenameServices {
  readonly dependencies: Dependencies;
  readonly document: Document;
  readonly window: Window;
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly overscan: () => Readonly<{ x: number; y: number }>;
  readonly screen: () => AppScreen;
  readonly setScreen: (screen: AppScreen, context?: Readonly<{ returnTo: AppScreen }>) => void;
  readonly settingsController: SettingsController;
  readonly settings: GameSettings;
  readonly renderers: Renderers;
  readonly scroll: () => number;
  readonly setScroll: (value: number) => void;
  readonly stepTab: (tabs: readonly (readonly [string, string])[], current: string, changed: () => void) => string;
  readonly clamp: (value: number, minimum: number, maximum: number) => number;
  readonly installPrompt: Readonly<{ available: boolean; prompt(): void }>;
  readonly setCodexGuide: () => void;
}

export interface SettingsRenameAdapters {
  readonly renderSettings: () => void;
  readonly renderRename: () => void;
  readonly renderMusic: () => void;
  readonly selectSettingsTab: (id: string) => void;
  readonly selectMusicPage: (page: string) => void;
  readonly editPlaylist: (action: Extract<ScreenAction, { type: "music.editPlaylist" }>) => void;
  /** Open the full Now Playing view on a tab, or close it (null); the page under it is kept. */
  readonly openMusicPlayer: (tab: "next" | "layers" | "details" | null) => void;
  /** Set soundtrack behavior, saved like the Playback & mix row. */
  readonly chooseMusicBehavior: (value: string) => void;
  /** Set what plays in a place, or how, at once. */
  readonly setSoundtrack: (action: Extract<ScreenAction, { type: "music.soundtrackSet" }>) => void;
  readonly resetSoundtrack: (place: string | null) => void;
  readonly stepSetting: (key: string, direction: number) => void;
  readonly toggleSetting: (key: string) => void;
  readonly activateSetting: (key: string) => void;
  readonly beginRename: (firstRun: boolean, debugBypass?: boolean) => void;
  readonly beginNaming: (target: NameTarget) => void;
  readonly submitRename: () => void;
  readonly cancelRename: () => void;
  readonly renameSnapshot: () => RenameSnapshot;
  readonly renameActive: () => boolean;
  readonly renamePrompted: () => boolean;
  readonly markRenamePrompted: () => void;
}

export type RebindCapture =
  Readonly<{ kind: "none" }> | Readonly<{ kind: "cancel" }> | Readonly<{ kind: "key"; code: string }>;

/**
 * Takes this frame's input for a keyboard row that is waiting for a key, and consumes it
 * so the menu does not also act on it. Escape or any controller input cancels.
 */
export function captureRebindKey(input: Pick<BrowserInput, "mode" | "pressed" | "padBack" | "ui">): RebindCapture {
  const code = [...input.pressed][0];
  if (code === undefined && !input.padBack) return Object.freeze({ kind: "none" });
  input.pressed.clear();
  input.padBack = false;
  Object.assign(input.ui, { up: false, down: false, left: false, right: false, confirm: false, back: false });
  Object.assign(input.ui, { tabPrev: false, tabNext: false, pageUp: false, pageDown: false });
  if (code === undefined || code === "Escape" || input.mode !== "keyboard") return Object.freeze({ kind: "cancel" });
  return Object.freeze({ kind: "key", code });
}

const presetOrder = ["default", "standard", "tear", "classic", "split"] as const;
const settingsTabs = [
  ["general", "GENERAL"],
  ["controls", "CONTROLS"],
  ["audio", "AUDIO"],
  ["video", "VIDEO"],
  ["accessibility", "ACCESS"],
  [CREDITS_TAB, "CREDITS"],
] as const;

export function createLiveSettingsRenameAdaptersRuntime(services: SettingsRenameServices): SettingsRenameAdapters {
  const d = services.dependencies;
  let settingsTab = "general",
    maximumScroll = 0,
    musicPage = "home",
    musicOpenedFrom = "home",
    // The full Now Playing view, over whatever page is open (null: closed).
    musicPlayer: "next" | "layers" | "details" | null = null,
    musicPageScroll = 0,
    musicEditFrom = "soundtrack",
    musicEditScroll = 0;
  let keyboard: KeyboardRowsState = Object.freeze({ listening: null, note: null });
  const listenFor = (action: RebindableAction | null, note: KeyboardRowsState["note"] = null): void => {
    keyboard = Object.freeze({ listening: action, note });
  };
  const takeRebindKey = (): void => {
    const action = keyboard.listening;
    if (action === null) return;
    const capture = captureRebindKey(d.Input);
    if (capture.kind === "none") return;
    if (capture.kind === "cancel") {
      listenFor(null);
      return;
    }
    const outcome = services.settingsController.rebindKey(action, capture.code);
    const text = rebindNote(action, outcome, capture.code);
    listenFor(null, text === null ? null : { row: rebindRowKey(action), text });
  };
  const rename = new RenameController({
    document: services.document,
    canvas: services.canvas,
    logicalWidth: services.width,
    overscan: services.overscan,
    screen: services.screen,
    replayReturn: () => d.APP.replayReturn,
    setScreen: services.setScreen,
    input: d.Input,
    profile: d.PROFILE,
    cloud: d.Cloud,
  });
  const cycle = (key: string, values: readonly string[]): void => {
    services.settingsController.cycle(key, values);
  };
  const progressReset = createResetProgressFlow({
    now: () => services.window.performance.now(),
    reset: () =>
      resetProgress({
        store: d.CG.store,
        cloud: d.Cloud,
        profile: d.PROFILE,
        meta: d.META,
        now: () => Date.now(),
        writerId: () => (d.CG.live ? "crazygames" : "browser"),
      }),
    reload: () => {
      services.window.location.reload();
    },
  });
  const credits = creditsFor(d.build.target);
  /** A credit's licence text ships with the build; it opens as a page of its own. */
  const openLicenceText = (id: string): void => {
    const file = credits.flatMap((group) => group.credits).find((credit) => credit.id === id)?.licenceFile;
    if (file !== null && file !== undefined) services.window.open(file, "_blank", "noopener");
  };
  const activate = (key: string): void => {
    const rebind = key.startsWith("rebind:") ? key.slice("rebind:".length) : null;
    if (rebind !== null && isRebindableAction(rebind)) {
      listenFor(rebind);
      return;
    }
    listenFor(null);
    if (key === "resetKeys") {
      services.settingsController.resetKeys();
      listenFor(null, { row: key, text: "Every key is back to its default." });
    } else if (key === "gfx") cycle(key, ["auto", "high", "low"]);
    else if (key === "padPreset") cycle(key, presetOrder);
    else if (key === "tetherMode") cycle(key, ["hold", "toggle"]);
    else if (key === "vibration") {
      cycle(key, ["off", "low", "medium", "high"]);
      d.PAD.rumble(0.8, 160);
    } else if (key === "glyphStyle") cycle(key, ["auto", "playstation", "xbox", "generic"]);
    else if (key === "controls") cycle(key, ["auto", "touch", "desktop"]);
    else if (key === "touchAim") cycle(key, ["stick", "drag"]);
    else if (key === "musicMode") cycle(key, ["adaptive", "full", "calm", "dynamic"]);
    else if (key === "guide") services.setCodexGuide();
    else if (key === "install" && services.installPrompt.available) services.installPrompt.prompt();
    else if (key === "update") void d.PwaUpdate.apply();
    else if (key === "terms" && d.privacy.stance.termsUrl !== null)
      services.window.open(d.privacy.stance.termsUrl, "_blank", "noopener");
    else if (key === "privacy" && d.privacy.stance.privacyUrl !== null)
      services.window.open(d.privacy.stance.privacyUrl, "_blank", "noopener");
    else if (key.startsWith(LICENCE_KEY_PREFIX)) openLicenceText(key.slice(LICENCE_KEY_PREFIX.length));
    else if (key === RESET_PROGRESS_KEY) progressReset.press();
    else if (key === RESET_CANCEL_KEY) progressReset.cancel();
  };
  const renderSettings = (): void => {
    // Before the tab keys: a row waiting for a key takes Q and E too.
    takeRebindKey();
    settingsTab = services.stepTab(settingsTabs, settingsTab, () => {
      services.setScroll(0);
      maximumScroll = 0;
      listenFor(null);
    });
    const g = (index: number): string => d.PAD.glyph(index);
    const presetMeta = Object.freeze({
      default: {
        name: "DEFAULT",
        tag: "CURRENT",
        line: "Familiar, flexible, unchanged.",
        map: `${g(4)} Tether · ${g(5)}/${g(6)} Throw · ${g(7)} Dash`,
      },
      standard: {
        name: "STANDARD",
        tag: "RECOMMENDED",
        line: "Balanced shoulders, familiar backups.",
        map: `${g(4)} Jump · ${g(6)} Dash · ${g(5)} Throw · ${g(7)} Tether`,
      },
      tear: {
        name: "TEAR",
        tag: "EXPERT",
        line: "Pure twin-stick. No face-button actions.",
        map: `${g(4)} Jump · ${g(6)} Dash · ${g(5)} Throw · ${g(7)} Tether`,
      },
      classic: {
        name: "CLASSIC",
        tag: "FAMILIAR",
        line: "Traditional action-platformer feel.",
        map: `${g(0)} Jump · ${g(1)} Dash · ${g(6)} Tether`,
      },
      split: {
        name: "SPLIT",
        tag: "ERGONOMIC",
        line: "Blade utility moves to the left hand.",
        map: `${g(4)} Throw · ${g(6)} Tether · ${g(5)} Jump · ${g(7)} Dash`,
      },
    });
    const sections = buildSettingsSections(settingsTab, services.settings, {
      lowGraphics: d.GFX.low,
      touch: d.Input.touchActive(),
      installAvailable: services.installPrompt.available,
      update: d.PwaUpdate.snapshot(),
      buildLabel: formatBuildLabel(d.build),
      privacy: {
        privacyLink: d.privacy.stance.privacyUrl !== null,
        termsLink: d.privacy.stance.termsUrl !== null,
        note: d.privacy.stance.note,
        statistics: d.privacy.stance.sendsStatistics,
      },
      credits: credits.map((group) => ({
        label: group.label,
        entries: group.credits.map((credit) => ({
          id: credit.id,
          name: credit.name,
          note: [credit.use, credit.notice, credit.licence].filter((part) => part !== null).join(" · "),
          hasLicenceText: credit.licenceFile !== null,
        })),
      })),
      progressReset: progressReset.view(),
      presets: presetMeta,
      controllerGlyphs: [g(0), g(1), g(2), g(3)],
      keyboard,
    });
    const rowCount = sections.reduce((count, section) => count + section.rows.length, 0);
    // Matches the settings renderer: settingsRowH per row, 48 per section head, list from y=214 to the page footer (900 - 110 - 214 = 576 visible).
    maximumScroll = Math.max(0, rowCount * d.UI.t.metric.settingsRowH + sections.length * 48 - 576);
    services.setScroll(services.clamp(services.scroll(), 0, maximumScroll));
    services.renderers.settings({
      id: "settings",
      tab: settingsTab,
      resettable: settingsTab !== CREDITS_TAB,
      tabs: settingsTabs.map(([id, label]) => ({ id, label, selected: id === settingsTab })),
      sections,
      canScrollUp: services.scroll() > 0,
      canScrollDown: services.scroll() < maximumScroll,
    });
  };
  const renderRename = (): void => {
    rename.position();
    const snapshot = rename.snapshot();
    d.UI.ink = "#f1eff9";
    services.renderers.rename({
      id: "rename",
      value: snapshot.value,
      length: snapshot.value.length,
      maxLength: snapshot.maxLength,
      minLength: snapshot.minLength,
      subject: snapshot.subject,
      firstRun: snapshot.firstRun,
      ...(snapshot.error ? { message: snapshot.error } : {}),
    });
  };
  // A Soundtrack place or source page returns to the page it was opened from, at the scroll it was left at.
  const editing = (page: string): boolean => readSoundtrackPage(page) !== null;
  const selectMusicPage = (page: string): void => {
    if (page.startsWith("collection:") && !musicPage.startsWith("collection:") && !editing(musicPage))
      musicOpenedFrom = musicPage;
    const entering = editing(page) && !editing(musicPage),
      returning = editing(musicPage) && !editing(page) && page === musicEditFrom;
    if (entering) {
      musicEditFrom = musicPage;
      musicEditScroll = services.scroll();
    }
    if (page !== musicPage) {
      services.setScroll(returning ? musicEditScroll : 0);
      playlists.resetDelete();
      soundtrack.disarm();
    }
    musicPage = page;
    musicPlayer = null;
  };
  const soundtrack = createMusicSoundtrackController({
    read: () => services.settings,
    write: (change) => {
      services.settingsController.setMusic(change);
    },
  });
  const playlists = createMusicPlaylistController(
    d.PROFILE,
    (target) => {
      rename.beginNaming(target);
    },
    selectMusicPage,
    (id) => {
      soundtrack.forget(`playlist:${id}`);
    },
  );
  // The MUSIC screen measures and clamps its own scroll, at every density.
  const renderMusic = (): void => {
    services.renderers.music(
      buildMusicScreenView({
        settings: services.settings,
        library: getMusicLibrary(),
        nowPlaying: getNowPlaying(),
        preview: getMusicPreview(),
        page: musicPage,
        openedFrom: musicOpenedFrom,
        player: musicPlayer,
        resetArmed: soundtrack.armed(),
        editFrom: musicEditFrom,
        queue: getMusicQueue(),
        playlists: playlists.lists(),
        deletingPlaylist: playlists.deleting(),
        ownedSongs: ownedSongs(d.PROFILE.cosmetics()),
        songPrice: songPrice(COSMETIC_CATALOG),
        now: performance.now(),
      }),
    );
  };
  const adapters: SettingsRenameAdapters = {
    renderSettings,
    renderRename,
    renderMusic,
    selectSettingsTab: (id) => {
      settingsTab = normalizeMusicSettingsTab(id);
      services.setScroll(0);
      listenFor(null);
    },
    selectMusicPage,
    editPlaylist: playlists.edit,
    // The page's scroll is kept while Now Playing is open and given back when it closes.
    openMusicPlayer: (tab) => {
      if (musicPlayer === null && tab !== null) musicPageScroll = services.scroll();
      if (tab === null) {
        if (musicPlayer !== null) services.setScroll(musicPageScroll);
      } else if (tab !== musicPlayer) services.setScroll(0);
      musicPlayer = tab;
    },
    setSoundtrack: soundtrack.set,
    resetSoundtrack: soundtrack.reset,
    chooseMusicBehavior: (value) => {
      services.settingsController.choose("musicMode", value, MUSIC_MODE_VALUES);
    },
    stepSetting: (key, direction) => {
      services.settingsController.step(key, direction);
    },
    toggleSetting: (key) => {
      services.settingsController.toggle(key);
    },
    activateSetting: activate,
    beginRename: (firstRun, bypass) => {
      rename.begin(firstRun, bypass ?? false);
    },
    beginNaming: (target) => {
      rename.beginNaming(target);
    },
    submitRename: () => {
      rename.submit();
    },
    cancelRename: () => {
      rename.cancel();
    },
    renameSnapshot: () => rename.snapshot(),
    renameActive: () => rename.active,
    renamePrompted: () => rename.prompted,
    markRenamePrompted: () => {
      rename.markPrompted();
    },
  };
  return Object.freeze(adapters);
}
