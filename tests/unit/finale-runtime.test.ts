import { describe, expect, it, vi } from "vitest";

import { FinaleController, type FinaleIntent } from "../../src/gameplay/campaign/finale-controller";
import {
  createFinaleRuntime,
  type FinaleIntentPorts,
  type FinaleRuntimeOptions,
  type FinaleRuntimeState,
  type FinaleStepInput,
} from "../../src/gameplay/campaign/finale-runtime";

function state(): FinaleRuntimeState {
  const create = () =>
    new FinaleController({
      anchorRadius: 20,
      worldZoom: 0.8,
      openingTicks: 12,
      cutAutoTicks: 24,
      cutAutoStepTicks: 6,
      cutSpeed: 10,
      restorationTicks: 12,
    });
  return {
    finale: null,
    finaleController: create(),
    resetFinale() {
      this.finale = null;
      this.finaleController = create();
    },
    syncFinale() {
      this.finale = this.finaleController.state;
      return this.finale;
    },
  };
}

function intents(calls: string[], mutateVibration = false): FinaleIntentPorts {
  return {
    beginLifecycle: () => {
      calls.push("lifecycle");
    },
    clearCombat: () => {
      calls.push("clear");
    },
    freezeVoid: () => {
      calls.push("freeze");
    },
    worldZoom: () => undefined,
    finalBlade: (active) => {
      calls.push(`blade:${String(active)}`);
    },
    ring: () => undefined,
    burst: (_x, _y, dx, dy) => {
      calls.push(`burst:${String(dx)}:${String(dy)}`);
    },
    flash: () => undefined,
    shake: () => undefined,
    vibrate: (pattern) => {
      if (mutateVibration) (pattern as number[])[0] = 999;
    },
    sound: (cue) => {
      calls.push(`sound:${cue}`);
    },
    restoreStageZero: () => {
      calls.push("stage0");
    },
    restorePlayer: () => {
      calls.push("restore-player");
    },
    voidMix: () => undefined,
    musicDuck: () => undefined,
    win: (campaign) => {
      calls.push(`win:${String(campaign)}`);
    },
  };
}

const IDLE: FinaleStepInput = { blades: [], standing: true, threw: false, epilogueShowing: true };

function runtimeOver(
  owner: FinaleRuntimeState,
  calls: string[],
  overrides: Partial<FinaleRuntimeOptions> = {},
): ReturnType<typeof createFinaleRuntime> {
  return createFinaleRuntime({
    runtime: owner,
    run: () => ({ mode: "campaign", score: 900, runTime: 60, finalBossDeath: { x: 700, y: 250 } }),
    player: () => ({ x: 800, y: 300 }),
    blade: () => ({ tipVX: 3, tipVY: 4 }),
    intents: intents(calls),
    openEpilogue: () => {
      calls.push("epilogue");
    },
    prepareVictory: () => ({ isNew: true, earned: 50, coins: 10 }),
    win: (campaign) => {
      calls.push(`direct-win:${String(campaign)}`);
    },
    formatTime: () => "1:00",
    viewport: { width: 1600, height: 900 },
    perfectColor: () => "#fff",
    reducedMotion: () => false,
    lowGraphics: () => false,
    ...overrides,
  });
}

describe("portable finale runtime", () => {
  it("plays from the Source's death to the win on the combat step's ticks, with no press", () => {
    const owner = state();
    const calls: string[] = [];
    const prepareVictory = vi.fn(() => ({ isNew: true, earned: 50, coins: 10 }));
    const observed: (readonly FinaleIntent[])[] = [];
    const runtime = runtimeOver(owner, calls, {
      intents: intents(calls, true),
      observeIntents: (batch) => {
        observed.push(batch);
      },
      prepareVictory,
    });

    runtime.start();
    expect(prepareVictory).toHaveBeenCalledWith(true, true);
    expect(observed[0]).toEqual([
      { type: "begin-finale-lifecycle" },
      { type: "clear-combat" },
      { type: "freeze-void" },
      { type: "world-zoom", value: 0.8 },
      { type: "final-blade", active: true, restoredTrail: true },
      { type: "sound", cue: "final-silence" },
    ]);
    let ticks = 0;
    while (owner.finale !== null && ticks < 1000) {
      // The epilogue card shows from the tick after it opens until its end, here 20 ticks.
      const showing = calls.includes("epilogue") && calls.filter((entry) => entry === "tick").length < 20;
      if (calls.includes("epilogue")) calls.push("tick");
      runtime.step({ ...IDLE, epilogueShowing: showing });
      ticks++;
    }
    expect(owner.finale).toBeNull();
    expect(calls.filter((entry) => entry === "epilogue")).toHaveLength(1);
    expect(calls.filter((entry) => entry === "sound:final-relic")).toHaveLength(4);
    expect(calls.filter((entry) => entry === "sound:final-cut")).toHaveLength(3);
    expect(calls).toEqual(expect.arrayContaining(["stage0", "restore-player", "blade:false", "win:true"]));
    expect(calls.indexOf("win:true")).toBeGreaterThan(calls.indexOf("epilogue"));
    expect(observed.at(-1)).toEqual([
      { type: "final-blade", active: false },
      { type: "win-run", campaign: true },
    ]);
    expect(observed.every((batch) => Object.isFrozen(batch) && batch.every(Object.isFrozen))).toBe(true);
    const vibration = observed.flat().find((intent) => intent.type === "vibrate");
    expect(vibration?.type === "vibrate" && Object.isFrozen(vibration.pattern)).toBe(true);
  });

  it("restores a captured finale that then plays on exactly as the original", () => {
    const original = state();
    const originalCalls: string[] = [];
    const runtime = runtimeOver(original, originalCalls);
    runtime.start({ x: 700, y: 250 });
    for (let tick = 0; tick < 20; tick++) runtime.step(IDLE);
    const saved = runtime.capture();
    expect(saved).toMatchObject({ version: 2, state: { phase: "cut" } });

    const copy = state();
    const copyCalls: string[] = [];
    const restored = runtimeOver(copy, copyCalls);
    restored.stage(saved)?.install();
    expect(restored.capture()).toEqual(saved);
    for (let tick = 0; tick < 40; tick++) {
      runtime.step(IDLE);
      restored.step(IDLE);
      expect(copy.finale).toEqual(original.finale);
    }
    expect(copyCalls).toEqual(originalCalls.slice(originalCalls.length - copyCalls.length));
  });

  it("refuses a finale saved before it moved to the combat step, and one whose anchors do not match", () => {
    const owner = state();
    const runtime = runtimeOver(owner, []);
    runtime.start({ x: 700, y: 250 });
    const saved = runtime.capture();
    if (saved === null) throw new Error("no finale");
    expect(() => runtime.stage({ ...saved, version: 1 })).toThrow(/before cinematics PR 8/u);
    const moved = structuredClone(saved);
    const anchor = moved.state.anchors[0];
    if (anchor !== undefined) anchor.x += 1;
    expect(() => runtime.stage(moved)).toThrow(/anchors differ/u);
  });

  it("cancels a finale in progress without winning", () => {
    const owner = state();
    const calls: string[] = [];
    const runtime = runtimeOver(owner, calls);
    runtime.start();
    runtime.cancel();
    expect(owner.finale).toBeNull();
    expect(runtime.capture()).toBeNull();
    expect(calls).toContain("blade:false");
    expect(calls.some((entry) => entry.startsWith("win"))).toBe(false);
  });

  it("routes a non-campaign completion directly without starting a finale", () => {
    const owner = state();
    const win = vi.fn();
    const runtime = runtimeOver(owner, [], { run: () => ({ mode: "endless", score: 0, runTime: 0 }), win });

    runtime.start();

    expect(win).toHaveBeenCalledWith(false);
    expect(owner.finale).toBeNull();
  });
});
