/// <reference types="vite/client" />
import { createLiveSeedRace } from "../../src/app/replay/seed-race-composition";
import { createMetaProgression } from "../../src/gameplay/progression/meta";
import { describe, expect, it, vi } from "vitest";
import { LiveRunStartController } from "../../src/gameplay/run/live-run-start-controller";
import { createSurfaceAvailability } from "../../src/domain/surface-availability";
import { createLiveRunStartHost } from "../../src/app/run/run-start-host";
import {
  createProductionReplayComposition,
  captureProductionReplayCheckpoint,
} from "../../src/app/world/detached/replay-composition";
import { REMOTE } from "../../src/config/game-config";
import { applyWeapon } from "../../src/gameplay/weapons";
import { newMods, UPGRADES, applyUpgrade } from "../../src/gameplay/upgrades";
import {
  TearGameplayEventBus,
  type TearGameplayEvent,
  type UntickedTearGameplayEvent,
} from "../../src/gameplay/runtime/gameplay-events";
import { seedRaceInitialBuildHash } from "../../src/gameplay/run/seed-race-contract";
import { emptyCosmeticState } from "../../src/domain/cosmetics";
import { COSMETIC_CATALOG } from "../../src/gameplay/progression/cosmetic-catalog";
import { createCosmeticWardrobe } from "../../src/presentation/cosmetic-styles";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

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
    cinematics: { preference: () => "full", playedChapters: () => [] },
    applySettings: noop,
    createRunSeed: () => 12345,
    loadStage: noop,
    stage: { platforms: [], resetBanner: noop },
    story: { resetChapter: noop, resetFinale: noop },
    install: noop,
    setScreen: (next: "playing") => {
      order.push("playing");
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
        cinematics: "full",
        playedChapters: [],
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

describe("native Seed-Locked start transaction", () => {
  it("applies shared projected META and one headstart before the recording, without rewriting private ranks", () => {
    vi.stubGlobal("__TEAR_BUILD_REVISION__", "race-unit");
    try {
      const privateRanks = { tough: 2, sharp: 1, headstart: 1, reserve: 1, reroll: 3, expanded: 1 };
      const f = liveStartHost(),
        replay = f.source.replay;
      const meta = createMetaProgression({
        store: { get: () => null, set: vi.fn() },
        cloud: { loggedIn: () => false, push: () => Promise.resolve() },
        random: replay.random.streams.stream("draft"),
        upgrades: UPGRADES,
        applyUpgrade: () => {
          throw new Error("Race must not apply private random headstart");
        },
      });
      meta.META.data.buy = { ...privateRanks };
      Object.assign(f.dependencies, meta, { createRunSeed: () => 117, UPGRADES, applyUpgrade });
      let captured: Record<string, unknown> | undefined;
      const race = createLiveSeedRace({
        dependencies: f.dependencies as unknown as Parameters<typeof createLiveSeedRace>[0]["dependencies"],
        run: () => requireRaceValue(replay.world.state.run()),
        player: () => requireRaceValue(replay.world.state.player()),
        blade: () => requireRaceValue(replay.world.state.blade()),
        baseline: () => replay.configuration.baseSnapshot(),
        capture: () => {
          const { state } = captureProductionReplayCheckpoint(
            replay,
            f.source.combat,
            f.source.waveReward,
            "race-pre-record",
          ).snapshot;
          captured = state;
          return new Map(Object.entries(state));
        },
        resetRewards: f.source.waveReward.reward.reset,
        setup: () => ({ mode: "endless", difficulty: "normal", weapon: "chainblade", boss: "shuffle" }),
      });
      const pendingStageEligibility: boolean[] = [];
      const controller = createLiveRunStartHost({
        ...f.context,
        race,
        createRunSeed: () => race.seed() ?? 999,
        achievementTracking: () => false,
        loadStage: () => {
          // Native stage entry occurs before finalize installs the declaration.
          // The live telemetry subscriber must use this scoped owner as well.
          expect(replay.world.state.run()?.seedRace).toBeUndefined();
          pendingStageEligibility.push(race.active());
        },
      });
      race.reference(() => {
        controller.start("endless", "normal");
      });
      const run = requireRaceValue(replay.world.state.run());
      expect(pendingStageEligibility).toEqual([true]);
      expect(race.active()).toBe(true);
      if (!run.seedRace || !captured) throw new Error("declared race missing");
      expect(run.seedRace.shared.seed).toBe(117);
      expect(seedRaceInitialBuildHash(captured)).toBe(run.seedRace.shared.initialBuildHash);
      expect(
        requireRaceValue(replay.world.state.player()).mods.owned[requireRaceValue(run.seedRace.shared.headstartId)],
      ).toBe(1);
      expect(meta.META.data.buy).toEqual(privateRanks);
      expect(f.markMode).not.toHaveBeenCalled();
      expect(f.achievementCheck).not.toHaveBeenCalled();
      // The declaration is made when semantic input starts, before the run's start is published.
      expect(f.order.indexOf("input")).toBeLessThan(f.order.indexOf("started"));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

function requireRaceValue<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Race fixture value unavailable");
  return value;
}
