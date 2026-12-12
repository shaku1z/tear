/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest";
import { LiveRunStartController } from "../../src/gameplay/run/live-run-start-controller";
import { createSurfaceAvailability } from "../../src/domain/surface-availability";
import { createLiveRunStartHost } from "../../src/app/run/run-start-host";
import { createProductionReplayComposition } from "../../src/app/world/detached/replay-composition";
import { REMOTE } from "../../src/config/game-config";
import { applyWeapon } from "../../src/gameplay/weapons";
import { newMods } from "../../src/gameplay/upgrades";
import {
  TearGameplayEventBus,
  type TearGameplayEvent,
  type UntickedTearGameplayEvent,
} from "../../src/gameplay/runtime/gameplay-events";
import { emptyCosmeticState } from "../../src/domain/cosmetics";
import { COSMETIC_CATALOG } from "../../src/gameplay/progression/cosmetic-catalog";
import { createCosmeticWardrobe } from "../../src/presentation/cosmetic-styles";
import { scenarioRunSeed, scenarioRunStartChoices } from "../../src/gameplay/run/run-start-choices";
import type { RunRace } from "../../src/gameplay/run/session";

/** The live run-start host over a real detached world, with its ports recording the order they run in. */
function liveStartHost(previousScreen = "setup", failStarted = false, baselinePractice = false) {
  const source = createProductionReplayComposition({ runSeed: scenarioRunSeed("actual-opening-source") }).create(
    undefined,
  );
  const { replay } = source,
    noop = () => undefined,
    order: string[] = [],
    events: TearGameplayEvent[] = [];
  const native = new TearGameplayEventBus(() => 0);
  native.subscribe((event) => {
    events.push(event);
  });
  source.waveReward.restoreScreen(previousScreen);
  const markMode = vi.fn(),
    achievementCheck = vi.fn();
  const dependencies = {
    ...replay.dependencies,
    COOP_SEATS: { joined: () => [] },
    REMOTE,
    surfaces: createSurfaceAvailability("engineering"),
    PROFILE: { data: { stats: {}, ach: {}, rewards: {} }, markMode, cosmetics: emptyCosmeticState },
    COSMETICS: createCosmeticWardrobe(COSMETIC_CATALOG, () => false),
    META: { level: () => 0, apply: noop },
    SHOP: [],
    SFX: {
      setVoidDescent: noop,
      setMusicDuck: noop,
      musicScoreVersion: () => "unit",
      musicReplayMetadata: () => ({ enabled: false, reason: "not-recorded" }),
    },
    newMods,
    Input: {
      startSemanticRecording: () => {
        order.push("input");
      },
      syncSemanticMovement: () => {
        order.push("held");
      },
      stopSemanticRecording: noop,
    },
    GAMEPLAY_EVENTS: {
      emit: (event: UntickedTearGameplayEvent) => {
        order.push("started");
        native.emit(event);
        if (failStarted) throw new Error("source start listener failed");
      },
    },
  };
  const context = {
    dependencies: { ...dependencies, CONFIG: replay.configuration.value, applyWeapon },
    world: {
      ...replay.world,
      state: { ...replay.world.state, selectedWeapon: () => "chainblade", setSelectedWeapon: noop },
    },
    width: replay.configuration.value.view.w,
    combat: {
      resetClock: () => {
        source.simulation.reset(0);
      },
      resetIdentity: () => {
        source.combat.combatEntityRuntime.resetIdentity();
      },
    },
    applySettings: noop,
    createRunSeed: () => 12345,
    loadStage: noop,
    stage: { platforms: [], resetBanner: noop },
    story: { resetFinale: noop },
    install: noop,
    setScreen: (next: "playing", detail: { runId: string; replayLaunch?: boolean }) => {
      order.push(detail.replayLaunch === true ? "playing from the replay screen" : "playing");
      source.waveReward.restoreScreen(next);
    },
    selectedBoss: () => "shuffle",
    content: { shuffledRoster: () => [], gauntletTrials: () => [], bossBiome: () => 0 },
    training: {
      platforms: () => [],
      playground: { state: {}, reset: noop, enterArena: noop },
      tutorial: { start: noop, restoreSession: noop, restorePresentation: noop },
    },
    startNextWave: () => {
      order.push("opening");
      source.waveReward.waves.startNextWave();
    },
    achievementTracking: () => true,
    achievementCheck,
    baselinePractice: () => baselinePractice,
    resetRewards: () => {
      source.waveReward.reward.reset();
    },
    music: { begin: noop },
    requestPointerLock: noop,
    testMode: false,
    window: {},
    playerLook: () => undefined,
  } as unknown as Parameters<typeof createLiveRunStartHost>[0];
  const controller = createLiveRunStartHost(context);
  return { controller, context, dependencies, source, order, events, markMode, achievementCheck };
}

describe("LiveRunStartController", () => {
  it("keeps explicit baseline practice starts out of mode progression without changing ordinary or course starts", () => {
    for (const mode of ["playground", "tutorial", "endless"] as const) {
      const practice = liveStartHost("menu", false, true);
      practice.controller.start(mode, "normal");
      expect(practice.markMode).not.toHaveBeenCalled();
      expect(practice.achievementCheck).not.toHaveBeenCalled();
      const ordinary = liveStartHost("menu");
      ordinary.controller.start(mode, "normal");
      expect(ordinary.markMode).toHaveBeenCalledExactlyOnceWith(mode);
      expect(ordinary.achievementCheck).toHaveBeenCalledOnce();
    }
  });

  it("starts semantic input after the opening wave and before the native start and playing", () => {
    const fixture = liveStartHost();
    fixture.controller.start("endless", "normal");
    expect(fixture.order).toEqual(["opening", "input", "held", "started", "playing"]);
    expect(fixture.events[0]).toMatchObject({
      kind: "run",
      transition: "started",
      runId: "run-9ix",
      wave: 0,
      runTimeSeconds: 0,
    });
    expect(fixture.source.replay.world.state.run()).toMatchObject({ wave: 1, runTime: 0 });
  });

  it("does not enter playing when a source start listener throws", () => {
    const fixture = liveStartHost("gameover", true);
    expect(() => fixture.controller.start("endless", "normal")).toThrow(/source start listener/);
    expect(fixture.events.map((event) => event.kind)).toEqual(["run"]);
    expect(fixture.order).not.toContain("playing");
  });

  it("starts a new Campaign identity from a win screen", () => {
    const fixture = liveStartHost("win"),
      previous = fixture.source.replay.world.lifecycle.snapshot().sessionId;
    fixture.controller.start("campaign", "normal");
    expect(fixture.source.replay.world.lifecycle.snapshot().sessionId).not.toBe(previous);
    expect(fixture.events[0]).toMatchObject({ kind: "run", transition: "started", mode: "campaign", runId: "run-9ix" });
    expect(fixture.order.slice(-2)).toEqual(["started", "playing"]);
  });

  it("owns the ordered replacement-to-play transaction and deterministic identities", () => {
    const events: string[] = [];
    let installedSeed = 0;
    const controller = new LiveRunStartController({
      replaceActiveRun: () => events.push("replace"),
      initializeWorld: () => {
        events.push("world");
        return {
          weaponId: "blade",
          mods: {},
          scaling: { coin: 1, score: 1, enemyHp: 1, enemyCount: 1 },
          achievementSnapshot: [],
        };
      },
      resetAuthoritativeClocks: () => events.push("clocks"),
      finishWorldReset: () => events.push("finish-world"),
      resolveStart: (mode, difficulty) => ({
        mode,
        difficulty,
        weapon: "sword",
        boss: "shuffle",
        runSeed: 12345,
        metaRanks: {},
        variantDiscovery: [],
        achievementSnapshot: [],
        restoredTrail: false,
      }),
      openReplayRecord: () => events.push("replay-record"),
      resetRunRandom: () => events.push("random"),
      installSession: (session) => {
        installedSeed = session.runSeed;
        events.push("install");
      },
      startLifecycle: (id) => events.push(`lifecycle:${id}`),
      exposeDebugState: () => events.push("debug"),
      updateProgressionTracking: () => events.push("progression"),
      startRecording: () => events.push("recording"),
      publishRunStarted: () => events.push("event:started"),
      configureMode: () => events.push("mode"),
      applyMetaProgression: () => events.push("meta"),
      activateOpeningContent: () => events.push("content"),
      enterPlayingState: () => events.push("playing"),
      beginMusic: () => events.push("music"),
      requestPointerLock: () => events.push("lock"),
    });

    const session = controller.start("endless", "normal");
    expect(installedSeed).toBe(12345);
    expect(session.voidSeed).toBeGreaterThan(0);
    expect(events).toEqual([
      "replace",
      "replay-record",
      "world",
      "clocks",
      "random",
      "install",
      "finish-world",
      "lifecycle:run-9ix",
      "debug",
      "progression",
      "mode",
      "meta",
      "content",
      "recording",
      "event:started",
      "playing",
      "music",
      "lock",
    ]);
  });
});

describe("a race start (replay PR 9)", () => {
  it("starts from the raced record's choices, marks the run before its start is published, and tracks nothing", () => {
    const f = liveStartHost();
    const createRunSeed = vi.fn(() => 999);
    const raced = scenarioRunStartChoices({
      runSeed: 117,
      mode: "endless",
      difficulty: "normal",
      weaponId: "chainblade",
    });
    let starting = true;
    const totals: RunRace = Object.freeze({ score: 4200, wave: 6, time: 95.5 });
    const race = {
      start: () => (starting ? raced : undefined),
      started: (run: { race?: RunRace }) => {
        f.order.push("race");
        if (starting) run.race = totals;
      },
      active: () => starting || f.source.replay.world.state.run()?.race !== undefined,
    };
    const controller = createLiveRunStartHost({ ...f.context, race, createRunSeed, achievementTracking: () => false });
    controller.start("endless", "normal");
    starting = false;
    const run = requireRaceValue(f.source.replay.world.state.run());
    // The world is the record's: its seed and weapon, not the player's selection or a fresh seed.
    expect(run.runSeed).toBe(117);
    expect(run.weaponId).toBe("chainblade");
    expect(createRunSeed).not.toHaveBeenCalled();
    expect(run.race).toEqual(totals);
    // Unranked: no mode progress, no achievement check.
    expect(f.markMode).not.toHaveBeenCalled();
    expect(f.achievementCheck).not.toHaveBeenCalled();
    // The run is a race before anything hears that it started.
    expect(f.order.indexOf("race")).toBeGreaterThanOrEqual(0);
    expect(f.order.indexOf("race")).toBeLessThan(f.order.indexOf("started"));
    // The replay screen hands play to the race it launched.
    expect(f.order).toContain("playing from the replay screen");
  });

  it("refuses a race whose record is in another mode or difficulty than the start asked for", () => {
    const f = liveStartHost();
    const raced = scenarioRunStartChoices({ runSeed: 117, mode: "gauntlet", difficulty: "hard" });
    const race = { start: () => raced, started: () => undefined, active: () => true };
    const controller = createLiveRunStartHost({ ...f.context, race, achievementTracking: () => false });
    expect(() => {
      controller.start("endless", "normal");
    }).toThrow(/record's mode and difficulty/u);
  });
});

function requireRaceValue<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Race fixture value unavailable");
  return value;
}
