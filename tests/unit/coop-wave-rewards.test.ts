/**
 * Wave rewards for a team (MULTIPLAYER_PLAN.md step 2, PR 5d): after a wave each player picks their own reward,
 * rolled from their own upgrades and applied to them, and the next wave waits for the last pick. A pick
 * reaches the reward of the player whose action it is, in live play and in a replay (the detached step routes
 * it by the action's player). One player's reward is exactly as it was.
 */
import { describe, expect, it } from "vitest";

import { startDetachedTestRun } from "../support/detached-run-start";
import { createProductionWaveRewardRuntime } from "../../src/app/world/detached/wave-reward-runtime";
import { createProductionReplayWorld } from "../../src/app/world/detached/world-factory";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

type Owned = Readonly<Record<string, number>>;

/** A run of `players` players whose first wave has just been cleared, its reward open. */
function clearedFirstWave(players: number) {
  const otherPlayers = players === 1 ? [] : [{ weapon: "hammer" }];
  const replay = createProductionReplayWorld({
    runSeed: scenarioRunSeed("coop-wave-rewards"),
    mode: "endless",
    otherPlayers,
  });
  const runtime = createProductionWaveRewardRuntime(replay);
  startDetachedTestRun(replay, runtime, { otherPlayers });
  expect(replay.world.state.players()).toHaveLength(players);
  const run = replay.world.state.run();
  if (!run) throw new Error("run missing");
  run.spawnQueue = [];
  replay.world.state.setEnemies([]);
  runtime.update(1);
  const owned = (slot: number): Owned => ({
    ...(replay.world.state.players()[slot] as unknown as { mods: { owned: Owned } }).mods.owned,
  });
  return { replay, runtime, run, owned };
}

describe("a team's wave reward", () => {
  it("opens a draft for each player, and the next wave waits for both picks", () => {
    const { runtime, run, owned } = clearedFirstWave(2);
    const wave = run.wave;
    const first = runtime.reward.seat(0)?.snapshot();
    const second = runtime.reward.seat(1)?.snapshot();
    expect(first?.phase).toBe("draft");
    expect(second?.phase).toBe("draft");
    expect(runtime.screen()).toBe("draft");

    const firstChoice = first?.choices[0]?.id ?? "";
    expect(runtime.routeAction({ type: "draft-choice", choiceId: firstChoice }, 0)).toBe(true);
    expect(owned(0)[firstChoice]).toBeGreaterThan(0);
    // The second player is still choosing: their draft is the run's screen and no wave has started.
    expect(runtime.reward.seatScreen(0)).toBe("playing");
    expect(runtime.reward.seatScreen(1)).toBe("draft");
    expect(runtime.screen()).toBe("draft");
    expect(run.wave).toBe(wave);

    const secondChoice = second?.choices[0]?.id ?? "";
    const before = owned(0);
    expect(runtime.routeAction({ type: "draft-choice", choiceId: secondChoice }, 1)).toBe(true);
    expect(owned(1)[secondChoice]).toBeGreaterThan(0);
    expect(owned(0)).toEqual(before);
    expect(runtime.screen()).toBe("playing");
    expect(run.wave).toBe(wave + 1);
  });

  it("shows the team's screen for the player choosing now, so either controller picks for that player", () => {
    const { runtime, owned } = clearedFirstWave(2);
    const second = runtime.reward.seat(1)?.snapshot();
    expect(runtime.reward.chooser()).toBe(0);
    expect(runtime.reward.snapshot()).toEqual(runtime.reward.seat(0)?.snapshot());
    const firstChoice = runtime.reward.snapshot()?.choices[0]?.id ?? "";
    expect(runtime.routeAction({ type: "draft-choice", choiceId: firstChoice }, 0)).toBe(true);

    expect(runtime.reward.chooser()).toBe(1);
    expect(runtime.reward.snapshot()?.choices).toEqual(second?.choices);
    // A pick on the team's screen is the choosing player's, whichever controller made it.
    const secondChoice = second?.choices[0];
    if (secondChoice === undefined) throw new Error("no second draft");
    const before = owned(0);
    runtime.reward.selectDraft(0);
    expect(owned(1)[secondChoice.id]).toBeGreaterThan(0);
    expect(owned(0)).toEqual(before);
    expect(runtime.screen()).toBe("playing");
  });

  it("gives a pick only to its own player: one that is not on their draft does nothing", () => {
    const { runtime, owned } = clearedFirstWave(2);
    const offered = new Set(
      runtime.reward
        .seat(1)
        ?.snapshot()
        ?.choices.map((choice) => choice.id),
    );
    const notOffered = runtime.reward
      .seat(0)
      ?.snapshot()
      ?.choices.find((choice) => !offered.has(choice.id))?.id;
    if (notOffered === undefined) throw new Error("the two drafts offer the same choices; pick another seed");
    expect(runtime.routeAction({ type: "draft-choice", choiceId: notOffered }, 1)).toBe(false);
    expect(owned(1)[notOffered]).toBeUndefined();
    expect(runtime.reward.seatScreen(1)).toBe("draft");
  });

  it.each([0, 1])("releases a departed seat %i from the pending reward", (leaving) => {
    const { replay, runtime, run } = clearedFirstWave(2);
    const remaining = leaving === 0 ? 1 : 0;
    const wave = run.wave;
    const offer = runtime.reward.seat(remaining)?.snapshot()?.choices[0];
    if (!offer) throw new Error("Missing reward for the remaining seat");
    expect(runtime.routeAction({ type: "player-left" }, leaving)).toBe(true);
    expect(runtime.reward.seat(leaving)).toBeUndefined();
    expect(runtime.reward.chooser()).toBe(remaining);
    expect(replay.world.state.players()[leaving]?.departed).toBe(true);
    expect(runtime.routeAction({ type: "draft-choice", choiceId: offer.id }, remaining)).toBe(true);
    expect(runtime.screen()).toBe("playing");
    expect(run.wave).toBe(wave + 1);
  });

  it("is one player's reward exactly as before for a run of one", () => {
    const { runtime, run, owned } = clearedFirstWave(1);
    const wave = run.wave;
    expect(runtime.reward.seat(1)).toBeUndefined();
    const choice = runtime.reward.snapshot()?.choices[0]?.id ?? "";
    // A second player's pick has no reward to reach.
    expect(runtime.routeAction({ type: "draft-choice", choiceId: choice }, 1)).toBe(false);
    expect(runtime.routeAction({ type: "draft-choice", choiceId: choice }, 0)).toBe(true);
    expect(owned(0)[choice]).toBeGreaterThan(0);
    expect(runtime.screen()).toBe("playing");
    expect(run.wave).toBe(wave + 1);
  });
});
