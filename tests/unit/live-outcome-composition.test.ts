import { describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ context: null as Record<string, unknown> | null }));

vi.mock("../../src/app/run/run-outcome-host", () => ({
  createLiveRunOutcomeHost: (context: Record<string, unknown>) => {
    captured.context = context;
  },
}));
vi.mock("../../src/gameplay/runtime/gameplay-event-publishers", () => ({
  createTearTerminalRunFactPublisher: () => vi.fn(),
}));

import { createLiveOutcomeComposition } from "../../src/app/run/outcome-composition";

describe("live outcome composition pending-finale persistence", () => {
  it("keeps the same semantic input through scored Campaign closure and stops it at actual finale termination", () => {
    const order: string[] = [],
      run = { mode: "campaign" };
    createLiveOutcomeComposition({
      dependencies: {
        GAMEPLAY_EVENTS: {},
        pendingFinalePersistence: { pending: () => null },
        Input: {
          stopSemanticRecording: () => {
            order.push("input-stopped");
          },
        },
      } as never,
      replays: {
        runEnded: () => {
          order.push("record-ended");
          return Promise.resolve(null);
        },
        shared: () => undefined,
      },
      run: () => run,
      cleanupBossActors: () => undefined,
      environment: { clear: () => undefined },
      lifecycle: { terminate: () => undefined },
    } as never);
    const context = captured.context as unknown as {
      endRecord(won: boolean): Promise<unknown>;
      terminate(outcome: "victory"): void;
    };
    void context.endRecord(true);
    expect(order).toEqual(["record-ended"]);
    context.terminate("victory");
    expect(order).toEqual(["record-ended", "input-stopped"]);
    run.mode = "endless";
    void context.endRecord(true);
    expect(order.slice(-2)).toEqual(["record-ended", "input-stopped"]);
  });
  it.each([
    ["defeat", "defeat"],
    ["victory", "boss-terminal"],
  ] as const)("cleans boss-local and environment ownership before %s termination", (outcome, environmentReason) => {
    const order: string[] = [];
    createLiveOutcomeComposition({
      dependencies: {
        GAMEPLAY_EVENTS: {},
        pendingFinalePersistence: { pending: () => null },
        Input: {
          stopSemanticRecording: () => {
            order.push("input");
          },
        },
      } as never,
      cleanupBossActors: () => {
        order.push("boss");
      },
      environment: {
        clear: (reason: string) => {
          order.push(`environment:${reason}`);
        },
      },
      lifecycle: {
        terminate: (reason: string) => {
          order.push(`lifecycle:${reason}`);
        },
      },
    } as never);
    const context = captured.context as unknown as { readonly terminate: (reason: "defeat" | "victory") => void };
    context.terminate(outcome);
    expect(order).toEqual(["boss", `environment:${environmentReason}`, `lifecycle:${outcome}`, "input"]);
  });

  it("cleans the active boss before retry starts a replacement run", () => {
    const order: string[] = [];
    createLiveOutcomeComposition({
      dependencies: {
        GAMEPLAY_EVENTS: {},
        pendingFinalePersistence: { pending: () => null },
        CG: {
          midgame: (callback: () => void) => {
            callback();
          },
        },
      } as never,
      run: () => ({ mode: "bossonly", diff: "normal" }),
      cleanupBossActors: () => {
        order.push("cleanup");
      },
      environment: {
        clear: () => {
          order.push("environment");
        },
      },
      startRun: () => {
        order.push("start");
      },
    } as never);
    const context = captured.context as unknown as { readonly restartCurrentRun: () => void };
    context.restartCurrentRun();
    expect(order).toEqual(["cleanup", "environment", "start"]);
  });

  it.each([false, true])("keeps local outcome persistence with an online room set to %s", async (online) => {
    const persist = vi.fn();
    const saveProfile = vi.fn();
    const clear = vi.fn();
    const pending = vi.fn(() => null);
    const recordDefeatProgress = vi.fn();
    const dailyBump = vi.fn();
    const achievementCheck = vi.fn();
    const push = vi.fn();
    const logEvent = vi.fn();
    const submitScore = vi.fn().mockResolvedValue(true);
    const finishRecording = vi.fn();
    const executeVictory = vi.fn();
    createLiveOutcomeComposition({
      dependencies: {
        GAMEPLAY_EVENTS: {},
        pendingFinalePersistence: { persist, saveProfile, clear, pending },
        outcomeDefeatProgressPersistence: { record: recordDefeatProgress },
        DAILY: { bump: dailyBump },
        Cloud: { push, logEvent, submitScore },
      } as never,
      onlineRun: () => online,
      run: () => ({}),
      achievementCheck,
      economyTelemetry: () => ({}),
      finishRecording,
      executeVictory,
    } as never);

    const context = captured.context as unknown as {
      readonly persistPendingFinale: (record: object) => void;
      readonly saveProfile: () => void;
      readonly clearPendingFinale: () => void;
      readonly pendingFinale: () => unknown;
      readonly recordDefeatProgress: (run: object, earned: number) => void;
      readonly submitScore: (board: object, score: object) => Promise<boolean>;
      readonly executeVictoryIntents: (intents: readonly object[]) => void;
      readonly pushCloud: () => void;
    };
    const record = { weapon: "sword" };
    context.persistPendingFinale(record);
    context.saveProfile();
    context.clearPendingFinale();
    context.recordDefeatProgress({ runTime: 19.8 }, 12);
    context.pushCloud();
    const board = { kind: "score", mode: "endless", difficulty: "normal" };
    const score = { score: 30, wave: 1, time: 19.8 };
    expect(await context.submitScore(board, score)).toBe(!online);
    const profile = { type: "profile-add", stat: "runs", value: 1 };
    const cloud = { type: "cloud-log", payload: {} };
    context.executeVictoryIntents([profile, cloud]);

    expect(persist).toHaveBeenCalledWith(record);
    expect(saveProfile).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledOnce();
    expect(context.pendingFinale()).toBeNull();
    expect(pending).toHaveBeenCalledOnce();
    expect(recordDefeatProgress).toHaveBeenCalledWith({ runTime: 19.8 });
    expect(dailyBump).toHaveBeenCalledWith("runs", 1);
    expect(achievementCheck).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledTimes(online ? 0 : 2);
    expect(logEvent).toHaveBeenCalledTimes(online ? 0 : 1);
    expect(submitScore).toHaveBeenCalledTimes(online ? 0 : 1);
    expect(executeVictory).toHaveBeenCalledWith(online ? [profile] : [profile, cloud]);
    expect(finishRecording).toHaveBeenCalledWith(false);
  });

  it("turns every durable terminal effect into a no-op for an active Ghost practice child", () => {
    const persist = vi.fn();
    const saveProfile = vi.fn();
    const clear = vi.fn();
    const push = vi.fn();
    const recordDefeatProgress = vi.fn();
    const dailyBump = vi.fn();
    const achievementCheck = vi.fn();
    const logEvent = vi.fn();
    const finishRecording = vi.fn();
    const executeVictory = vi.fn();
    createLiveOutcomeComposition({
      dependencies: {
        GAMEPLAY_EVENTS: {},
        pendingFinalePersistence: { persist, saveProfile, clear, pending: () => null },
        outcomeDefeatProgressPersistence: { record: recordDefeatProgress },
        DAILY: { bump: dailyBump },
        Cloud: { push, logEvent },
        META: { coins: () => 99 },
      } as never,
      achievementCheck,
      economyTelemetry: () => ({}),
      finishRecording,
      executeVictory,
      saveBest: vi.fn(() => true),
      awardCoins: vi.fn(() => 12),
      getBest: vi.fn(() => ({ wave: 0, score: 0, time: 0 })),
      practiceSession: { active: () => ({ id: "practice" }) },
    } as never);

    const context = captured.context as unknown as {
      readonly saveBest: (run: { mode: string; diff: string; wave: number; score: number; runTime: number }) => boolean;
      readonly awardCoins: (score: number) => number;
      readonly achievementTracking: () => boolean;
      readonly finishRecording: (won: boolean) => void;
      readonly recordDefeatProgress: (run: object, earned: number) => void;
      readonly executeVictoryIntents: (intents: readonly object[]) => void;
      readonly persistPendingFinale: (record: object) => void;
      readonly saveProfile: () => void;
      readonly clearPendingFinale: () => void;
      readonly pushCloud: () => void;
    };
    expect(context.saveBest({ mode: "endless", diff: "normal", wave: 2, score: 100, runTime: 20 })).toBe(false);
    expect(context.awardCoins(100)).toBe(0);
    context.finishRecording(false);
    context.finishRecording(true);
    expect(finishRecording).not.toHaveBeenCalled();
    expect(context.achievementTracking()).toBe(false);
    context.recordDefeatProgress({}, 0);
    context.executeVictoryIntents([{}]);
    context.persistPendingFinale({});
    context.saveProfile();
    context.clearPendingFinale();
    context.pushCloud();

    for (const effect of [
      persist,
      saveProfile,
      clear,
      push,
      recordDefeatProgress,
      dailyBump,
      achievementCheck,
      logEvent,
      finishRecording,
      executeVictory,
    ])
      expect(effect).not.toHaveBeenCalled();
  });
  it.each([
    ["a plain Endless run", { mode: "endless" }, {}, false, true],
    ["a campaign run (its defeat or final win)", { mode: "campaign" }, {}, false, true],
    ["a race (unranked, but kept)", { mode: "endless" }, { race: { score: 1, wave: 1, time: 1 } }, false, true],
    ["a Ghost practice child", { mode: "endless" }, {}, true, false],
  ] as const)(
    "ends the replay record of %s, keeping it for every run but practice",
    (_name, run, extra, practice, keep) => {
      const ended: unknown[] = [];
      createLiveOutcomeComposition({
        dependencies: {
          GAMEPLAY_EVENTS: {},
          pendingFinalePersistence: { pending: () => null },
          Input: { stopSemanticRecording: () => undefined },
        } as never,
        // The record reads the live run's totals when it closes.
        run: () => ({ ...run, ...extra, score: 120, wave: 3, runTime: 41 }),
        ...(practice ? { practiceSession: { active: () => ({ id: "practice" }) } } : {}),
        replays: {
          runEnded: (totals: () => unknown, kept: boolean) => {
            ended.push([totals(), kept]);
            return Promise.resolve(null);
          },
          shared: () => undefined,
        },
        cleanupBossActors: () => undefined,
        environment: { clear: () => undefined },
        lifecycle: { terminate: () => undefined },
      } as never);
      const context = captured.context as unknown as { endRecord(won: boolean): Promise<unknown> };
      void context.endRecord(false);
      expect(ended).toEqual([[{ score: 120, wave: 3, time: 41 }, keep]]);
    },
  );
});
