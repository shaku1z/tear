/**
 * Failure mode 5 of MULTIPLAYER_PLAN.md: credit goes to the wrong player.
 *
 * Scripted two-player scenarios in the production world. A kill must go to the player whose hit, shot or
 * status earned it, and run with that player acting, so their own kill upgrades fire and the other
 * player's do not. Each player's `onKill` hooks record what they were credited with. The rule is
 * `recordCredit` (src/gameplay/combat/player-targeting.ts) with the acting-player helpers in
 * src/gameplay/runtime/tear-world-context.ts.
 */
import { describe, expect, it } from "vitest";

import { createProductionReplayComposition } from "../../src/app/world/detached/replay-composition";
import { CONFIG } from "../../src/config/game-config";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";
import { asPlayer, forEachPlayer } from "../../src/gameplay/runtime/tear-world-context";

const SEED = scenarioRunSeed("kill-credit");
const ENEMY_X = 1100;

interface CreditPlayer {
  x: number;
  slot: number;
  tuning: (typeof CONFIG.players)[number];
  mods: { onKill: ((event: { enemy?: unknown }) => void)[]; cinderSlow?: boolean };
}

interface CreditEnemy {
  x: number;
  y: number;
  hp: number;
  dead: boolean;
  dying?: boolean;
  spawnT: number;
  slowStatus: number;
  bleedBy?: number;
  burnBy?: number;
  deathBy?: number;
  applyBurn(status: CreditPlayer["tuning"]["status"], by: number): void;
  applyBleed(stacks: number, status: CreditPlayer["tuning"]["status"], by: number): void;
}

interface CreditShot {
  x: number;
  y: number;
  dead: boolean;
  shotBy?: number;
  deflect(dx: number, dy: number, speed: number, perfect: boolean, boost: number, by: number): void;
}

/** A two-player playground with both players parked far from the enemies, and each player's kills. */
function twoPlayerWorld() {
  const source = createProductionReplayComposition({
    runSeed: SEED,
    mode: "playground",
    weaponId: "sword",
    otherPlayers: [{ weapon: "sword" }],
  }).create(undefined);
  const { state, entities } = source.replay.world;
  const run = state.run();
  if (run === null) throw new Error("no co-op run");
  const players = state.players() as unknown as CreditPlayer[];
  expect(players.map((player) => player.slot)).toEqual([0, 1]);
  const kills: unknown[][] = players.map(() => []);
  players.forEach((player, index) => {
    player.x = 60 + index * 40;
    player.mods.onKill.push((event) => kills[index]?.push(event.enemy));
  });
  const spawn = (kind: string, hp: number): CreditEnemy => {
    const enemy = entities.createEnemy(kind, ENEMY_X, CONFIG.world.groundY - 80, run);
    const live = enemy as unknown as CreditEnemy;
    live.spawnT = 0;
    live.hp = hp;
    state.setEnemies([...state.enemies(), enemy]);
    return live;
  };
  const shoot = (x: number, y: number): CreditShot => {
    const shot = entities.createProjectile(x, y, 0, 0);
    state.setProjectiles([...state.projectiles(), shot]);
    return shot;
  };
  /** Steps until `done`, at most `seconds` of play; true when it happened. */
  const stepUntil = (done: () => boolean, seconds: number): boolean => {
    for (let tick = 0; tick < seconds * 120; tick += 1) {
      if (done()) return true;
      source.simulation.advanceOne([]);
    }
    return done();
  };
  return {
    players,
    kills,
    spawn,
    shoot,
    stepUntil,
    run,
    scorePerKill: source.replay.configuration.value.run.scorePerKill,
    style: (slot: number, kind: string) => {
      asPlayer(state, slot, () => {
        source.combat.collision.addStyle(kind);
      });
    },
  };
}

function playerAt(players: readonly CreditPlayer[], slot: number): CreditPlayer {
  const player = players[slot];
  if (player === undefined) throw new Error(`no player in slot ${String(slot)}`);
  return player;
}

describe("a kill goes to the player who earned it", () => {
  it("credits each burn kill once to its owner and adds each owner's points to the shared score", () => {
    const { players, kills, spawn, stepUntil, run, scorePerKill } = twoPlayerWorld();
    const first = playerAt(players, 0);
    const second = playerAt(players, 1);
    first.tuning.score.scoreMult = 2;
    second.tuning.score.scoreMult = 3;
    const firstEnemy = spawn("charger", 1);
    firstEnemy.applyBurn(first.tuning.status, first.slot);
    expect(stepUntil(() => firstEnemy.dead, 2)).toBe(true);
    const firstPoints = Math.round(scorePerKill * run.wave * run.mult * first.tuning.score.scoreMult * run.scoreMod);
    expect(run.waveKills).toBe(1);
    expect(run.score).toBe(firstPoints);
    expect(kills).toEqual([[firstEnemy], []]);

    const secondEnemy = spawn("charger", 1);
    secondEnemy.applyBurn(second.tuning.status, second.slot);
    expect(secondEnemy.burnBy).toBe(second.slot);
    expect(stepUntil(() => secondEnemy.dead, 2)).toBe(true);
    const secondPoints = Math.round(scorePerKill * run.wave * run.mult * second.tuning.score.scoreMult * run.scoreMod);
    expect(run.waveKills).toBe(2);
    expect(run.score).toBe(firstPoints + secondPoints);
    expect(kills).toEqual([[firstEnemy], [secondEnemy]]);
  });

  it("adds different tricks from both players to one team combo", () => {
    const { players, run, style } = twoPlayerWorld();
    const first = playerAt(players, 0).tuning.trick;
    const second = playerAt(players, 1).tuning.trick;
    const firstPoints = first.pts.parry * first.variety;
    const secondPoints = second.pts.launch * second.variety;
    style(0, "parry");
    expect(run.combo).toBe(firstPoints);
    style(1, "launch");
    expect(run.combo).toBe(firstPoints + secondPoints);
  });

  it("a bleed's kill goes to the player who put it on", () => {
    const { players, kills, spawn, stepUntil } = twoPlayerWorld();
    const enemy = spawn("charger", 1);
    enemy.applyBleed(3, playerAt(players, 1).tuning.status, 1);
    expect(enemy.bleedBy).toBe(1);
    expect(
      stepUntil(() => enemy.dead, 2),
      "the bleed kills",
    ).toBe(true);
    expect(kills[1]).toEqual([enemy]);
    expect(kills[0]).toEqual([]);
  });

  it("the first player's burn writes no credit field, so a solo enemy's state is as it was", () => {
    const { players, kills, spawn, stepUntil } = twoPlayerWorld();
    const enemy = spawn("charger", 1);
    enemy.applyBurn(playerAt(players, 0).tuning.status, 0);
    expect(
      stepUntil(() => enemy.dead, 2),
      "the burn kills",
    ).toBe(true);
    expect(kills[0]).toEqual([enemy]);
    expect(kills[1]).toEqual([]);
    expect(Object.keys(enemy)).not.toContain("burnBy");
    expect(Object.keys(enemy)).not.toContain("deathBy");
  });

  it("a status takes the slot of the last player to put it on", () => {
    const { players, spawn } = twoPlayerWorld();
    const enemy = spawn("charger", 500);
    enemy.applyBurn(playerAt(players, 1).tuning.status, 1);
    enemy.applyBurn(playerAt(players, 0).tuning.status, 0);
    expect(enemy.burnBy).toBe(0);
  });

  it("a boss whose death a status starts keeps the slot through its death and resolves as that player", () => {
    const { players, kills, spawn, stepUntil } = twoPlayerWorld();
    const boss = spawn("warden", 1);
    // In its last phase, where its death is no longer locked (warden.ts `_deathLocked`).
    Object.assign(boss, { phaseMarker: 3 });
    boss.applyBurn(playerAt(players, 1).tuning.status, 1);
    expect(
      stepUntil(() => boss.dying === true || boss.dead, 2),
      "the burn starts the death",
    ).toBe(true);
    expect(boss.deathBy).toBe(1);
    expect(
      stepUntil(() => boss.dead, 10),
      "the death ends",
    ).toBe(true);
    expect(kills[1]).toEqual([boss]);
    expect(kills[0]).toEqual([]);
  });

  it("a shot a player turned kills for them", () => {
    const { kills, spawn, shoot, stepUntil } = twoPlayerWorld();
    const enemy = spawn("charger", 1);
    const shot = shoot(enemy.x - 120, enemy.y);
    shot.deflect(1, 0, 900, false, 1, 1);
    expect(shot.shotBy).toBe(1);
    expect(
      stepUntil(() => enemy.dead, 1),
      "the shot kills",
    ).toBe(true);
    expect(kills[1]).toEqual([enemy]);
    expect(kills[0]).toEqual([]);
  });

  it("the burner's own Cinder slows what they burn, not the other player's", () => {
    const { players, spawn, stepUntil } = twoPlayerWorld();
    playerAt(players, 1).mods.cinderSlow = true;
    const burnedBySecond = spawn("charger", 500);
    const burnedByFirst = spawn("charger", 500);
    burnedBySecond.applyBurn(playerAt(players, 1).tuning.status, 1);
    burnedByFirst.applyBurn(playerAt(players, 0).tuning.status, 0);
    stepUntil(() => false, 1 / 60);
    expect(burnedBySecond.slowStatus).toBe(0.65);
    expect(burnedByFirst.slowStatus).toBe(1);
  });
});

describe("a death that starts while a player acts", () => {
  /** A world of `count` players and one enemy that starts dying inside `step`. */
  function actingWorld(count: number) {
    const enemy: { dead: boolean; dying: boolean; deathBy?: number } = { dead: false, dying: false };
    let acting = 0;
    const state = {
      players: () => Array.from({ length: count }, () => ({})),
      enemies: () => [enemy],
      actingPlayer: () => acting,
      setActingPlayer: (index: number) => {
        acting = index;
      },
    };
    return { enemy, state };
  }

  it("is that player's: a boss keeps their slot", () => {
    const { enemy, state } = actingWorld(2);
    forEachPlayer(state, (index) => {
      if (index === 1) enemy.dying = true;
    });
    expect(enemy.deathBy).toBe(1);
  });

  it("is the first player's when they act, with no field written", () => {
    const { enemy, state } = actingWorld(2);
    forEachPlayer(state, (index) => {
      if (index === 0) enemy.dying = true;
    });
    expect(Object.keys(enemy)).not.toContain("deathBy");
  });

  it("keeps the slot of the player it started under, not a later one", () => {
    const { enemy, state } = actingWorld(3);
    forEachPlayer(state, (index) => {
      if (index === 1) enemy.dying = true;
    });
    asPlayer(state, 2, () => undefined);
    expect(enemy.deathBy).toBe(1);
  });
});
