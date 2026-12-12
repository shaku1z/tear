import { describe, expect, it, vi } from "vitest";
import { createRewardRuntime, createTeamRewardRuntime, rewardPicks } from "../../src/gameplay/run/reward-runtime";

describe("live reward runtime", () => {
  it("owns controller replacement and persists draft transitions through its ports", () => {
    const run = {
      mode: "endless" as const,
      wave: 4,
      specialBlock: -1,
      specialsOffered: 0,
      reservedUpgrade: null,
    };
    const mods = { draftRerolls: 1, tier: {}, expandedDraft: false, reservePick: false, owned: {} };
    const setScreen = vi.fn();
    const applyUpgrade = vi.fn();
    const runtime = createRewardRuntime({
      run: () => run,
      playerMods: () => mods,
      roll: () => [{ id: "power" }, { id: "dash" }, { id: "storm", tiers: [{}] }],
      transitionPorts: {
        applyUpgrade,
        tierUp: vi.fn(),
        emitLoadout: vi.fn(),
        rewardEffect: vi.fn(),
        consumeInput: vi.fn(),
        resetUi: vi.fn(),
        setScreen,
        startNextWave: vi.fn(),
        requestPointer: vi.fn(),
      },
    });
    expect(runtime.snapshot()).toBeNull();
    runtime.openDraft();
    expect(runtime.snapshot()).toMatchObject({ phase: "draft", wave: 4, rerolls: 1, specialsOffered: 1 });
    expect(setScreen).toHaveBeenCalledWith("draft");
    const capturedDraft = structuredClone(runtime.snapshot());
    runtime.reset();
    expect(runtime.snapshot()?.phase).toBe("idle");
    runtime.restore(capturedDraft);
    expect(runtime.snapshot()).toEqual(capturedDraft);
    runtime.selectDraft(0);
    expect(applyUpgrade).toHaveBeenCalledWith({ id: "power" });
    expect(runtime.snapshot()?.phase).toBe("complete");
  });

  it("safely ignores selection commands before initialization", () => {
    const run = {
      mode: "campaign" as const,
      wave: 1,
      specialBlock: -1,
      specialsOffered: 0,
      reservedUpgrade: null,
    };
    const mods = { draftRerolls: 0, tier: {}, owned: {} };
    const consumeInput = vi.fn();
    const runtime = createRewardRuntime({
      run: () => run,
      playerMods: () => mods,
      roll: () => [],
      transitionPorts: {
        applyUpgrade: vi.fn(),
        tierUp: vi.fn(),
        emitLoadout: vi.fn(),
        rewardEffect: vi.fn(),
        consumeInput,
        resetUi: vi.fn(),
        setScreen: vi.fn(),
        startNextWave: vi.fn(),
        requestPointer: vi.fn(),
      },
    });
    runtime.reroll();
    runtime.selectDraft(0);
    runtime.selectReserve(0);
    runtime.selectTier(0);
    expect(consumeInput).not.toHaveBeenCalled();
  });

  it("answers a team's reward before the run has players, as a menu reads it", () => {
    const run = { mode: "endless" as const, wave: 0, specialBlock: -1, specialsOffered: 0, reservedUpgrade: null };
    const runtime = createTeamRewardRuntime({
      run: () => run,
      seats: () => [],
      roll: () => [],
      tierChoices: () => [],
      transitionPorts: {
        emitLoadout: vi.fn(),
        consumeInput: vi.fn(),
        resetUi: vi.fn(),
        setScreen: vi.fn(),
        startNextWave: vi.fn(),
        requestPointer: vi.fn(),
      },
    });
    expect(runtime.snapshot()).toBeNull();
    expect(runtime.selection).toBeNull();
    expect(runtime.seat(0)).toBeUndefined();
    expect(runtime.tierUpCount()).toBe(0);
    runtime.selectDraft(0);
    expect(runtime.snapshot()).toBeNull();
  });

  it("online, shows each device its own player's reward at once, offered apart from the teammate's", () => {
    const run = { mode: "endless" as const, wave: 3, specialBlock: -1, specialsOffered: 2, reservedUpgrade: null };
    const seat = () => ({
      mods: { draftRerolls: 0, tier: {}, expandedDraft: false, reservePick: false, owned: {} },
      applyUpgrade: vi.fn(),
      tierUp: vi.fn(),
      rewardEffect: vi.fn(),
    });
    const team = (pool: readonly string[]) => {
      const setScreen = vi.fn();
      const startNextWave = vi.fn();
      const seats = [seat(), seat()];
      const runtime = createTeamRewardRuntime<{ id: string }>({
        run: () => run,
        seats: () => seats,
        ownSeat: () => 1,
        roll: (_slot, request) =>
          pool
            .filter((id) => !request.excludeIds.includes(id))
            .slice(0, request.count)
            .map((id) => ({ id })),
        tierChoices: () => [],
        transitionPorts: {
          emitLoadout: vi.fn(),
          consumeInput: vi.fn(),
          resetUi: vi.fn(),
          setScreen,
          startNextWave,
          requestPointer: vi.fn(),
        },
      });
      runtime.openDraft();
      const offer = (slot: number) =>
        runtime
          .seat(slot)
          ?.snapshot()
          ?.choices.map(({ id }) => id);
      return { runtime, setScreen, startNextWave, offer };
    };
    const { runtime, setScreen, startNextWave, offer } = team(["a", "b", "c", "d", "e", "f"]);
    expect([offer(0), offer(1)]).toEqual([
      ["a", "b", "c"],
      ["d", "e", "f"],
    ]);
    // This device drives and shows player 2's reward, open at the same time as player 1's.
    expect(runtime.chooser()).toBe(1);
    expect(runtime.snapshot()).toEqual(runtime.seat(1)?.snapshot());
    expect(rewardPicks(runtime.snapshot())).toEqual([0, 1, 2].map((index) => ({ kind: "draft", index })));
    // The teammate picks first: this player's draft stays, and the wave waits for them.
    runtime.seat(0)?.selectDraft(0);
    expect(setScreen).toHaveBeenLastCalledWith("draft");
    expect(startNextWave).not.toHaveBeenCalled();
    runtime.selectDraft(2);
    expect(setScreen).toHaveBeenLastCalledWith("playing");
    expect(startNextWave).toHaveBeenCalledOnce();
    expect(rewardPicks(runtime.snapshot())).toEqual([]);
    // Too few cards to offer apart: the second player is offered from the whole pool.
    expect(team(["a", "b", "c", "d"]).offer(1)).toEqual(["a", "b", "c"]);
  });
});
