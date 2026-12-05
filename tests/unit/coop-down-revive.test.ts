/**
 * Down and revive (MULTIPLAYER_PLAN.md step 2, PR 5b), in the production world with two players in Endless.
 * A player at 0 HP with no revive of their own goes down while a teammate stands: they take no input and no
 * damage, and no enemy takes them. A standing teammate within `REVIVE.radius` for `REVIVE.seconds` brings
 * them back. The run ends when the last standing player falls.
 */
import { describe, expect, it } from "vitest";

import { createProductionReplayComposition } from "../../src/app/world/detached/replay-composition";
import { CONFIG } from "../../src/config/game-config";
import type { CommandEnvelope } from "../../src/domain/envelopes";
import { INPUT_AXIS_SCALE } from "../../src/domain/input-scales";
import { REVIVE } from "../../src/gameplay/combat/combat-tail-runtime";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";
import type { GameAction } from "../../src/input/game-action";

const SEED = scenarioRunSeed("coop-down-revive");
const TICK_SECONDS = 1 / 120;

interface CoopPlayer {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  abilityRevives: number;
  down?: boolean;
  reviveT?: number;
  takeDamage(damage: number, fromX: number): string;
}

function coopWorld() {
  let ended = 0;
  const source = createProductionReplayComposition({
    runSeed: SEED,
    mode: "endless",
    weaponId: "sword",
    otherPlayers: [{ weapon: "sword" }],
    endRun: () => {
      ended += 1;
    },
  }).create(undefined);
  const { state, entities } = source.replay.world;
  const players = state.players() as unknown as CoopPlayer[];
  const [first, second] = players;
  if (first === undefined || second === undefined) throw new Error("the world holds two players");
  first.x = 300;
  second.x = 900;
  let tick = 0;
  let id = 0;
  /** Steps `count` ticks, giving the second player `action` on each. */
  const step = (count: number, secondAction?: GameAction): void => {
    for (let index = 0; index < count; index += 1) {
      tick += 1;
      const actions: CommandEnvelope<GameAction>[] =
        secondAction === undefined ? [] : [{ kind: "command", id: (id += 1), tick, player: 1, command: secondAction }];
      expect(source.simulation.advanceOne(actions).tick).toBe(tick);
    }
  };
  const seconds = (value: number): number => Math.round(value / TICK_SECONDS);
  const knockDown = (player: CoopPlayer): void => {
    player.abilityRevives = 0;
    player.hp = 0;
    step(1);
  };
  return { state, entities, first, second, step, seconds, knockDown, ended: () => ended };
}

describe("a player at 0 HP in co-op", () => {
  it("goes down while a teammate stands, and the run goes on", () => {
    const { second, step, knockDown, ended } = coopWorld();
    step(30);
    knockDown(second);
    expect(second.down).toBe(true);
    expect(second.hp).toBe(0);
    expect(ended()).toBe(0);
  });

  it("uses their own revive first", () => {
    const { second, step } = coopWorld();
    step(30);
    second.abilityRevives = 1;
    second.hp = 0;
    step(1);
    expect(second.down).not.toBe(true);
    expect(second.hp).toBe(Math.round(second.maxHp * 0.4));
  });

  it("takes no input and no damage while down", () => {
    const { second, step, seconds, knockDown } = coopWorld();
    step(seconds(1));
    const standing = second.x;
    step(seconds(1 / 2), { type: "move", x: INPUT_AXIS_SCALE, y: 0 });
    expect(second.x, "the same input moves a standing player").toBeGreaterThan(standing);
    knockDown(second);
    step(seconds(1));
    const x = second.x;
    step(seconds(1), { type: "move", x: INPUT_AXIS_SCALE, y: 0 });
    expect(second.x).toBe(x);
    expect(second.takeDamage(30, second.x - 10)).toBe("");
    expect(second.hp).toBe(0);
  });

  it("is not an enemy's target while a teammate stands", () => {
    const { state, entities, first, second, step, knockDown } = coopWorld();
    step(30);
    knockDown(second);
    const enemy = entities.createEnemy("charger", second.x + 60, CONFIG.world.groundY - 80, state.run() as never);
    const live = enemy as unknown as { spawnT: number; targetPlayer?: number };
    live.spawnT = 0;
    state.setEnemies([enemy]);
    step(2);
    expect(first.down).not.toBe(true);
    expect(live.targetPlayer).toBe(0);
  });

  it("stands again after a teammate stays close for the revive's time", () => {
    const { first, second, step, seconds, knockDown } = coopWorld();
    step(30);
    knockDown(second);
    first.x = second.x + REVIVE.radius / 2;
    step(seconds(REVIVE.seconds) - 10);
    expect(second.down).toBe(true);
    step(20);
    expect(second.down).toBe(false);
    expect(second.hp).toBe(Math.round(second.maxHp * REVIVE.hpFraction));
  });

  it("loses revive progress at the same rate while nobody is near", () => {
    const { first, second, step, seconds, knockDown } = coopWorld();
    step(30);
    knockDown(second);
    first.x = second.x + REVIVE.radius / 2;
    step(seconds(REVIVE.seconds / 2));
    expect(second.reviveT).toBeGreaterThan(0);
    first.x = second.x + REVIVE.radius * 4;
    step(seconds(REVIVE.seconds / 2) + 2);
    expect(second.reviveT).toBe(0);
    expect(second.down).toBe(true);
  });

  it("ends the run when the last standing player falls", () => {
    const { first, second, step, knockDown, ended } = coopWorld();
    step(30);
    knockDown(second);
    expect(ended()).toBe(0);
    knockDown(first);
    expect(first.down).not.toBe(true);
    expect(ended()).toBe(1);
  });

  it("ends the run once when both players fall on the same tick", () => {
    const { first, second, step, ended } = coopWorld();
    step(30);
    for (const player of [first, second]) {
      player.abilityRevives = 0;
      player.hp = 0;
    }
    step(1);
    expect(ended()).toBe(1);
    expect(second.down).not.toBe(true);
  });
});
