import { practiceBossCatalog } from "../../src/gameplay/training/practice-boss-catalog";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { createUi } from "../../src/presentation/ui";
import type { ScreenControl, ScreenRenderContext, ScreenUiPort } from "../../src/presentation/screens";
import type { OnlineNextView, ProfileScreenView } from "../../src/presentation/screens/contracts";
import { createScreenRenderers } from "../../src/presentation/screens";
import { buildMusicScreenView } from "../../src/presentation/music-snapshots";
import { validateMusicRoutingManifest } from "../../src/audio/music/music-routing-validate";
import { parseMusicCatalog } from "../../src/audio/music/catalog";
import { buildMusicLibrary, publishMusicLibrary } from "../../src/audio/music/library";
import { setMusicProgressFacts } from "../../src/audio/music/music-source";
import { progressFacts } from "../../src/domain/progress-facts";
import { TEST_CHANNELS, index as musicIndex } from "./music-backend-harness";
import {
  buildBestiaryView,
  buildCodexAbilityCards,
  buildCodexScreenSnapshot,
  CODEX_TABS,
} from "../../src/presentation/codex-snapshots";
import { UPGRADES } from "../../src/gameplay/upgrades";
import { buildShopSnapshot, SHOP_LIST_TOP } from "../../src/presentation/shop-snapshot";
import { shopBrowserLayout } from "../../src/presentation/shop-layout";
import { DESKTOP } from "../../src/presentation/screens/codex-shop-metrics";
import { A11Y, CONFIG, GFX, THEME } from "../../src/config/game-config";
import { TutorialController } from "../../src/gameplay/training/tutorial-controller";
import { AppStateController } from "../../src/app/interface/app-state-controller";
import {
  createLiveScreenActionBindings,
  type ScreenActionBindingPorts,
} from "../../src/app/interface/screen-action-bindings";
import { createSurfaceAvailability } from "../../src/domain/surface-availability";
import type { AppScreen } from "../../src/domain/screen-catalog";
import {
  campaignDraftGuidance,
  createLiveRunScreenAdapters,
  type RunScreenServices,
  type RunScreenState,
} from "../../src/app/run/run-screen-adapters";
import { backControl, tabs, verticalMenu } from "../../src/presentation/screens/screen-primitives";
import { keyboardLabel } from "../../src/domain/keyboard-bindings";
import { REPLAY_ROW_ACTIONS } from "../../src/presentation/screens/profile-sheet-pages";
import { COSMETIC_CATALOG } from "../../src/gameplay/progression/cosmetic-catalog";
import { drawCosmeticPreview } from "../../src/presentation/screens/cosmetic-preview";
import type { ShardCardView } from "../../src/presentation/screens/shard-contracts";
import { createShopCombatPreview } from "../../src/app/run/shop-combat-preview";
import type { GameRuntimeDependencies } from "../../src/app/shell/game-runtime-dependencies";

class TestUi implements ScreenUiPort {
  readonly ink = "#000";
  readonly density = { touch: false, compact: false };
  readonly t = {
    type: {
      wordmark: 80,
      display: 52,
      h1: 40,
      h2: 30,
      title: 24,
      lead: 20,
      body: 16,
      label: 15,
      caption: 14,
      micro: 13,
    },
    font: {
      brand: "'Courier New', monospace",
      display: "sans-serif",
      body: "monospace",
      displayWeight: 600,
      bodyWeight: 400,
      bodyMediumWeight: 500,
      sans: "sans-serif",
    },
    alpha: { full: 1, soft: 0.78, muted: 0.66, faint: 0.52, rail: 0.9, railMid: 0.6, sheet: 0.96 },
    color: {
      accent: "#13c4d6",
      muted: "#62646f",
      danger: "#e23b3b",
      paper: "#fff",
      rail: "#06070c",
      railInk: "#f1eff9",
      unique: "#13c4d6",
    },
    metric: {
      btnH: 48,
      btnW: 300,
      panelPad: 14,
      btnGap: 12,
      pageTitleY: 92,
      pageBodyTop: 156,
      backW: 220,
      settingsRowH: 58,
      settingsControlW: 252,
      settingsControlH: 42,
      settingsStepperW: 54,
      minTarget: 32,
      listRowH: 46,
      railFadeW: 800,
      railFadeMid: 0.56,
    },
    space: { xs: 6, sm: 10, md: 16, lg: 24, xl: 40 },
  };
  pointIn(rect: Readonly<{ x: number; y: number; w: number; h: number }>, x: number, y: number): boolean {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }
  sheetRect(): Readonly<{ x: number; y: number; w: number; h: number }> {
    return { x: 180, y: 44, w: 1240, h: 820 };
  }
  sheetMarks(): void {
    // The marks draw nothing a renderer test reads.
  }
  sheetFooter(): Readonly<{ y: number; h: number; backX: number }> {
    return { y: 44 + 820 - 48 - 12, h: 48, backX: 690 };
  }
  readable(color: string): string {
    return color;
  }
  textBox(...values: Parameters<ScreenUiPort["textBox"]>): ReturnType<ScreenUiPort["textBox"]> {
    const size = values[5]?.size ?? 16,
      lineHeight = values[5]?.lineHeight ?? Math.round(size * 1.5);
    return {
      size,
      lines: [values[1]],
      truncated: false,
      overflow: false,
      height: lineHeight,
      lastBaseline: values[3],
      lineHeight,
    };
  }
  fitText(...values: Parameters<ScreenUiPort["fitText"]>): ReturnType<ScreenUiPort["fitText"]> {
    return { size: values[3].size, lines: [values[1]], truncated: false, overflow: false };
  }
  buttonFitWidth(...values: Parameters<ScreenUiPort["buttonFitWidth"]>): number {
    return values[0].measureText(values[1].label).width + 16;
  }
  buttonFitHeight(...values: Parameters<ScreenUiPort["buttonFitHeight"]>): number {
    return values[1].sub === undefined ? this.t.metric.listRowH : this.t.metric.listRowH + 8;
  }
  emptyState(...values: Parameters<ScreenUiPort["emptyState"]>): number {
    return values[4] + 60;
  }
  text(): void {
    return;
  }
  wordmark(): void {
    return;
  }
  displayText(): void {
    return;
  }
  title(): void {
    return;
  }
  tag(): void {
    return;
  }
  keyLegend(...values: Parameters<ScreenUiPort["keyLegend"]>): number {
    return values[0].measureText(values[1]).width;
  }
  header(): void {
    return;
  }
  sectionLabel(...values: Parameters<ScreenUiPort["sectionLabel"]>): number {
    return values[3] + 24;
  }
  card(): void {
    return;
  }
  panel(): void {
    return;
  }
  divider(): void {
    return;
  }
  bar(): void {
    return;
  }
  dim(): void {
    return;
  }
  wrappedText(): void {
    return;
  }
  accentStrip(): void {
    return;
  }
  font(size: number, bold?: boolean): string {
    return `${bold ? "bold " : ""}${String(size)}px monospace`;
  }
  fitTitle(): void {
    return;
  }
  spine(): void {
    return;
  }
  badge(): number {
    return 48;
  }
  avatar(): void {
    return;
  }
  seal(): void {
    return;
  }
  pips(): void {
    return;
  }
  tabs(
    _context: CanvasRenderingContext2D,
    _id: string,
    labels: string[],
    _active: number,
    y: number,
    push?: Parameters<ScreenUiPort["tabs"]>[5],
  ): void {
    labels.forEach((label, index) => {
      push?.({ x: 650 + index * 150, y, w: 150, h: 34, label, _tab: index, _hideBox: true });
    });
  }
  keyBadge(): void {
    return;
  }
  tierPips(): void {
    return;
  }
  scrollHint(): void {
    return;
  }
  finalReward(): ReturnType<ScreenUiPort["finalReward"]> {
    return { x: 420, y: 241, w: 760, h: 418, actionsY: 577 };
  }
}

function createControlContext(controls: ScreenControl[]): ScreenRenderContext {
  return {
    canvas: canvasStub(),
    ui: new TestUi(),
    width: 1600,
    height: 900,
    time: 0,
    enterAmount: 1,
    enterSeconds: 1,
    deltaSeconds: 1 / 60,
    mouse: { x: -1, y: -1 },
    scroll: 0,
    focus: 0,
    touch: false,
    reducedMotion: false,
    pixelScale: 1,
    screenRectangle: { x: 0, y: 0, w: 1600, h: 900 },
    safeInsets: { l: 0, r: 0, t: 0, b: 0 },
    enqueue(control): void {
      controls.push(control);
    },
  };
}

function canvasStub(rectangles?: number[][]): CanvasRenderingContext2D {
  const values = new Map<PropertyKey, unknown>();
  const gradient: CanvasGradient = {
    addColorStop(): void {
      return;
    },
  };
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_target, property): unknown {
      if (values.has(property)) return values.get(property);
      if (property === "measureText") return (text: string): TextMetrics => ({ width: text.length * 8 }) as TextMetrics;
      if (property === "createLinearGradient" || property === "createRadialGradient")
        return (): CanvasGradient => gradient;
      if (property === "fillRect")
        return (...args: number[]): void => {
          rectangles?.push(args);
        };
      return (): void => {
        return;
      };
    },
    set(_target, property, value): boolean {
      values.set(property, value);
      return true;
    },
  });
}

function createRenderContext(controls: ScreenControl[]): ScreenRenderContext {
  return {
    canvas: canvasStub(),
    ui: new TestUi(),
    width: 1600,
    height: 900,
    time: 0,
    enterAmount: 1,
    enterSeconds: 1,
    deltaSeconds: 1 / 60,
    mouse: { x: -1, y: -1 },
    scroll: 0,
    focus: 0,
    touch: false,
    reducedMotion: false,
    pixelScale: 1,
    screenRectangle: { x: 0, y: 0, w: 1600, h: 900 },
    safeInsets: { l: 0, r: 0, t: 0, b: 0 },
    enqueue(control): void {
      controls.push(control);
    },
  };
}

describe("legacy screen renderer registry", () => {
  it("keeps every boss phase reachable by scrolling the Drills list at 800 by 360", () => {
    const controller = new TutorialController(CONFIG);
    controller.openPractice(800, 1);
    const found: string[] = [];
    // The list scrolls over its measured extent (the shared scrolling list clamps past the end).
    for (let scroll = 0; scroll <= 2400; scroll += 24) {
      // A small landscape touch screen runs the compact density (tutorial pause uses its tight composition).
      const controls: ScreenControl[] = [],
        context = createRenderContext(controls);
      const ui = new TestUi();
      Object.assign(ui, { density: { touch: true, compact: true } });
      const renderer = createScreenRenderers({ ...context, ui, width: 800, height: 360, scroll });
      renderer.paused({
        id: "paused",
        tutorial: { ...controller.session(), practiceTab: "bosses", bossCatalog: practiceBossCatalog(() => 1) },
      } as Parameters<typeof renderer.paused>[0]);
      expect(controls.every((control) => control.y >= 0 && control.y + control.h <= 360 && control.h >= 24)).toBe(true);
      found.push(
        ...controls
          .filter((control) => control.action.type === "tutorial.action" && control.action.command === "select-boss")
          .map((control) => control.label),
      );
    }
    expect(new Set(found).size).toBe(18);
  });

  it("puts REPLAYS' filters in the sheet's rail, IMPORT above the list and each row's actions on its card", () => {
    const controls: ScreenControl[] = [],
      renderer = createScreenRenderers(createControlContext(controls));
    renderer.profile({
      id: "profile",
      tab: "replays",
      tabs: [],
      name: "Guest",
      signedIn: false,
      stats: [],
      canImport: true,
      replayFilters: [
        { id: "all", label: "ALL", selected: true },
        { id: "bests", label: "BESTS" },
        { id: "pinned", label: "PINNED" },
      ],
      replays: [{ id: "kept", title: "ENDLESS · NORMAL", detail: "wave 4", canDownload: true, available: true }],
    });
    const filters = controls.filter((control) => control.action.type === "profile.filterReplays");
    expect(
      filters.map((control) => [
        control.action.type === "profile.filterReplays" && control.action.id,
        control.selected,
      ]),
    ).toEqual([
      ["all", true],
      ["bests", false],
      ["pinned", false],
    ]);
    // The rail is the sheet's left fifth.
    for (const filter of filters) expect(filter.x + filter.w).toBeLessThan(500);
    const watch = controls.find((control) => control.action.type === "profile.watchReplay"),
      importButton = controls.find((control) => control.action.type === "profile.importReplay");
    expect(importButton).toMatchObject({ label: "IMPORT A REPLAY FILE" });
    expect((importButton?.y ?? Infinity) + (importButton?.h ?? 0)).toBeLessThan(watch?.y ?? 0);
    // Every action sits on the row's card, in its slot.
    const cardTop = (watch?.y ?? 0) - REPLAY_ROW_ACTIONS.slots.watch.y;
    expect(controls.find((control) => control.label === "DOWNLOAD")).toMatchObject({
      x: (watch?.x ?? 0) + REPLAY_ROW_ACTIONS.slots.download.x,
      y: cardTop + REPLAY_ROW_ACTIONS.slots.download.y,
      w: REPLAY_ROW_ACTIONS.slots.download.w,
      action: { type: "profile.downloadReplay", id: "kept" },
    });
  });
  it("pauses a shared online run with RESTART when the room can restart it, and says the teammate's game is paused too", () => {
    const solo: ScreenControl[] = [];
    createScreenRenderers(createRenderContext(solo)).paused({ id: "paused", abilities: [], progress: [] });
    expect(solo.map((control) => control.label)).toEqual(["RESUME", "RESTART", "SETTINGS", "MAIN MENU"]);

    const online: ScreenControl[] = [],
      context = createRenderContext(online),
      text = vi.spyOn(context.ui, "text");
    const paused = (restart: boolean) => {
      createScreenRenderers(context).paused({
        id: "paused",
        abilities: [],
        progress: [],
        online: { teammate: "RIN", restart },
      });
    };
    paused(true);
    expect(online.map((control) => control.label)).toEqual(["RESUME", "RESTART", "SETTINGS", "MAIN MENU"]);
    expect(text.mock.calls.some((call) => call[1].includes("RIN'S GAME IS PAUSED TOO"))).toBe(true);
    // A room whose relay cannot carry another run offers none: one device cannot restart a run two devices share.
    online.length = 0;
    paused(false);
    expect(online.map((control) => control.label)).toEqual(["RESUME", "SETTINGS", "MAIN MENU"]);
  });

  it("ends an online run with RETRY, the replay and LOBBY, saying where the next run stands", () => {
    const run = {
      id: "gameover",
      summary: "wave 3   ·   120 pts   ·   1:20",
      isNew: false,
      earned: 0,
      coins: 0,
      replayAvailable: true,
      celebrate: false,
      abilities: [],
      progress: [],
      log: [],
    } as const;
    const shown = (online?: OnlineNextView) => {
      const controls: ScreenControl[] = [],
        context = createRenderContext(controls),
        text = vi.spyOn(context.ui, "text");
      createScreenRenderers(context).gameover({ ...run, ...(online === undefined ? {} : { online }) });
      const lines = text.mock.calls.map((call) => call[1]).filter((line) => line.startsWith("ONLINE"));
      return { labels: controls.map(({ label, action }) => `${label} ${action.type}`), lines };
    };
    // Solo, and online after the room closed (the teammate left, or an older relay): MAIN MENU.
    expect(shown().labels).toEqual([
      "RETRY results.retry",
      "▶  WATCH REPLAY results.watchReplay",
      "MAIN MENU navigate",
    ]);
    // Online the same three places: the room takes MAIN MENU's, and is left from there.
    expect(shown({ teammate: "RIN", host: true })).toEqual({
      labels: ["RETRY results.retry", "▶  WATCH REPLAY results.watchReplay", "LOBBY results.lobby"],
      lines: ["ONLINE   ·   WITH RIN"],
    });
    const line = (online: OnlineNextView) => shown(online).lines;
    expect(shown({ teammate: "RIN", host: false, own: "retry" }).labels[0]).toBe("✓  READY results.retry");
    expect(line({ teammate: "RIN", host: false, own: "retry" })).toEqual(["ONLINE   ·   READY   ·   WAITING FOR RIN"]);
    expect(line({ teammate: "RIN", host: true, teammateChoice: "retry" })).toEqual([
      "ONLINE   ·   RIN IS READY FOR ANOTHER RUN",
    ]);
    expect(line({ teammate: "RIN", host: false, teammateChoice: "lobby" })).toEqual([
      "ONLINE   ·   RIN WENT TO THE LOBBY",
    ]);
    // The host's game starts the run as soon as both chose; a guest whose host went to the room waits for START.
    expect(line({ teammate: "RIN", host: true, own: "retry", teammateChoice: "lobby" })).toEqual([
      "ONLINE   ·   STARTING THE NEXT RUN",
    ]);
    expect(line({ teammate: "RIN", host: false, own: "retry", teammateChoice: "lobby" })).toEqual([
      "ONLINE   ·   READY   ·   RIN STARTS IT FROM THE LOBBY",
    ]);
  });

  it("pauses the Tutorial on the current lesson with plain actions and only reached lessons", () => {
    const controls: ScreenControl[] = [],
      context = createRenderContext(controls),
      title = vi.spyOn(context.ui, "title");
    const renderer = createScreenRenderers(context),
      controller = new TutorialController(CONFIG);
    controller.start(1600);
    renderer.paused({ id: "paused", abilities: [], progress: [], tutorial: controller.session() });
    expect(title).toHaveBeenCalledWith(
      expect.anything(),
      "TUTORIAL",
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    const labels = controls.map((control) => control.label);
    expect(labels.slice(0, 4)).toEqual(["RESUME", "RESTART LESSON", "SHOW DEMO", "SKIP LESSON"]);
    // Until the demonstrations arrive SHOW DEMO is off; when they arrive (here, while paused) it turns
    // on and no row moves, so a press aimed at MAIN MENU still lands on MAIN MENU.
    expect(controls.find((control) => control.label === "SHOW DEMO")?.enabled).toBe(false);
    const rows = (list: readonly ScreenControl[]) =>
      list.filter((control) => control.x < 600).map((control) => [control.label, control.y, control.h]);
    const before = rows(controls);
    const arrived: ScreenControl[] = [];
    createScreenRenderers(createRenderContext(arrived)).paused({
      id: "paused",
      abilities: [],
      progress: [],
      tutorial: {
        ...controller.session(),
        coach: {
          available: true,
          visible: false,
          mode: "preview",
          rate: 1,
          diagnosis: "No attempt yet.",
          canCompare: false,
          reducedMotion: false,
          tick: 0,
          fromTick: 0,
          toTick: 10,
        },
      },
    });
    expect(rows(arrived)).toEqual(before);
    expect(arrived.find((control) => control.label === "SHOW DEMO")?.enabled).not.toBe(false);
    expect(labels).toEqual(expect.arrayContaining(["SETTINGS", "MAIN MENU"]));
    expect(labels.some((label) => /LOCKED|LESSON HELP|DIAGNOSTIC|PLAYBACK|UNFINISHED/.test(label))).toBe(false);
    expect(
      controls.filter((control) => control.action.type === "tutorial.action" && control.action.command === "select"),
    ).toHaveLength(1);
    expect(controls.find((control) => control.label === "SKIP LESSON")?.action).toEqual({
      type: "tutorial.action",
      command: "skip",
    });
    controls.length = 0;
    renderer.paused({
      id: "paused",
      abilities: [],
      progress: [],
      tutorial: { ...controller.session(), phase: "free-practice", courseCompleted: true },
    });
    expect(controls[0]).toMatchObject({ label: "START A RUN", action: { type: "run.quit", next: "setup" } });
    expect(controls[1]?.label).toBe("KEEP PRACTICING");
    expect(controls.some((control) => control.label === "SKIP LESSON")).toBe(false);
  });
  it("offers explicit unlocked Drills without labeling unknown historical lessons as learned", () => {
    const controls: ScreenControl[] = [],
      context = createRenderContext(controls),
      title = vi.spyOn(context.ui, "title"),
      copy = vi.fn<CanvasRenderingContext2D["fillText"]>();
    context.canvas.fillText = copy;
    const renderer = createScreenRenderers(context),
      controller = new TutorialController(CONFIG);
    controller.openPractice(1600, 1);
    renderer.paused({ id: "paused", abilities: [], progress: [], tutorial: controller.session() });
    expect(title).toHaveBeenCalledWith(
      expect.anything(),
      "DRILLS",
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    const exercises = controls.filter(
      (control) => control.action.type === "tutorial.action" && control.action.command === "select",
    );
    expect(exercises).toHaveLength(13);
    // One tab row, the hubs' shared strip (hit boxes only), replaces the three mode buttons.
    const tabs = controls.filter(
      (control) => control.action.type === "tutorial.action" && control.action.command === "tab",
    );
    expect(
      tabs.map((control) => [
        control.action.type === "tutorial.action" && control.action.command === "tab" && control.action.tab,
        control.hiddenBox,
      ]),
    ).toEqual([
      ["lessons", true],
      ["weapons", true],
      ["enemies", true],
      ["bosses", true],
    ]);
    expect(controller.session().practiceTab).toBe("lessons");
    expect(controls.some((control) => /ANNEXES|CATALOG|BOSS PRACTICE|BASELINE EXERCISES/u.test(control.label))).toBe(
      false,
    );
    expect(
      exercises.every(
        (control) => control.enabled && !control.label.includes("✓") && !control.label.includes("LOCKED"),
      ),
    ).toBe(true);
    controls.length = 0;
    renderer.paused({
      id: "paused",
      abilities: [],
      progress: [],
      tutorial: {
        ...controller.session(),
        coach: {
          available: true,
          visible: false,
          mode: "comparison",
          rate: 0.5,
          diagnosis: "Valid objective recorded.",
          canCompare: true,
          reducedMotion: true,
          tick: 0,
          fromTick: 0,
          toTick: 10,
        },
      },
    });
    expect(
      controls.filter((control) => control.action.type === "tutorial.action").map((control) => control.label),
    ).toEqual(expect.arrayContaining(["SHOW DEMO", "DEMO SPEED 0.5×", "COMPARE WITH DEMO"]));
    expect(
      controls
        .filter((control) => control.label === "COMPARE WITH DEMO")
        .every((control) => control.y + control.h <= context.height),
    ).toBe(true);
    controls.length = 0;
    controller.showPracticeTab("weapons");
    controller.selectAnnex("hammer");
    renderer.paused({ id: "paused", abilities: [], progress: [], tutorial: controller.session() });
    expect(
      controls
        .filter((control) => control.action.type === "tutorial.action" && control.action.command === "select-annex")
        .map((control) => control.label),
    ).toEqual(["SWORD", "HAMMER", "GREATSWORD", "CHAINBLADE", "RIFTLOCK"]);
    expect(controls.some((control) => control.label === "SHOW DEMO")).toBe(false);
    controls.length = 0;
    copy.mockClear();
    controller.showPracticeTab("enemies");
    renderer.paused({
      id: "paused",
      abilities: [],
      progress: [],
      tutorial: {
        ...controller.session(),
        enemyCatalog: [
          { id: "charger", title: "CHARGER", knowledge: "confirmed-defeated", canPractice: true },
          { id: "mender", title: "MENDER", knowledge: "unknown", canPractice: false },
        ],
      },
    });
    expect(controls.find((control) => control.label === "CHARGER")).toMatchObject({
      enabled: true,
      sub: "DEFEATED",
      action: { command: "select-enemy", lessonId: "charger" },
    });
    expect(controls.find((control) => control.label === "MENDER")).toMatchObject({
      enabled: false,
      sub: "NOT MET YET",
    });
    expect(controls.some((control) => control.label === "SHOW DEMO")).toBe(false);
    expect(copy.mock.calls.map(([line]) => line).join(" ")).toContain(
      "Opponents you have met in a run are listed here.",
    );
    expect(copy.mock.calls.map(([line]) => line).join(" ")).not.toContain("slam");
    const lastRowBottom = Math.max(
      ...controls
        .filter((control) => control.action.type === "tutorial.action" && control.action.command === "select-enemy")
        .map((control) => control.y + control.h),
    );
    // The help starts under the list, a gap clear of its last row (its first line's top below it).
    expect(
      copy.mock.calls.every(([, , y]) => y - context.ui.t.type.caption >= lastRowBottom + context.ui.t.space.sm),
    ).toBe(true);
    expect(context.canvas.textBaseline).toBe("alphabetic");
    controls.length = 0;
    renderer.menu({
      id: "menu",
      playerName: "Guest",
      signedIn: false,
      coins: 0,
      shards: 0,
      unlocked: 0,
      modeLabel: "Tutorial",
      difficultyLabel: "Normal",
    });
    // Drills are not on the main menu (owner, 2026-11-23); PLAY's setup screen offers them.
    expect(controls.some((control) => control.label === "DRILLS")).toBe(false);
    expect(
      controls.some(
        (control) => control.action.type === "tutorial.action" && control.action.command === "open-practice",
      ),
    ).toBe(false);
    controls.length = 0;
    renderer.setup({
      id: "setup",
      practiceAvailable: true,
      modes: [{ id: "endless", label: "endless", selected: true }],
      difficulties: [{ id: "normal", label: "normal", selected: true }],
      weapons: [{ id: "sword", label: "sword", selected: true }],
      showDifficulty: true,
      startGlyph: "▢",
      startSummary: "ENDLESS · NORMAL · SWORD",
    });
    expect(controls.find((control) => control.label === "DRILLS")?.action).toEqual({
      type: "tutorial.action",
      command: "open-practice",
    });
  });
  it("wraps onboarding at body size above cards without adding or moving controls at standard and small landscape sizes", () => {
    for (const [width, height] of [
      [1600, 900],
      [844, 414],
    ] as const) {
      const controls: ScreenControl[] = [],
        lines: { text: string; x: number; y: number; width: number; font: string }[] = [];
      const base = createRenderContext(controls),
        ui: ScreenUiPort = new TestUi(),
        canvas = base.canvas;
      canvas.measureText = (text) => ({ width: text.length * 9.6 }) as TextMetrics;
      const measuredBox = ui.textBox.bind(ui);
      ui.textBox = (...args: Parameters<ScreenUiPort["textBox"]>) => {
        const box = measuredBox(...args);
        if (args[5]?.measureOnly !== true)
          lines.push({
            text: args[1],
            x: args[2],
            y: args[3],
            width: canvas.measureText(args[1]).width,
            font: ui.font(box.size),
          });
        return box;
      };
      const hints: { text: string; y: number; size: number | undefined }[] = [];
      ui.text = (...args: Parameters<ScreenUiPort["text"]>) => {
        hints.push({ text: args[1], y: args[3], size: args[4] });
      };
      const renderer = createScreenRenderers({ ...base, width, height, ui, canvas });
      const draft = { id: "draft" as const, wave: 1, rerolls: 0, cards: [{ id: "speed", label: "SPEED" }] };
      renderer.draft(draft);
      const draftControls = [...controls];
      // The reroll button names the key the binding table gives it.
      expect(draftControls.map((control) => control.label)).toContain(`⟳  REROLL · 0  [${keyboardLabel("reroll")}]`);
      controls.length = 0;
      lines.length = 0;
      renderer.draft({ ...draft, onboarding: campaignDraftGuidance("campaign", 1, 0, 0) ?? "" });
      // The guidance adds no control: the action row stays put and the deck starts under the wrapped copy.
      expect(controls.map((control) => control.action)).toEqual(draftControls.map((control) => control.action));
      expect(controls.filter((control) => !control.hiddenBox)).toEqual(
        draftControls.filter((control) => !control.hiddenBox),
      );
      const guidance = lines.find((line) => line.text.includes("this run only"));
      expect(guidance?.font.startsWith("16px")).toBe(true);
      expect(controls.filter((control) => control.hiddenBox).every((card) => card.y > (guidance?.y ?? 0))).toBe(true);
      controls.length = 0;
      lines.length = 0;
      const shop = buildShopSnapshot({
        tab: "upgrades",
        items: [{ id: "hp", cat: "vit", name: "HP", maxLevel: 2, desc: "health" }],
        realCoins: 0,
        displayedCoins: 0,
        lifetimeEarned: 0,
        shopBuys: 0,
        lifetimeSpent: 0,
        height,
        scroll: 0,
        now: 0,
        level: () => 0,
        cost: () => 325,
        canBuy: () => false,
      }).view;
      const unguided = { ...shop };
      delete unguided.onboarding;
      renderer.shop(unguided);
      const shopControls = [...controls];
      controls.length = 0;
      renderer.shop(shop);
      expect(controls).toEqual(shopControls);
      // The first-run hint takes the status row under the tabs, at caption size, above the list.
      const hint = hints.find((entry) => entry.text.includes("Buying is optional"));
      expect(hint).toMatchObject({ size: ui.t.type.caption });
      expect((hint?.y ?? 0) > DESKTOP.shop.statusTop && (hint?.y ?? 0) < SHOP_LIST_TOP).toBe(true);
    }
  });
  it("is exhaustive for every canonical application screen", () => {
    expectTypeOf<ReturnType<typeof createUi>>().toExtend<ScreenUiPort>();
    const registry = createScreenRenderers(createControlContext([]));
    expect(Object.keys(registry).sort()).toEqual([
      "achievements",
      "codex",
      "confirmquit",
      "continue",
      "draft",
      "gameover",
      "leaderboards",
      "menu",
      "multiplayer",
      "music",
      "paused",
      "pglab",
      "pgmenu",
      "playing",
      "profile",
      "rename",
      "replay",
      "reserve",
      "settings",
      "setup",
      "shop",
      "tierup",
      "win",
    ]);
    expect(() => {
      registry.playing({ id: "playing" });
    }).not.toThrow();
  });

  it("draws MUSIC: a rail, Home's shelves, a collection's page, Settings and the transport", () => {
    const controls: ScreenControl[] = [];
    let written = -1;
    const music = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../public/audio/music.json", import.meta.url)), "utf8"),
    ) as { catalog: unknown; routing: unknown };
    const catalog = parseMusicCatalog(music.catalog);
    const library = buildMusicLibrary(
      catalog,
      validateMusicRoutingManifest(music.routing),
      Object.fromEntries(catalog.works.map((work) => [work.id, 30])),
    );
    const view = (page: string) =>
      buildMusicScreenView({
        settings: {},
        library,
        nowPlaying: { workId: "fillet", title: "Fillet", since: 1 },
        preview: "fillet",
        page,
        queue: ["fillet", "spring"],
        now: 15_001,
      });
    const context = { ...createRenderContext(controls), scroll: 0, setScroll: (value: number) => (written = value) };
    const types = () => controls.map((control) => control.action);
    createScreenRenderers(context).music(view("home"));
    // The rail: Home · Songs · Playback & mix; the stages are Home's cards (the featured one and the stage row).
    for (const tab of ["home", "songs", "settings"])
      expect(types()).toContainEqual({ type: "navigate", to: "music", tab });
    const stageOpens = types().filter(
      (action) => action.type === "navigate" && action.tab?.startsWith("collection:stage:"),
    );
    expect(stageOpens.length).toBeGreaterThanOrEqual(4);
    // The footer row: the game's BACK centred on the sheet, as on every page, with the mini-player parted
    // around it: its controls all to the right of BACK, on BACK's row, none over it.
    const backButton = controls.find((control) => control.label === "‹  BACK");
    expect(backButton && backButton.x + backButton.w / 2).toBeCloseTo(800, 0);
    for (const control of controls.filter((c) => ["◀◀", "■", "▶▶"].includes(c.label))) {
      expect(control.x).toBeGreaterThan((backButton?.x ?? 0) + (backButton?.w ?? 0));
      expect(Math.abs(control.y + control.h / 2 - ((backButton?.y ?? 0) + (backButton?.h ?? 0) / 2))).toBeLessThan(2);
    }
    // The mini-player's ◀◀ ■ ▶▶ while previewing.
    expect(controls.filter((control) => control.action.type === "music.stopPreview").map((c) => c.label)).toContain(
      "■",
    );
    expect(controls.filter((control) => control.action.type === "music.step").map((c) => c.label)).toEqual([
      "◀◀",
      "▶▶",
    ]);
    expect(types()).toContainEqual({ type: "navigate.back" });
    for (const control of controls) expect(control.y + control.h).toBeLessThanOrEqual(900);

    // Only the unlocked biome tracks are playable on the stage page.
    setMusicProgressFacts(() => progressFacts({ stats: { _biomes: { "The Voidspire": 1 } }, ach: {} }));
    controls.length = 0;
    createScreenRenderers(context).music(view("collection:stage:the-voidspire"));
    // The crumb, the rail's Home and its foot (Back to Home) lead up to Home. The foot carries BACK,
    // the label Escape presses, with the page's own back.
    const toHome = controls.filter(
      (c) => c.action.type === "navigate" && c.action.to === "music" && c.action.tab === "home",
    );
    expect(toHome).toHaveLength(3);
    expect(view("collection:stage:the-voidspire").back).toEqual({ type: "navigate", to: "music", tab: "home" });
    expect(controls.filter((c) => c.label.includes("BACK")).map((c) => c.action)).toEqual([
      { type: "navigate", to: "music", tab: "home" },
    ]);
    const queue = ["looking-out", "bladeless", "steady", "troubleshooting"];
    expect(controls.find((control) => control.label === "▶  Play")?.action).toEqual({
      type: "music.preview",
      id: "looking-out",
      queue,
    });
    // Shuffle plays the same found songs in a fresh order.
    expect(controls.find((control) => control.label === "⤮  Shuffle")?.action).toEqual({
      type: "music.preview",
      id: "looking-out",
      queue,
      shuffle: true,
    });
    expect(types()).not.toContainEqual({ type: "music.preview", id: "reflection-of-the-bladeless", queue });
    setMusicProgressFacts(null);

    // Songs scrolls its whole list; the scroll is clamped to it.
    controls.length = 0;
    createScreenRenderers({ ...context, scroll: 10_000 }).music(view("songs"));
    expect(written).toBeGreaterThan(0);
    expect(written).toBeLessThan(10_000);

    controls.length = 0;
    createScreenRenderers(context).music(view("settings"));
    // Soundtrack behavior; what plays, and where, is the Soundtrack page's.
    expect(controls.filter((control) => control.action.type === "settings.activate")).toHaveLength(1);
  });

  it("draws a playlist on the same album page as a stage, with its tools and row controls beside it", () => {
    const controls: ScreenControl[] = [];
    const music = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../public/audio/music.json", import.meta.url)), "utf8"),
    ) as { catalog: unknown; routing: unknown };
    const catalog = parseMusicCatalog(music.catalog);
    const library = buildMusicLibrary(
      catalog,
      validateMusicRoutingManifest(music.routing),
      Object.fromEntries(catalog.works.map((work) => [work.id, 30])),
    );
    setMusicProgressFacts(() => progressFacts({ stats: { _biomes: { "The Voidspire": 1 } }, ach: {} }));
    const view = (page: string) =>
      buildMusicScreenView({
        settings: {},
        library,
        playlists: [{ id: "night", name: "Night", songIds: ["looking-out", "bladeless", "steady"], coverId: null }],
        nowPlaying: { workId: "fillet", title: "Fillet", since: 1 },
        preview: null,
        page,
      });
    const context = createRenderContext(controls);
    const heroPlay = () => controls.find((control) => control.hero && control.label === "▶  Play");
    createScreenRenderers(context).music(view("collection:stage:the-voidspire"));
    const stagePlay = heroPlay();
    controls.length = 0;
    createScreenRenderers(context).music(view("collection:playlist:night"));
    const playlistPlay = heroPlay();
    // The same header: PLAY is the hero button, in the same place, so the cover above it is the same size.
    expect(stagePlay).toBeDefined();
    expect(playlistPlay && { x: playlistPlay.x, y: playlistPlay.y, h: playlistPlay.h }).toEqual(
      stagePlay && { x: stagePlay.x, y: stagePlay.y, h: stagePlay.h },
    );
    // Shuffle and the tools follow Play on its line as outlined pills; each track row carries ↑ ↓ × as chips.
    const tools = controls.filter((control) => !control.hero && control.y === playlistPlay?.y);
    expect(tools.map((control) => control.label)).toEqual([
      "⤮  Shuffle",
      "◎  Play in Tear",
      "Cover",
      "Rename",
      "Delete",
    ]);
    const chips = controls.filter((control) => control.chip && control.action.type === "music.editPlaylist");
    const labels = chips.map((control) => control.label);
    expect(labels.slice(0, 9)).toEqual(["↑", "↓", "×", "↑", "↓", "×", "↑", "↓", "×"]);
    expect(chips.every((control) => control.h <= control.w)).toBe(true);
    // Below the tracks (scrolled to), the found songs it does not hold yet, each with +.
    controls.length = 0;
    createScreenRenderers({ ...context, scroll: 400, setScroll: () => undefined }).music(
      view("collection:playlist:night"),
    );
    const adds = controls.filter((control) => control.chip && control.action.type === "music.editPlaylist");
    expect(adds.some((control) => control.label === "+")).toBe(true);
    expect(
      adds.every(
        (control) =>
          control.label !== "+" || (control.action.type === "music.editPlaylist" && control.action.op === "add"),
      ),
    ).toBe(true);
    setMusicProgressFacts(null);
  });

  it("draws the Radio: a row per channel the player can tune to, PLAY to pick it, STOP on the pick; ▶▶ moves it on", () => {
    const controls: ScreenControl[] = [];
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const library = publishMusicLibrary(
      parseMusicCatalog({ ...musicIndex.catalog, ...TEST_CHANNELS }),
      validateMusicRoutingManifest(musicIndex.routing),
    );
    const view = (menuMusic: string, channel: Readonly<{ channelId: string; channelName: string }> | null) =>
      buildMusicScreenView({
        settings: { menuMusic },
        library,
        nowPlaying: { workId: "fillet", title: "Fillet", since: 1, ...channel },
        preview: null,
        page: "radio",
        now: 15_001,
      });
    const context = { ...createRenderContext(controls), scroll: 0, setScroll: () => undefined };
    const picks = () =>
      controls.filter(
        (control) =>
          control.action.type === "navigate" && control.action.tab?.startsWith("soundtrack:source:") === true,
      );

    createScreenRenderers(context).music(view("default", null));
    expect(controls.map((control) => control.action)).toContainEqual({ type: "navigate", to: "music", tab: "radio" });
    // A new player can tune to Calm only: Bosses holds nothing found, My mix and Odd cannot be honoured.
    expect(picks().map((control) => [control.label, control.action])).toEqual([
      ["Play in Tear", { type: "navigate", to: "music", tab: "soundtrack:source:channel:calm" }],
    ]);
    // Listen previews the channel's songs here and never changes the pick.
    const listen = controls.find((control) => control.label === "▶  Listen")?.action;
    expect(listen).toMatchObject({ type: "music.preview" });
    expect(listen?.type === "music.preview" && listen.queue?.length).toBeGreaterThan(0);
    expect(controls.some((control) => control.action.type === "music.next")).toBe(false);

    controls.length = 0;
    createScreenRenderers(context).music(view("channel:calm", { channelId: "calm", channelName: "Calm" }));
    expect(picks().map((control) => [control.label, control.action])).toEqual([
      ["✓  Plays in Tear", { type: "navigate", to: "music", tab: "soundtrack:source:channel:calm" }],
    ]);
    expect(controls.filter((control) => control.action.type === "music.next").map((control) => control.label)).toEqual([
      "▶▶",
    ]);
    for (const control of controls) expect(control.y + control.h).toBeLessThanOrEqual(900);
    setMusicProgressFacts(null);
  });

  it("opens Now Playing from the mini-player; BACK and ⌄ close it, its tabs and behaviors are actions", () => {
    const controls: ScreenControl[] = [];
    setMusicProgressFacts(() => progressFacts({ stats: { _biomes: { "The Verdant Sanctum": 1 } }, ach: {} }));
    const library = publishMusicLibrary(
      parseMusicCatalog(musicIndex.catalog),
      validateMusicRoutingManifest(musicIndex.routing),
    );
    const view = (player: "next" | "layers" | "details" | null) =>
      buildMusicScreenView({
        settings: { musicMode: "full" },
        library,
        nowPlaying: {
          workId: "once-at-a-time",
          title: "Once At A Time",
          since: 1,
          tier: 4,
          layers: [{ id: "drums", role: "rhythm", kinds: ["drums"], db: 0 }],
        },
        preview: "once-at-a-time",
        queue: ["fillet", "once-at-a-time", "nocturnal-urgency", "shopkeeper"],
        page: "collection:stage:the-verdant-sanctum",
        player,
        now: 15_001,
      });
    const context = { ...createRenderContext(controls), scroll: 0, setScroll: () => undefined };
    createScreenRenderers(context).music(view(null));
    expect(controls.find((control) => control.label === "Open Now Playing")?.action).toEqual({
      type: "music.player",
      tab: "next",
    });

    controls.length = 0;
    createScreenRenderers(context).music(view("next"));
    // One BACK, in the footer row where every page has it: it closes Now Playing, as ⌄ does.
    const backs = controls.filter((control) => control.label.includes("BACK"));
    expect(backs.map((control) => control.action)).toEqual([{ type: "music.player", tab: null }]);
    expect((backs[0]?.x ?? 0) + (backs[0]?.w ?? 0) / 2).toBeCloseTo(800, 0);
    expect(controls.find((control) => control.label === "Close Now Playing")?.action).toEqual({
      type: "music.player",
      tab: null,
    });
    expect(
      controls
        .filter((control) => control.action.type === "music.player" && control.action.tab !== null)
        .map((c) => c.label),
    ).toEqual(["Up Next", "Mix & Layers", "Details"]);
    // Up Next walks on from the song playing, wrapping round; the Rootbound's song is not found and never listed.
    const rows = controls.filter((control) => control.action.type === "music.preview");
    expect(rows.map((control) => control.label)).toEqual(["Shopkeeper, Keep Keeping", "Fillet"]);
    expect(controls.some((control) => control.label === "Open Now Playing")).toBe(false);

    controls.length = 0;
    createScreenRenderers(context).music(view("layers"));
    const behaviors = controls.filter((control) => control.action.type === "music.behavior");
    expect(behaviors.map((control) => control.action)).toEqual(
      ["adaptive", "full", "calm", "dynamic"].map((value) => ({ type: "music.behavior", value })),
    );
    for (const control of controls) expect(control.y + control.h).toBeLessThanOrEqual(900);
    setMusicProgressFacts(null);
  });

  it("lays out the Soundtrack pages: a row opens its place, a tap there or on a source's page saves at once", () => {
    const controls: ScreenControl[] = [];
    setMusicProgressFacts(() => progressFacts({ stats: { _biomes: { "The Verdant Sanctum": 1 } }, ach: {} }));
    const library = publishMusicLibrary(
      parseMusicCatalog(musicIndex.catalog),
      validateMusicRoutingManifest(musicIndex.routing),
    );
    const settings = { menuMusic: "shopkeeper", soundtrack: { "the-verdant-sanctum": { source: "fillet" } } };
    const context = { ...createRenderContext(controls), scroll: 0, setScroll: () => undefined };
    createScreenRenderers(context).music(
      buildMusicScreenView({
        settings,
        library,
        nowPlaying: { workId: "", title: "" },
        preview: null,
        page: "soundtrack",
      }),
    );
    const tab = (page: string) => ({ type: "navigate", to: "music", tab: page });
    const PLACES = [
      "menu",
      "the-grounds",
      "the-undercroft",
      "the-crimson-fields",
      "the-verdant-sanctum",
      // The Pale Traverse is a preview stage, not published: no place of its own until it is.
      "the-voidspire",
      "the-tear",
    ];
    const opens = controls.filter(
      (control) => control.action.type === "navigate" && control.action.tab?.startsWith("soundtrack:") === true,
    );
    expect(opens.map((control) => control.action)).toEqual(
      ["default", ...PLACES].map((place) => tab(`soundtrack:place:${place}`)),
    );
    // Only the Verdant Sanctum sets its own music, so only it (and Reset all) can be reset.
    const resets = controls.filter((control) => control.action.type === "music.soundtrackReset" && control.enabled);
    expect(resets.map((control) => control.action)).toEqual([
      { type: "music.soundtrackReset", place: "the-verdant-sanctum" },
      { type: "music.soundtrackReset", place: null },
    ]);

    // The Verdant Sanctum's page: how it plays, then what plays; its own pick is the one checked.
    const render = (page: string) => {
      controls.length = 0;
      createScreenRenderers(context).music(
        buildMusicScreenView({ settings, library, nowPlaying: { workId: "", title: "" }, preview: null, page }),
      );
    };
    render("soundtrack:place:the-verdant-sanctum");
    const sets = () => controls.filter((control) => control.action.type === "music.soundtrackSet");
    expect(
      sets()
        .filter((control) => control.action.type === "music.soundtrackSet" && control.action.behavior)
        .map((control) => control.label),
    ).toEqual(["Default (Adaptive)", "Adaptive", "Full", "Calm", "Dynamic"]);
    const sources = sets().filter((control) => control.action.type === "music.soundtrackSet" && control.action.source);
    expect(sources.slice(0, 2).map((control) => control.label)).toEqual(["Same as default", "Original soundtrack"]);
    // The pick is listed with the songs, further down the page; the view checks it alone.
    const page = buildMusicScreenView({
      settings,
      library,
      nowPlaying: { workId: "", title: "" },
      preview: null,
      page: "soundtrack:place:the-verdant-sanctum",
    }).placePage;
    expect(page?.summary).toBe("Your pick: Fillet · Adaptive (default)");
    expect(
      page?.groups
        .flatMap((group) => group.options)
        .filter((option) => option.selected)
        .map((option) => option.action),
    ).toEqual([{ type: "music.soundtrackSet", place: "the-verdant-sanctum", source: "fillet" }]);
    expect(controls.find((control) => control.label === "▶  Listen")?.action).toMatchObject({ type: "music.preview" });
    expect(controls.find((control) => control.label === "↺  Return to default")?.action).toEqual({
      type: "music.soundtrackReset",
      place: "the-verdant-sanctum",
    });
    // BACK returns to the Soundtrack page, which stays selected on the rail.
    expect(controls.filter((control) => control.label.includes("BACK")).map((control) => control.action)).toEqual([
      tab("soundtrack"),
    ]);

    // Fillet's page: the default and every place, ticked where it plays; a tap ticks or unticks.
    render("soundtrack:source:fillet");
    const fillet = buildMusicScreenView({
      settings,
      library,
      nowPlaying: { workId: "", title: "" },
      preview: null,
      page: "soundtrack:source:fillet",
    }).sourcePage;
    expect(fillet?.places.map((place) => place.name)).toEqual([
      "Everywhere else (default)",
      "Main Menu",
      "The Grounds",
      "The Undercroft",
      "The Crimson Fields",
      "The Verdant Sanctum",
      "The Voidspire",
      "The Tear",
    ]);
    expect(
      sets()
        .filter((control) => control.selected)
        .map((control) => control.action),
    ).toEqual([{ type: "music.soundtrackSet", place: "the-verdant-sanctum", source: "inherit" }]);
    expect(sets()[1]?.action).toEqual({ type: "music.soundtrackSet", place: "menu", source: "fillet" });
    for (const control of controls) expect(control.y + control.h).toBeLessThanOrEqual(900);
    setMusicProgressFacts(null);
  });

  it("records semantic navigation and menu actions without coordinating state", () => {
    const controls: ScreenControl[] = [];
    const context = createControlContext(controls);
    backControl(context, { type: "navigate", to: "paused" });
    verticalMenu(
      context,
      [
        { label: "RESUME", action: { type: "run.resume" } },
        { label: "MAIN MENU", action: { type: "navigate", to: "confirmquit" } },
      ],
      220,
      210,
    );
    tabs(
      context,
      [
        { id: "audio", label: "AUDIO", selected: true },
        { id: "accessibility", label: "ACCESSIBILITY" },
      ],
      (id) => ({ type: "settings.selectTab", id }),
    );

    expect(controls.map((control) => control.action)).toEqual([
      { type: "navigate", to: "paused" },
      { type: "run.resume" },
      { type: "navigate", to: "confirmquit" },
      { type: "settings.selectTab", id: "audio" },
      { type: "settings.selectTab", id: "accessibility" },
    ]);
  });

  it("paints menu chrome through the true viewport overscan while keeping controls in the safe composition", () => {
    const rectangles: number[][] = [];
    const controls: ScreenControl[] = [];
    const base = createRenderContext(controls);
    const renderer = createScreenRenderers({
      ...base,
      canvas: canvasStub(rectangles),
      screenRectangle: { x: -120, y: -40, w: 1840, h: 980 },
    });
    renderer.menu({
      id: "menu",
      playerName: "Guest",
      signedIn: false,
      coins: 0,
      shards: 0,
      unlocked: 0,
      modeLabel: "Endless",
      difficultyLabel: "Normal",
      biome: "The Grounds",
    });
    // The rail anchors to the true left edge (x = viewport.x + 100); its soft fade starts at
    // the physical edge and runs `railFadeW` (800) into the scene, the same falloff as at 16:9.
    expect(rectangles[0]).toEqual([-120, -40, 800, 980]);
    expect(rectangles).toHaveLength(1);
    expect(
      controls.find((control) => control.action.type === "navigate" && control.action.to === "setup"),
    ).toMatchObject({ x: -20, y: 318, w: 320, h: 86 });
    controls.length = 0;
    createScreenRenderers({ ...base, touch: true, screenRectangle: { x: -120, y: -40, w: 1840, h: 980 } }).menu({
      id: "menu",
      playerName: "Guest",
      signedIn: false,
      coins: 0,
      shards: 0,
      unlocked: 0,
      modeLabel: "Endless",
      difficultyLabel: "Normal",
    });
    // Touch anchors to the same true left edge (the old centre zoom is gone; density scales the type instead).
    expect(
      controls.find((control) => control.action.type === "navigate" && control.action.to === "setup"),
    ).toMatchObject({ x: -20 });
    expect(controls[0]).toMatchObject({ dot: "#8a93a6", ghost: true });
  });

  it("preserves critical legacy labels and the independent audio-control contract", () => {
    const screenFiles = [
      "menu-setup.ts",
      "settings-rename.ts",
      "draft-reserve-tierup.ts",
      "pause-results.ts",
      "codex-shop.ts",
      "codex-shop-metrics.ts",
      "profile-achievements.ts",
    ];
    const source = [
      ...screenFiles.map((file) =>
        readFileSync(fileURLToPath(new URL(`../../src/presentation/screens/${file}`, import.meta.url)), "utf8"),
      ),
      readFileSync(fileURLToPath(new URL("../../src/presentation/ui-menu.ts", import.meta.url)), "utf8"),
      readFileSync(fileURLToPath(new URL("../../src/presentation/cosmetic-banner.ts", import.meta.url)), "utf8"),
    ].join("\n");
    for (const label of [
      "T E A R",
      "PLAY",
      "SHOP",
      "ACHIEVEMENTS",
      "LEADERBOARDS",
      "CODEX",
      "SETTINGS",
      "START",
      "MASTER",
      "MUSIC",
      "SOUND EFFECTS",
      "RESERVE A CARD",
      "THE WAY OPENS",
      "tap a card to step through tiers",
      "DAILY CHALLENGES",
      "PAUSED",
      "QUIT RUN?",
      "YOU FELL",
      "DEFEATED",
      "VICTORY",
      "THE WORLD, RESTORED",
    ])
      expect(source).toContain(label);
    expect(source).toContain("ui.avatar");
    expect(source).toContain("ui.seal");
    expect(source).toContain("ui.pips");
    expect(source).not.toMatch(/localStorage|Cloud\.|CG\.|PROFILE\.|META\.|saveSettings|startRun\(/);
  });

  it("draws the real selected Shards look without equipping it", () => {
    const context = createRenderContext([]);
    for (const method of ["save", "restore", "beginPath"] as const)
      Object.defineProperty(context.canvas, method, { configurable: true, value: context.canvas[method] });
    const fills: unknown[] = [];
    const strokes: unknown[] = [];
    context.canvas.fill = () => {
      fills.push(context.canvas.fillStyle);
    };
    context.canvas.stroke = () => {
      strokes.push(context.canvas.strokeStyle);
    };
    const base = {
      label: "",
      tier: "",
      state: "available",
      affordable: false,
      note: "",
      isNew: false,
      swatch: { colors: [] },
    } satisfies Omit<ShardCardView, "slot" | "id">;
    const runtime = createShopCombatPreview({
      UI: context.ui as GameRuntimeDependencies["UI"],
      A11Y: { ...A11Y, reducedMotion: false },
      GFX: { ...GFX, low: false },
      THEME,
      CONFIG,
    });
    const preview = {
      catalog: COSMETIC_CATALOG,
      equipped: Object.freeze({}),
      name: "Guest",
      signedIn: false,
      lowGraphics: false,
      combat: runtime.draw,
    };
    const bounds = { x: 0, y: 0, w: 320, h: 160 };
    for (const card of [
      { ...base, slot: "trail", id: "trail_dusk" },
      { ...base, slot: "spark", id: "spark_orchid" },
    ]) {
      runtime.prepare(
        {
          balance: 0,
          earned: 0,
          shelves: [{ slot: card.slot, label: "", hookReady: true, cards: [card] }],
          loadouts: [],
          canAddLoadout: false,
          deleteArmed: false,
          collections: [],
          preview,
        },
        { category: card.slot, item: card.id },
        0,
      );
      drawCosmeticPreview(context, card, bounds, preview);
    }
    runtime.clear();
    const color = (id: string) => COSMETIC_CATALOG.items.find((item) => item.id === id)?.look.colors;
    expect(fills).toEqual(expect.arrayContaining(color("trail_dusk") as string[]));
    expect(strokes).toEqual(expect.arrayContaining(color("spark_orchid") as string[]));
    expect(preview.equipped).toEqual({});
  });

  it("preserves setup hit geometry, Boss Test selection, bounties, and the legacy start target", () => {
    const controls: ScreenControl[] = [];
    const renderer = createScreenRenderers(createRenderContext(controls));
    const view = {
      id: "setup" as const,
      modes: ["endless", "rush", "daily", "boss"].map((id) => ({ id, label: id })),
      difficulties: ["easy", "normal", "hard", "tear"].map((id) => ({ id, label: id })),
      weapons: ["sword", "chainblade", "riftlock", "scythe"].map((id) => ({ id, label: id })),
      showDifficulty: true,
      startGlyph: "▢",
      startSummary: "ENDLESS · NORMAL · SWORD",
      practiceAvailable: true,
      coop: { joined: 0, joining: false },
      bossChoices: [
        { id: "shuffle", label: "SHUFFLE" },
        { id: "warden", label: "WARDEN" },
      ],
    };
    renderer.setup(view);
    const sharedGrid = [
      { y: 168, h: 56 },
      { y: 228, h: 56 },
      { y: 288, h: 56 },
      { y: 348, h: 56 },
    ];
    for (const action of ["setup.selectMode", "setup.selectDifficulty", "setup.selectWeapon"]) {
      expect(controls.filter((control) => control.action.type === action).map(({ y, h }) => ({ y, h }))).toEqual(
        sharedGrid,
      );
    }
    expect(controls.find((control) => control.action.type === "setup.start")).toMatchObject({
      y: 722,
      h: 58,
      label: "START",
      glyph: "▢",
    });
    expect(controls.filter((control) => control.action.type === "setup.selectBoss")).toHaveLength(2);
    const geometry = () =>
      controls
        .filter(({ label }) => ["START", "DRILLS", "MULTIPLAYER"].includes(label))
        .map(({ x, y, w, h }) => ({ x, y, w, h }));
    const initial = geometry();
    expect(initial).toHaveLength(3);
    const overlaps = (a: (typeof initial)[number], b: (typeof initial)[number]) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(initial.flatMap((a, i) => initial.slice(i + 1).filter((b) => overlaps(a, b)))).toEqual([]);
    expect(controls.find(({ label }) => label === "MULTIPLAYER")?.action).toEqual({
      type: "navigate",
      to: "multiplayer",
    });
    controls.length = 0;
    renderer.setup({ ...view, startSummary: "ENDLESS · ONE-HIT · GREATSWORD" });
    expect(geometry()).toEqual(initial);
  });

  it("offers local and online play on the Multiplayer screen and lets only the host start a room", () => {
    const controls: ScreenControl[] = [];
    const renderer = createScreenRenderers(createRenderContext(controls));
    const loadout = (name: string) => ({
      name,
      weapon: "SWORD",
      weaponGlyph: "†",
      ranks: 3,
      totalRanks: 92,
      cosmetics: 0,
    });
    const players = [
      { host: true, you: true, loadout: loadout("YOU") },
      { host: false, you: false, loadout: loadout("FRIEND") },
    ];
    const shown = (online: NonNullable<Parameters<typeof renderer.multiplayer>[0]["online"]>) => {
      controls.length = 0;
      renderer.multiplayer({
        id: "multiplayer",
        mode: "ENDLESS",
        runSummary: "ENDLESS · NORMAL · SWORD",
        local: { joined: 0, joining: false },
        online,
      });
      for (const [i, a] of controls.entries())
        for (const b of controls.slice(i + 1))
          expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      return controls.map(({ action, enabled }) => ({ type: action.type, enabled }));
    };
    expect(shown({ phase: "idle", host: false, players: [] })).toEqual([
      { type: "setup.coop", enabled: undefined },
      { type: "setup.start", enabled: false },
      { type: "multiplayer.host", enabled: undefined },
      { type: "multiplayer.join", enabled: undefined },
      { type: "navigate.back", enabled: undefined },
    ]);
    const room = { code: "ABCD-EFGH-JKLM", players };
    // In a room the choice gives way to the room: its code and invite link to copy, LEAVE ROOM and the host's START.
    expect(shown({ ...room, phase: "ready", host: true, connection: { pingMs: 42, delayTicks: 2 } })).toEqual([
      { type: "multiplayer.copy", enabled: undefined },
      { type: "multiplayer.copy", enabled: undefined },
      { type: "multiplayer.leave", enabled: undefined },
      { type: "multiplayer.start", enabled: true },
    ]);
    expect(shown({ ...room, phase: "waiting", host: true }).find(({ type }) => type === "multiplayer.start")).toEqual({
      type: "multiplayer.start",
      enabled: false,
    });
    // A friend who joined may pass the link on and leave, but the host starts the run.
    expect(shown({ ...room, phase: "ready", host: false })).toEqual([
      { type: "multiplayer.copy", enabled: undefined },
      { type: "multiplayer.copy", enabled: undefined },
      { type: "multiplayer.leave", enabled: undefined },
      { type: "multiplayer.start", enabled: false },
    ]);
    // An empty seat is drawn as a place to fill, not as a player.
    expect(
      shown({
        ...room,
        phase: "waiting",
        host: true,
        players: [players[0] ?? { host: true, you: true }, { host: false, you: false }],
      }),
    ).toContainEqual({ type: "multiplayer.start", enabled: false });
  });

  it("shows each player's profile name, title and banner on their room card", () => {
    const controls: ScreenControl[] = [];
    const rectangles: number[][] = [];
    const context = { ...createRenderContext(controls), canvas: canvasStub(rectangles) };
    const names = vi.spyOn(context.ui, "displayText");
    const copy = vi.spyOn(context.ui, "textBox");
    const loadout = {
      weapon: "SWORD",
      weaponGlyph: "†",
      ranks: 3,
      totalRanks: 92,
      cosmetics: 2,
    };
    createScreenRenderers(context).multiplayer({
      id: "multiplayer",
      mode: "ENDLESS",
      runSummary: "ENDLESS · NORMAL · SWORD",
      local: { joined: 0, joining: false },
      online: {
        phase: "ready",
        host: true,
        code: "ABCD-EFGH-JKLM",
        players: [
          {
            host: true,
            you: true,
            loadout: {
              ...loadout,
              name: "RIN",
              title: "Root Collector",
              banner: { colors: ["#123456", "#abcdef"], pattern: "split" },
            },
          },
          { host: false, you: false, loadout: { ...loadout, name: "KAI" } },
        ],
      },
    });
    expect(names.mock.calls.map(([, text]) => text)).toEqual(expect.arrayContaining(["RIN", "KAI"]));
    expect(copy.mock.calls.map(([, text]) => text)).toContain("Root Collector");
    // A split banner is two halves of one band across the top of the wearer's card; the other card has none.
    expect(rectangles.filter(([, , , h]) => h === 8)).toHaveLength(2);
  });

  it("shows rank segments in the grid and details and anchors the purchase across selections", () => {
    const controls: ScreenControl[] = [];
    const context = createRenderContext(controls);
    const pips = vi.spyOn(context.ui, "pips");
    const copy = vi.spyOn(context.ui, "textBox");
    const view = buildShopSnapshot({
      tab: "upgrades",
      desktopBrowser: { width: 1600, buttonHeight: 48 },
      items: [
        {
          id: "tough",
          cat: "vit",
          name: "Toughness",
          maxLevel: 8,
          desc: "+12 HP per level.",
          summary: "+12 starting HP",
          now: (rank) => `+${String(rank * 12)} HP`,
        },
        {
          id: "lifeline",
          cat: "vit",
          name: "Lifeline",
          maxLevel: 4,
          desc: "Recover +5 HP on each wave clear per level.",
          summary: "+5 HP per wave",
        },
      ],
      realCoins: 4_200,
      displayedCoins: null,
      lifetimeEarned: 4_200,
      height: 900,
      scroll: 0,
      now: 0,
      level: () => 2,
      cost: () => 625,
      canBuy: () => true,
    }).view;
    const render = createScreenRenderers(context).shop;
    render(view);

    const layout = shopBrowserLayout(1600, 900, 48);
    const meters = pips.mock.calls.map(([, right, , count, filled, , width]) => ({ right, count, filled, width }));
    expect(meters).toEqual([
      expect.objectContaining({ count: 8, filled: 2 }),
      expect.objectContaining({ count: 4, filled: 2 }),
      {
        right: layout.right - context.ui.t.space.lg,
        count: 8,
        filled: 2,
        width: layout.inspectorWidth - 2 * context.ui.t.space.lg,
      },
    ]);
    expect(meters[0]?.width).toBeCloseTo(56, 0);
    expect(meters[1]?.width).toBe(meters[0]?.width);
    expect(copy.mock.calls.map(([, text]) => text)).toEqual(
      expect.arrayContaining(["+12 starting HP", "+5 HP per wave", "+36 HP"]),
    );
    const buyRect = () => {
      const purchase = controls.find((control) => control.action.type === "shop.buy");
      expect(purchase).toBeDefined();
      return purchase && { x: purchase.x, y: purchase.y, w: purchase.w, h: purchase.h };
    };
    const first = buyRect();
    expect((first?.y ?? 0) + (first?.h ?? 0)).toBe(layout.listBottom - context.ui.t.space.lg);
    expect(controls.filter(({ action }) => action.type === "shop.inspect")).toHaveLength(2);
    if (!view.browser) throw new Error("Expected a desktop Shop");
    controls.length = 0;
    render({ ...view, browser: { ...view.browser, selection: { category: "all", item: "lifeline" } } });
    expect(buyRect()).toEqual(first);
  });

  it("flows legacy shop categories by their real contents instead of fixed-height slots", () => {
    const controls: ScreenControl[] = [];
    const renderer = createScreenRenderers(createRenderContext(controls));
    const item = (id: string) => ({ id, label: id.toUpperCase(), level: 0, maxLevel: 3, cost: "10c", enabled: true });
    renderer.shop({
      id: "shop",
      tab: "upgrades",
      tabs: [],
      coins: 100,
      ownedLevels: 0,
      totalLevels: 18,
      lifetimeEarned: 100,
      sections: [
        { label: "VITALITY", items: [item("v1"), item("v2"), item("v3")] },
        { label: "BLADE", items: [item("b1")] },
        { label: "TEMPO", items: [item("t1")] },
        { label: "FORTUNE", items: [item("f1"), item("f2")] },
      ],
    });
    const buyY = (id: string) =>
      controls.find((control) => control.action.type === "shop.buy" && control.action.id === id)?.y ?? Number.NaN;
    // 88 px rows (two-line descriptions), 14 px between categories; columns flow independently.
    // A category label takes the shop's fixed head (the game's sectionLabel always advances 18 px),
    // not this test UI's 24 px advance. The first BUY sits a fixed distance under the list top.
    const first = SHOP_LIST_TOP + 57;
    expect(buyY("v1")).toBe(first);
    expect(buyY("b1")).toBe(first + 302);
    expect(buyY("t1")).toBe(first);
    expect(buyY("f1")).toBe(first + 126);
  });

  it("keeps all selected ability tiers readable while the category and sort controls stay available", () => {
    const cards = buildCodexAbilityCards({
      upgrades: UPGRADES,
      filter: "all",
      sort: "name",
      categories: {},
      fallbackCategory: { name: "Offense", color: "#a84a36" },
      uniqueColor: "#008080",
      mutedColor: "#444444",
    });
    const input = {
      tab: "abilities",
      filter: "all",
      sort: "name",
      tabs: CODEX_TABS,
      scroll: 0,
      abilityCards: cards,
      selectedEntry: "phantom_dash",
      revealSelection: true,
      abilityFilters: [
        ["all", "ALL"],
        ["mobility", "MOBILITY"],
      ] as const,
      bestiaryCards: [],
      bestiaryFilters: [],
      bestiaryFilter: "all",
    };
    const { view, scroll, maximumScroll } = buildCodexScreenSnapshot(input);
    const selected = view.ability;
    expect(selected?.id).toBe("phantom_dash");
    expect(scroll).toBeGreaterThan(0);
    expect(scroll).toBeLessThanOrEqual(maximumScroll);
    const elsewhere = cards.filter((card) => card.id !== "phantom_dash").slice(0, 1);
    const filtered = buildCodexScreenSnapshot({ ...input, abilityCards: elsewhere });
    expect(filtered.view.ability).toBe(elsewhere[0]);
    expect(filtered.scroll).toBe(0);

    const controls: ScreenControl[] = [];
    const context = { ...createRenderContext(controls), scroll };
    const drawn = vi.fn<CanvasRenderingContext2D["fillText"]>();
    context.canvas.fillText = drawn;
    createScreenRenderers(context).codex(view);
    // The inspector (right of the browse cards) gives every tier its title and its whole effect.
    const inspector = drawn.mock.calls.filter(([, x]) => x > 900).map(([text]) => text);
    const copy = inspector.join(" ");
    for (const effect of selected?.effects ?? []) expect(copy).toContain(effect);
    // Tier titles are letter-spaced, so they are drawn a glyph at a time.
    const glyphs = inspector.join("");
    for (const title of ["TIER 1 · BASE", "TIER 2", "TIER 3"]) expect(glyphs).toContain(title);
    expect(controls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: { type: "codex.inspect", id: "phantom_dash" }, selected: true }),
        expect.objectContaining({ action: { type: "codex.selectFilter", id: "mobility" } }),
        expect.objectContaining({ action: { type: "codex.cycleSort" } }),
      ]),
    );
  });

  it("shows the selected Bestiary entry's complete counterplay and a larger live portrait", () => {
    const bestiary = buildBestiaryView("all", {}, "#a84a36", "#008080", () => ({
      stats: [{ label: "HP", value: "72" }],
      affixes: [{ id: "warded", color: "#008080" }],
    }));
    const { view, scroll } = buildCodexScreenSnapshot({
      tab: "bestiary",
      filter: "all",
      sort: "name",
      tabs: CODEX_TABS,
      scroll: 0,
      abilityCards: [],
      abilityFilters: [],
      selectedEntry: "bestiary:rootbinder",
      revealSelection: true,
      bestiaryCards: bestiary.cards,
      bestiaryFilters: bestiary.filters,
      bestiaryFilter: "all",
    });
    expect(view.creature?.id).toBe("bestiary:rootbinder");
    // Six rows show at once on the sheet, so this entry is in view at the top; the ability test above
    // covers scrolling a chosen entry into view.
    expect(scroll).toBe(0);

    const controls: ScreenControl[] = [];
    const renderPreview = vi.fn<(id: string, rect: { x: number; y: number; w: number; h: number }) => void>();
    // Reduced motion: every card at rest in the first frame, so its live portrait draws.
    const context = { ...createRenderContext(controls), scroll, renderPreview, reducedMotion: true };
    const drawn = vi.fn<CanvasRenderingContext2D["fillText"]>();
    context.canvas.fillText = drawn;
    createScreenRenderers(context).codex(view);

    // The inspector draws the whole counterplay, wrapped, never cut short.
    const copy = drawn.mock.calls.map(([text]) => text).join(" ");
    expect(view.creature?.description).toContain("takes extra damage");
    expect(copy).toContain(view.creature?.description ?? "missing");
    const portraits = renderPreview.mock.calls.filter(([id]) => id === "creature:rootbinder").map(([, rect]) => rect);
    expect(portraits).toHaveLength(2);
    expect(portraits[1]?.h).toBeGreaterThan(portraits[0]?.h ?? 0);
    expect(controls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: { type: "codex.inspect", id: "bestiary:rootbinder" }, selected: true }),
        expect.objectContaining({ action: { type: "codex.selectFilter", id: "boss" } }),
      ]),
    );
  });

  it("models Codex guide details and rich profile/achievement surfaces without gameplay callbacks", () => {
    const controls: ScreenControl[] = [];
    const context = createRenderContext(controls);
    const storyText = vi.fn<CanvasRenderingContext2D["fillText"]>();
    context.canvas.fillText = storyText;
    const renderer = createScreenRenderers(context);
    renderer.codex({
      id: "codex",
      tab: "guide",
      tabs: [{ id: "guide", label: "GUIDE", selected: true }],
      cards: [],
      guide: {
        controls: [{ keys: ["A", "D"], description: "move" }],
        controller: ["left stick move"],
        tricks: [{ glyph: "✦", name: "PARRY", points: 15, description: "swing fast" }],
        ladder: [{ name: "S", multiplier: 4, fraction: 1 }],
        variety: "vary your tricks",
      },
    });
    const pages = Array.from({ length: 6 }, (_, index) => ({
      chapter: "Prologue",
      label: "Before the descent",
      text: "Story paragraph " + String(index + 1),
      color: "#44aacc",
    }));
    renderer.codex({
      id: "codex",
      tab: "story",
      tabs: [{ id: "story", label: "STORY", selected: true }],
      cards: [],
      story: pages,
      canScrollDown: true,
    });
    // The sheet shows six pages at once (STORY_ROWS), each wholly above BACK.
    const paragraphs = storyText.mock.calls.filter(([text]) => text.startsWith("Story paragraph"));
    expect(paragraphs.map(([text]) => text)).toEqual(pages.slice(0, 6).map(({ text }) => text));
    const last = paragraphs.at(-1);
    const back = controls.filter(({ action }) => action.type === "navigate.back").at(-1);
    expect((last?.[2] ?? Infinity) + 19).toBeLessThan(back?.y ?? 0);
    renderer.profile({
      id: "profile",
      tab: "bests",
      tabs: [{ id: "bests", label: "BESTS" }],
      name: "Guest",
      signedIn: false,
      stats: [],
      card: {
        coins: 10,
        shards: 2,
        achievements: "3 / 40",
        canRename: false,
        canSignIn: true,
        canSignOut: false,
        showcases: [],
      },
      finest: { headline: "WAVE 12 · 9000 PTS", detail: "YOUR FINEST" },
      records: [{ mode: "Endless", difficulty: "Hard", wave: "12", time: "03:20", score: "9,000" }],
    });
    renderer.achievements({
      id: "achievements",
      category: "all",
      categories: [{ id: "all", label: "ALL 1/2" }],
      unlocked: 1,
      total: 2,
      cards: [],
      shards: 4,
      resetsIn: "2h",
      nextUp: "Sharp Start 80%",
      dailies: [{ label: "PARRY 3", current: 2, goal: 3, reward: "◆ +2", done: false }],
    });
    expect(controls.map((control) => control.action.type)).toEqual(
      expect.arrayContaining([
        "codex.selectTab",
        "profile.selectTab",
        "profile.openAchievements",
        "profile.signIn",
        "achievements.selectCategory",
      ]),
    );
  });

  it("draws a worn title on its own line under the name, and a worn banner before the name", () => {
    const card = {
      coins: 10,
      shards: 2,
      achievements: "3 / 40",
      canRename: false,
      canSignIn: false,
      canSignOut: true,
      showcases: [],
    };
    const profileView = (look?: NonNullable<ProfileScreenView["card"]>["look"]): ProfileScreenView => ({
      id: "profile",
      tab: "stats",
      tabs: [{ id: "stats", label: "STATS", selected: true }],
      name: "Rootcutter",
      signedIn: true,
      cloudStatus: "Signed in, progress synced",
      stats: [],
      card: look ? { ...card, look } : card,
    });
    // Every text drawn with its y, and every filled rectangle's colour, in order.
    const draw = (view: ProfileScreenView) => {
      const context = createRenderContext([]),
        events: { kind: "text" | "fill"; value: string; y: number }[] = [];
      context.canvas.fillText = (text: string, _x: number, y: number) => {
        events.push({ kind: "text", value: text, y });
      };
      // Each filled rectangle with the colour it was filled in.
      context.canvas.fillRect = () => {
        const fill: unknown = context.canvas.fillStyle;
        if (typeof fill === "string") events.push({ kind: "fill", value: fill, y: 0 });
      };
      createScreenRenderers(context).profile(view);
      return events;
    };
    // A line's y; tracked text is drawn a glyph at a time, so consecutive glyphs at one y are read as one line.
    const textY = (events: ReturnType<typeof draw>, text: string): number | undefined => {
      const texts = events.filter((event) => event.kind === "text");
      for (let start = 0; start < texts.length; start += 1) {
        let line = "";
        for (let at = start; at < texts.length && texts[at]?.y === texts[start]?.y; at += 1) {
          line += texts[at]?.value ?? "";
          if (line === text) return texts[start]?.y;
          if (!text.startsWith(line)) break;
        }
      }
      return undefined;
    };
    const plain = draw(profileView()),
      titled = draw(profileView({ title: "GIANT SLAYER" }));
    expect(textY(plain, "GIANT SLAYER")).toBeUndefined();
    expect(textY(titled, "GIANT SLAYER")).toBeGreaterThan(textY(titled, "ROOTCUTTER") ?? Infinity);
    expect(textY(titled, "Signed in, progress synced")).toBeGreaterThan(textY(titled, "GIANT SLAYER") ?? Infinity);
    const banded = draw(profileView({ banner: { colors: ["#2f9e6b", "#7a4ff0"], pattern: "split" } })),
      firstBand = banded.findIndex((event) => event.kind === "fill" && event.value.toLowerCase() === "#2f9e6b"),
      name = banded.findIndex((event) => event.kind === "text" && event.value === "ROOTCUTTER");
    expect(firstBand).toBeGreaterThanOrEqual(0);
    expect(firstBand).toBeLessThan(name);
  });

  it("preserves leaderboard podium/replay theatre controls and settings cycle rows", () => {
    const controls: ScreenControl[] = [];
    const context = createRenderContext(controls);
    const podiumText = vi.spyOn(context.ui, "textBox");
    const renderer = createScreenRenderers(context);
    renderer.leaderboards({
      id: "leaderboards",
      tab: "global",
      tabs: [{ id: "global", label: "GLOBAL" }],
      boards: [{ id: "endless", label: "ENDLESS" }],
      difficulties: [{ id: "hard", label: "HARD" }],
      rows: [],
      podium: [1, 2, 3].map((rank) => ({
        rank,
        name: "Player",
        detail: "Podium detail " + String(rank),
        color: "#e0a326",
        replayId: "r" + String(rank),
      })),
      ownRank: "#12 YOU",
    });
    const scores = podiumText.mock.calls.filter(([, text]) => text.startsWith("Podium detail"));
    const watches = controls.filter(({ action }) => action.type === "leaderboards.watchReplay");
    expect(scores).toHaveLength(3);
    expect(watches).toHaveLength(3);
    // Each podium card's preview is its watch control; the detail sits under it, within the card's width.
    for (const [, text, x, y, width] of scores) {
      const rank = text.slice(-1),
        watch = watches.find(({ action }) => "id" in action && action.id === `r${rank}`);
      expect(watch).toBeDefined();
      expect(y).toBeGreaterThanOrEqual((watch?.y ?? 0) + (watch?.h ?? 0));
      expect(x + width).toBeLessThanOrEqual((watch?.x ?? 0) + (watch?.w ?? 0) + 10);
    }
    renderer.replay({
      id: "replay",
      title: "Player · Endless",
      detail: "wave 20",
      paused: false,
      speed: 1,
      elapsed: "01:00",
      duration: "02:00",
      progress: 0.5,
      chapters: [{ fraction: 0.25, boss: true }],
      infoVisible: true,
      infoRows: [{ label: "SCORE", value: "9000" }],
      loadout: [{ id: "reach", label: "LONG ARM", footer: "×2" }],
    });
    renderer.replay({
      id: "replay",
      title: "GHOST 3 THEATER",
      detail: "verified",
      paused: true,
      speed: 1,
      elapsed: "TICK 120",
      duration: "TICK 240",
      progress: 0.5,
      keptRun: true,
      practiceAvailable: true,
    });
    renderer.settings({
      id: "settings",
      tab: "controls",
      resettable: true,
      tabs: [{ id: "controls", label: "CONTROLS" }],
      sections: [
        {
          label: "CONTROLS",
          rows: [
            {
              key: "padPreset",
              label: "Controller preset",
              value: "STANDARD · RECOMMENDED",
              kind: "cycle",
              note: "Balanced shoulders",
            },
          ],
        },
      ],
    });
    expect(controls.map((control) => control.action.type)).toEqual(
      expect.arrayContaining([
        "leaderboards.selectBoard",
        "leaderboards.watchReplay",
        "replay.jumpChapter",
        "replay.togglePause",
        "replay.restart",
        "replay.practice",
        "replay.toggleInfo",
        "replay.exit",
        "settings.activate",
      ]),
    );
    // GLOBAL, the boards and the difficulties are the sheet's rail.
    for (const type of ["leaderboards.selectTab", "leaderboards.selectBoard"]) {
      const choice = controls.find((control) => control.action.type === type);
      expect(choice).toMatchObject({ hiddenBox: true });
      expect((choice?.x ?? Infinity) + (choice?.w ?? 0)).toBeLessThan(500);
    }
    expect(controls.find((control) => control.action.type === "replay.togglePause")).toMatchObject({
      x: 292,
      y: 834,
      w: 96,
      h: 44,
    });
    expect(controls.find((control) => control.action.type === "replay.practice")).toMatchObject({
      x: 644,
      y: 834,
      w: 180,
      h: 44,
      enabled: true,
    });
  });

  it("draws a read-only settings row without a control to press", () => {
    const controls: ScreenControl[] = [];
    createScreenRenderers(createRenderContext(controls)).settings({
      id: "settings",
      tab: "general",
      resettable: true,
      tabs: [{ id: "general", label: "GENERAL" }],
      sections: [
        {
          label: "GENERAL",
          rows: [
            { key: "terms", label: "Terms of Service", value: "OPEN", kind: "cycle" },
            { key: "version", label: "Version", value: "v0.1.0 · 820e8e9", kind: "info" },
          ],
        },
      ],
    });
    const keys = controls.flatMap((control) => ("key" in control.action ? [control.action.key] : []));
    expect(keys).toContain("terms");
    expect(keys).not.toContain("version");
  });

  it("draws RESET DEFAULTS only on a tab that has settings to reset", () => {
    const labels = (resettable: boolean): string[] => {
      const controls: ScreenControl[] = [];
      createScreenRenderers(createRenderContext(controls)).settings({
        id: "settings",
        tab: resettable ? "general" : "credits",
        resettable,
        tabs: [{ id: "general", label: "GENERAL" }],
        sections: [{ label: "CREDITS", rows: [{ key: "credit:vite", label: "Vite", value: "", kind: "info" }] }],
      });
      return controls.map((control) => control.label);
    };
    expect(labels(true)).toContain("RESET DEFAULTS");
    expect(labels(false)).not.toContain("RESET DEFAULTS");
  });

  it("draws Achievements on the floating sheet: categories as the rail, every card inspectable, a scroll it clamps", () => {
    const controls: ScreenControl[] = [];
    let written = -1;
    const context = {
      ...createRenderContext(controls),
      scroll: 10_000,
      setScroll: (value: number) => {
        written = value;
      },
    };
    const cards = Array.from({ length: 12 }, (_, index) => ({
      id: `a${String(index)}`,
      label: `Achievement ${String(index)}`,
      description: "Do the thing.",
      badge: "COMMON",
      locked: index % 2 === 1,
      progress: 0.5,
      rewardPrimary: "◆ 5 SHARDS",
      rewardSecondary: "◆ 50 COINS",
    }));
    createScreenRenderers(context).achievements({
      id: "achievements",
      category: "all",
      categories: [
        { id: "all", label: "ALL  6/12", selected: true, glyph: "★" },
        { id: "combat", label: "COMBAT  3/6", glyph: "⚔" },
      ],
      unlocked: 6,
      total: 12,
      shards: 120,
      cards,
      dailies: [{ label: "Win a run", current: 0, goal: 1, reward: "◆ +5" }],
    });
    expect(
      controls.filter((control) => control.action.type === "achievements.selectCategory").map((c) => c.action),
    ).toEqual([
      { type: "achievements.selectCategory", id: "all" },
      { type: "achievements.selectCategory", id: "combat" },
    ]);
    // Scrolled to the end, the last card can be inspected; the page clamped the scroll to its cards.
    expect(controls.map((control) => control.action)).toContainEqual({ type: "achievements.inspect", id: "a11" });
    expect(written).toBeGreaterThan(0);
    expect(written).toBeLessThan(10_000);
  });

  it("draws Settings on the floating sheet: tabs as the rail, stepper and mute controls, a scroll the page clamps", () => {
    const controls: ScreenControl[] = [];
    let written = -1;
    const context = {
      ...createRenderContext(controls),
      scroll: 10_000,
      setScroll: (value: number) => {
        written = value;
      },
    };
    const rows = Array.from({ length: 16 }, (_, index) => ({
      key: `volume${String(index)}`,
      label: `Volume ${String(index)}`,
      value: "60%",
      kind: "stepper" as const,
      muteKey: `mute${String(index)}`,
    }));
    createScreenRenderers(context).settings({
      id: "settings",
      tab: "audio",
      resettable: true,
      tabs: [
        { id: "general", label: "GENERAL" },
        { id: "audio", label: "AUDIO", selected: true },
      ],
      sections: [{ label: "AUDIO MIX", rows }],
    });
    expect(controls.filter((control) => control.action.type === "settings.selectTab").map((c) => c.action)).toEqual([
      { type: "settings.selectTab", id: "general" },
      { type: "settings.selectTab", id: "audio" },
    ]);
    // Scrolled to the end, the last row's − and + and its MUTE are pressable.
    expect(controls.map((control) => control.action)).toEqual(
      expect.arrayContaining([
        { type: "settings.step", key: "volume15", delta: -1 },
        { type: "settings.step", key: "volume15", delta: 1 },
        { type: "settings.toggle", key: "mute15" },
      ]),
    );
    expect(written).toBeGreaterThan(0);
    expect(written).toBeLessThan(10_000);
  });

  it("puts the replay row actions on one line, in their slots, with a profile-specific watch intent", () => {
    const controls: ScreenControl[] = [];
    const renderer = createScreenRenderers(createRenderContext(controls));
    renderer.profile({
      id: "profile",
      tab: "replays",
      tabs: [{ id: "replays", label: "REPLAYS", selected: true }],
      name: "Guest",
      signedIn: false,
      stats: [],
      replays: [
        {
          id: "local-1",
          title: "ENDLESS · NORMAL",
          detail: "wave 4 · 900 pts",
          available: true,
          local: true,
          pinned: false,
          shared: false,
        },
      ],
    });
    const { watch, pin } = REPLAY_ROW_ACTIONS.slots,
      watchControl = controls.find((control) => control.action.type === "profile.watchReplay"),
      pinControl = controls.find((control) => control.action.type === "profile.pinReplay");
    expect(watchControl).toMatchObject({ w: watch.w, h: watch.h });
    expect(pinControl).toMatchObject({
      x: (watchControl?.x ?? 0) + pin.x - watch.x,
      y: watchControl?.y,
      w: pin.w,
      h: pin.h,
    });
    expect(controls.some((control) => control.action.type === "profile.importReplay")).toBe(false);
  });

  it("offers each row only the actions its run supports", () => {
    const controls: ScreenControl[] = [];
    createScreenRenderers(createRenderContext(controls)).profile({
      id: "profile",
      tab: "replays",
      tabs: [],
      name: "Guest",
      signedIn: false,
      stats: [],
      replays: [
        { id: "kept", title: "A", detail: "a", available: true, canShare: true, canDownload: true, pinned: true },
        { id: "retired", title: "B", detail: "b", available: false },
      ],
    });
    const of = (id: string) =>
      controls
        .filter((control) => "id" in control.action && control.action.id === id)
        .map((control) => [control.action.type, control.label, control.enabled ?? true]);
    expect(of("kept")).toEqual([
      ["profile.watchReplay", "▶  WATCH", true],
      ["profile.pinReplay", "★", true],
      ["profile.publishReplay", "SHARE", true],
      ["profile.downloadReplay", "DOWNLOAD", true],
      ["profile.deleteReplay", "✕", true],
    ]);
    // A run this version cannot play is listed so it can be deleted; it cannot be watched, shared or saved.
    expect(of("retired")).toEqual([
      ["profile.watchReplay", "CAN'T PLAY", false],
      ["profile.pinReplay", "PIN", true],
      ["profile.publishReplay", "SHARE", false],
      ["profile.deleteReplay", "✕", true],
    ]);
  });

  it("C39 review: the sheet stops REPLAYS at its last row and keeps every row's targets inside the list", () => {
    const controls: ScreenControl[] = [],
      context = createRenderContext(controls);
    let rested = -1;
    const renderer = createScreenRenderers({
      ...context,
      scroll: 99_999,
      setScroll: (value: number) => {
        rested = value;
      },
    });
    renderer.profile({
      id: "profile",
      tab: "replays",
      tabs: [],
      name: "Guest",
      signedIn: false,
      stats: [],
      canImport: true,
      replayFilters: [{ id: "all", label: "ALL", selected: true }],
      replays: Array.from({ length: 8 }, (_, index) => ({
        id: `row-${String(index)}`,
        title: "Run",
        detail: "Complete",
        available: true,
        canDownload: true,
        canShare: true,
        local: true,
      })),
    });
    expect(rested).toBeGreaterThan(0);
    expect(rested).toBeLessThan(99_999);
    const rowTypes = new Set([
      "profile.watchReplay",
      "profile.downloadReplay",
      "profile.pinReplay",
      "profile.publishReplay",
      "profile.deleteReplay",
    ]);
    const rows = controls.filter((control) => rowTypes.has(control.action.type)),
      back = controls.filter((control) => control.action.type === "navigate.back").at(-1),
      importButton = controls.find((control) => control.action.type === "profile.importReplay");
    expect(
      rows.filter((control) => control.y < (importButton?.y ?? 0) || control.y + control.h > (back?.y ?? 0)),
    ).toEqual([]);
    // Scrolled to its end, the list shows its last row's actions.
    expect(rows.some((control) => "id" in control.action && control.action.id === "row-7")).toBe(true);
    for (const type of ["profile.filterReplays", "profile.importReplay"])
      expect(controls.some((control) => control.action.type === type)).toBe(true);
  });

  it("declares every legacy-only parity field needed before old screen ranges can be deleted", () => {
    const contracts = readFileSync(
      fileURLToPath(new URL("../../src/presentation/screens/contracts.ts", import.meta.url)),
      "utf8",
    );
    for (const field of [
      "bossChoices",
      "bounties",
      "guide",
      "tierCount",
      "previewId",
      "card",
      "finest",
      "records",
      "journey",
      "dailies",
      "resetsIn",
      "nextUp",
      "podium",
      "ownRank",
      "chapters",
      "infoRows",
      "loadout",
      '"cycle"',
    ])
      expect(contracts).toContain(field);
  });
});

describe("release and engineering surface rendering", () => {
  const menuView = {
    id: "menu" as const,
    playerName: "Guest",
    signedIn: false,
    coins: 0,
    shards: 0,
    unlocked: 0,
    modeLabel: "Endless",
    difficultyLabel: "Normal",
    nowPlaying: { label: "NOW PLAYING", detail: "Grounds" },
  };
  it("seats the music row directly under SETTINGS", () => {
    const controls: ScreenControl[] = [];
    createScreenRenderers(createRenderContext(controls)).menu(menuView);
    const settings = controls.find((control) => control.label === "SETTINGS"),
      music = controls.find((control) => control.glyph === "♪");
    expect(settings).toMatchObject({ y: 670, h: 52 });
    expect(music).toMatchObject({
      x: 100,
      y: 731,
      h: 46,
      action: { type: "navigate", to: "music", resetScroll: true },
    });
    // The footer tagline is drawn at height - 46; the release music row ends well above it.
    expect((music?.y ?? 0) + (music?.h ?? 0)).toBeLessThan(900 - 46 - 20);
  });
  it("renders a release setup with no DEV section, no race control and a centred START", () => {
    const controls: ScreenControl[] = [],
      sectionLabels: string[] = [];
    const context = createRenderContext(controls),
      ui = new TestUi();
    ui.sectionLabel = (...values: Parameters<ScreenUiPort["sectionLabel"]>) => {
      sectionLabels.push(values[1]);
      return values[3] + 24;
    };
    const base = {
      id: "setup" as const,
      modes: [{ id: "endless", label: "Endless", selected: true }],
      difficulties: [{ id: "normal", label: "Normal", selected: true }],
      weapons: [{ id: "sword", label: "Sword", selected: true }],
      showDifficulty: true,
      startGlyph: "▢",
      startSummary: "ENDLESS · NORMAL · SWORD",
    };
    createScreenRenderers({ ...context, ui }).setup(base);
    expect(sectionLabels).toEqual(["MODE", "DIFFICULTY", "WEAPON"]);
    const start = controls.find((control) => control.action.type === "setup.start");
    expect((start?.x ?? 0) + (start?.w ?? 0) / 2).toBe(800);
    controls.length = 0;
    sectionLabels.length = 0;
    createScreenRenderers({ ...context, ui }).setup({
      ...base,
      modes: [...base.modes, { id: "bossonly", label: "Boss Test", debug: true }],
    });
    expect(sectionLabels).toContain("DEV");
    expect(controls.filter((control) => control.action.type === "setup.start")).toHaveLength(1);
  });
});

describe("leaving a run", () => {
  /**
   * A paused run with the real screen rules (a screen change they do not allow throws, as it stops
   * the live game) and the real run adapter's way out of a run.
   */
  function pausedRun() {
    const app = new AppStateController(createSurfaceAvailability("engineering"));
    app.transition("playing");
    app.transition("paused");
    const ended: string[] = [];
    const run = createLiveRunScreenAdapters(
      {
        screen: () => app.screen,
        setScreen: (screen: AppScreen) => void app.transition(screen),
        run: () => ({ waveLog: [] }),
      } as unknown as RunScreenState,
      {
        cinema: { active: false },
        cancelFinale: () => undefined,
        terminateRun: (reason: string) => void ended.push(reason),
      } as unknown as RunScreenServices,
    );
    const kept = { skipped: false, mode: "" };
    const ports: Partial<ScreenActionBindingPorts> = {
      setScreen: (screen) => void app.transition(screen),
      quitRun: (next) => {
        run.quitRun(next);
      },
      skipTutorial: () => {
        kept.skipped = true;
      },
      setSetupSelection: (kind, id) => {
        if (kind === "mode") kept.mode = id;
      },
    };
    return { app, ended, kept, run, dispatch: createLiveScreenActionBindings(ports as ScreenActionBindingPorts) };
  }

  it("ends the run as QUIT does, from its pause or its confirm, then opens the named screen", () => {
    for (const from of ["paused", "confirmquit"] as const)
      for (const next of ["menu", "setup"] as const) {
        const { app, ended, run } = pausedRun();
        if (from === "confirmquit") app.transition("confirmquit");
        run.quitRun(next);
        expect({ from, next, screen: app.screen, ended }).toEqual({ from, next, screen: next, ended: ["quit"] });
      }
  });

  it("walks SKIP TUTORIAL from the course pause to the run setup through allowed screens only", () => {
    const { app, ended, kept, dispatch } = pausedRun();
    const controller = new TutorialController(CONFIG);
    controller.start(1600);
    const drawn = (): ScreenControl[] => {
      const controls: ScreenControl[] = [],
        renderer = createScreenRenderers(createControlContext(controls));
      if (app.screen === "paused")
        renderer.paused({ id: "paused", abilities: [], progress: [], tutorial: controller.session() });
      else if (app.screen === "confirmquit") renderer.confirmquit({ id: "confirmquit", tutorial: "course" });
      return controls;
    };
    // The player presses SKIP TUTORIAL where it is drawn, reached through MAIN MENU if the pause lacks it.
    const pressed: string[] = [];
    for (let step = 0; step < 3 && !kept.skipped; step += 1) {
      const controls = drawn(),
        control =
          controls.find((entry) => entry.label === "SKIP TUTORIAL") ??
          controls.find((entry) => entry.label === "MAIN MENU");
      if (control === undefined) break;
      pressed.push(`${app.screen}: ${control.label}`);
      dispatch(control.action);
    }
    expect(app.screen).toBe("setup");
    expect(kept).toEqual({ skipped: true, mode: "campaign" });
    expect(ended).toEqual(["quit"]);
    // Skipping ends the run as MAIN MENU > QUIT does: through the confirm, never from the pause.
    expect(pressed).toEqual(["paused: MAIN MENU", "confirmquit: SKIP TUTORIAL"]);
  });

  it("starts a run from the finished course's pause, with no confirm, through allowed screens only", () => {
    const { app, ended, kept, dispatch } = pausedRun();
    const controller = new TutorialController(CONFIG);
    controller.start(1600);
    const controls: ScreenControl[] = [];
    createScreenRenderers(createControlContext(controls)).paused({
      id: "paused",
      abilities: [],
      progress: [],
      tutorial: { ...controller.session(), phase: "free-practice", courseCompleted: true },
    });
    const start = controls.find((control) => control.label === "START A RUN");
    expect(start?.action).toEqual({ type: "run.quit", next: "setup" });
    if (start !== undefined) dispatch(start.action);
    expect({ screen: app.screen, mode: kept.mode, ended }).toEqual({
      screen: "setup",
      mode: "campaign",
      ended: ["quit"],
    });
  });
});
