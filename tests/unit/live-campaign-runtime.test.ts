import { describe, expect, it, vi } from "vitest";
import { CampaignRuntimeState } from "../../src/gameplay/campaign/campaign-runtime-state";
import { createLiveCampaignRuntime } from "../../src/gameplay/campaign/campaign-runtime";
import { FinaleController } from "../../src/gameplay/campaign/finale-controller";

function story(): CampaignRuntimeState {
  return new CampaignRuntimeState(
    () =>
      new FinaleController({
        anchorRadius: 20,
        worldZoom: 0.8,
        silence: 0.1,
        wound: 0.1,
        relics: 0.1,
        cutAutoAt: 0.2,
        cutAutoStep: 0.1,
        cutSpeed: 10,
        restorationMin: 0.1,
        epilogueReveal: 0.1,
        rewardHold: 0.1,
      }),
  );
}

describe("live campaign runtime", () => {
  it("forwards the portable immutable finale intent batch without app-layer encoding", () => {
    const run = { mode: "campaign", score: 42, runTime: 3 };
    const observed: unknown[] = [];
    const order: string[] = [];
    const runtime = createLiveCampaignRuntime({
      runtime: story(),
      cinema: { start: () => undefined },
      run: () => run,
      player: () => ({ x: 10, y: 20, vx: 0, vy: 0, onGround: true }),
      blade: () => ({}),
      stageAt: () => null,
      setStageBeat: vi.fn(),
      finaleIntents: {
        beginLifecycle: () => {
          order.push("adapter");
        },
        clearCombat: vi.fn(),
        freezeVoid: vi.fn(),
        worldZoom: vi.fn(),
        finalBlade: vi.fn(),
        ring: vi.fn(),
        burst: vi.fn(),
        flash: vi.fn(),
        shake: vi.fn(),
        vibrate: vi.fn(),
        sound: vi.fn(),
        restoreStageZero: vi.fn(),
        restorePlayer: vi.fn(),
        voidMix: vi.fn(),
        musicDuck: vi.fn(),
        win: vi.fn(),
      },
      observeFinaleIntents: (batch) => {
        observed.push(batch);
        order.push("observer");
      },
      prepareVictory: () => ({ isNew: false, earned: 0, coins: 0 }),
      win: vi.fn(),
      formatTime: () => "0:03",
      viewport: { width: 1600, height: 900 },
      perfectColor: () => "#fff",
      reducedMotion: () => false,
      lowGraphics: () => false,
    });

    runtime.startAdventureFinale({ x: 30, y: 40 });

    expect(order.slice(0, 2)).toEqual(["observer", "adapter"]);
    expect(observed[0]).toEqual([
      { type: "begin-finale-lifecycle" },
      { type: "clear-combat" },
      { type: "freeze-void" },
      { type: "world-zoom", value: 0.8 },
      { type: "final-blade", active: true, restoredTrail: true },
    ]);
    expect(Object.isFrozen(observed[0])).toBe(true);
    expect((observed[0] as readonly unknown[]).every(Object.isFrozen)).toBe(true);
  });
});
