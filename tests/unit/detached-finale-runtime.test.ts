import { describe, expect, it } from "vitest";

import { TearGameplayEventBus, type TearGameplayEvent } from "../../src/gameplay/runtime/gameplay-events";
import { projectGameplayEventForParity } from "../../src/tearbench/gameplay-causal-events";
import {
  createDetachedCombatSimulation,
  createDetachedFinaleComposition,
  createDetachedWaveRewardRuntime,
  createDetachedWorld,
} from "./detached-world-harness";

describe("detached portable finale runtime", () => {
  it("publishes live-shaped boss and death facts through production kill and cleanup hooks", () => {
    const detached = createDetachedWorld({
      seed: "detached-source-native-facts",
      mode: "campaign",
      enemies: [{ id: "source", x: 810, y: 330 }],
    });
    detached.stage.index = 6;
    const run = detached.world.state.run() as never as Record<string, unknown>;
    Object.assign(run, {
      mode: "campaign",
      diff: "normal",
      wave: 60,
      score: 0,
      runTime: 0,
      waveTime: 0,
      waveKills: 0,
      wavePeak: 1,
      waveLog: [],
      spawnQueue: [],
      _dmgThisWave: false,
      _dmgThisRun: false,
    });
    const events = new TearGameplayEventBus();
    const native: TearGameplayEvent[] = [];
    events.subscribe((event) => {
      native.push(event);
    });
    const core = createDetachedCombatSimulation(detached, {
      gameplayEvents: events,
      snapshot: (tick) => ({ tick }),
    });
    events.setTickSource(() => core.simulationRuntime.scheduler.tick);
    const source = detached.world.state.enemies()[0] as unknown as
      | {
          id?: string;
          _gid?: number;
          x: number;
          y: number;
          dead: boolean;
        }
      | undefined;
    if (source === undefined) throw new Error("detached Source was not constructed");
    // Ghost 2's visual id only admits the actor to its cleanup hook. The fact
    // must use the shared core identity, never this legacy number.
    source._gid = 41;
    const actorId = core.combatEntityRuntime.id(source, "enemy");
    source.dead = true;
    core.killRuntime.resolve(source as never, "combat");
    core.simulationRuntime.advanceOne([]);

    expect(native.map((event, sequence) => projectGameplayEventForParity(event, sequence))).toEqual([
      {
        tick: 0,
        sequence: 0,
        type: "boss.defeated",
        phase: "post-simulation-commit",
        payload: { effect: "bossKill", x: 810, y: 330 },
      },
      {
        tick: 1,
        sequence: 1,
        type: "enemy.defeated",
        phase: "deaths-and-rewards",
        actorId,
        payload: { cause: "combat" },
      },
    ]);
    expect(actorId).not.toBe("enemy:41");
  });

  it("crosses the final campaign wave clear, the finale on the combat step, and the victory outcome endpoint", () => {
    const detached = createDetachedWorld({ seed: "detached-finale", mode: "campaign" });
    const run = detached.world.state.run() as never as Record<string, unknown>;
    Object.assign(run, {
      mode: "campaign",
      diff: "normal",
      wave: 60,
      score: 12_345,
      runTime: 612,
      waveTime: 18,
      waveKills: 1,
      wavePeak: 1,
      waveLog: [],
      bossesBeaten: 5,
      isBossWave: true,
      horde: false,
      spawnQueue: [],
      spawnTimer: 0,
      clearTimer: -1,
      pendingReward: null,
      _dmgThisWave: false,
      _dmgThisStage: false,
      _dmgThisRun: false,
      finalBossDeath: { x: 800, y: 320 },
    });
    detached.stage.index = 6;
    detached.world.state.setEnemies([]);
    detached.world.state.setBossIntro({ id: "stale-intro" } as never);
    detached.world.state.setStageBeat({ id: "stale-beat" } as never);
    detached.world.lifecycle.start("detached-finale-session");
    detached.world.lifecycle.prepareWave(60, true, false);
    detached.world.lifecycle.activateWave();

    const events = new TearGameplayEventBus();
    const nativeEvents: TearGameplayEvent[] = [];
    events.subscribe((event) => {
      nativeEvents.push(event);
    });
    const finale = createDetachedFinaleComposition(detached, events);
    let updateWave: (seconds: number) => void = () => undefined;
    const core = createDetachedCombatSimulation(detached, {
      gameplayEvents: events,
      updateWave: (seconds) => {
        updateWave(seconds);
      },
      finale,
      snapshot: (tick) => ({
        tick,
        lifecycle: detached.world.lifecycle.phase,
        cinema: detached.world.context.cinema.id ?? null,
        finale: finale.snapshot()?.phase ?? null,
      }),
    });
    events.setTickSource(() => core.simulationRuntime.scheduler.tick);
    const waves = createDetachedWaveRewardRuntime(
      detached,
      events,
      (enemy) => core.combatEntityRuntime.id(enemy, "enemy"),
      detached.stage.platforms,
      finale,
    );
    updateWave = waves.update;

    const entry = core.simulationRuntime.advanceOne([]);

    // The finale is no scene: it plays on the combat step's ticks.
    expect(entry.state).toMatchObject({ lifecycle: "finale", cinema: null });
    expect(detached.world.lifecycle.snapshot()).toMatchObject({
      phase: "finale",
      wave: 60,
      bossWave: true,
      outcome: null,
    });
    expect(finale.snapshot()?.phase).toBe("opening");
    expect(detached.world.state.bossIntro()).toBeNull();
    expect(detached.world.state.stageBeat()).toBeNull();
    expect(finale.outcome.pendingFinale()).not.toBeNull();
    expect(nativeEvents).toContainEqual(
      expect.objectContaining({
        kind: "wave",
        wave: 60,
        event: "clear",
      }),
    );
    expect(nativeEvents).toContainEqual(
      expect.objectContaining({
        kind: "run",
        transition: "completed",
        runId: "detached-finale-session",
        wave: 60,
      }),
    );

    // With no input at all the finale cuts the anchors for the player, restores the world, shows the epilogue
    // card for its reading time and ends in the win: nothing waits for a press.
    const phases: string[] = [];
    let ticks = 0;
    while (detached.world.lifecycle.phase !== "terminated" && ticks < 3_000) {
      core.simulationRuntime.advanceOne([]);
      const phase = finale.snapshot()?.phase;
      if (phase !== undefined && phases.at(-1) !== phase) phases.push(phase);
      if (detached.world.context.cinema.active) throw new Error("a scene ran during the finale");
      ticks += 1;
    }

    expect(phases).toEqual(["opening", "cut", "restoration", "epilogue"]);
    expect(ticks).toBeLessThan(3_000);
    expect(finale.snapshot()).toBeNull();
    expect(detached.world.lifecycle.snapshot()).toMatchObject({ phase: "terminated", outcome: "victory" });
    expect(finale.outcome.pendingFinale()).toBeNull();
    const presented = finale.outcome.presented();
    expect(presented?.outcome).toBe("victory");
    expect(presented?.result).toMatchObject({ win: true, campaign: true, wave: 60, score: 12_345 });
    expect(finale.outward).toEqual(expect.arrayContaining(["persistFinale", "clearFinale", "present:victory"]));
    const chronology = finale.outcomeChronology;
    expect(chronology.map((entry) => entry.sequence)).toEqual(chronology.map((_, index) => index));
    expect(chronology.slice(0, 12).map((entry) => entry.effect.type)).toEqual([
      "outcome.stop-clipper",
      "outcome.score-newness-decided",
      "outcome.coins-awarded",
      "outcome.wallet-read",
      "outcome.terminal-published",
      "outcome.achievement-policy-read",
      "outcome.economy-telemetry-read",
      "outcome.victory-intents-dispatched",
      "outcome.prepared-stored",
      "outcome.best-read",
      "outcome.pending-finale-write-requested",
      "outcome.achievement-policy-read",
    ]);
    expect(chronology.slice(-6).map((entry) => entry.effect.type)).toEqual([
      "outcome.prepared-cache-hit",
      "outcome.best-read",
      "outcome.pending-finale-clear-requested",
      "outcome.achievement-policy-read",
      "outcome.lifecycle-terminated",
      "outcome.presentation-dispatched",
    ]);
    expect(nativeEvents.filter((event) => event.kind === "run" && event.transition === "completed")).toHaveLength(1);
  });
});
