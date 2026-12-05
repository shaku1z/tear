/**
 * Failure mode 4 of MULTIPLAYER_PLAN.md: a boss or enemy still assumes one player.
 *
 * A rule over every enemy, support and boss the world can build (`TEAR_WORLD_ENTITY_FACTORY_IDS`). Each one
 * fights in the production world with two players: one near it, one standing far away. The same fight runs
 * twice, once with the near player listed second and once with them listed first. Whatever the enemy aims at
 * and whatever hits the near player must not depend on where that player is in the list, so the two runs
 * must match tick by tick. Any code that reads the first player instead of the targeting rule
 * (`pickEnemyTarget`) makes them differ. Each one fights on its home stage, so the stage objects it brings or
 * meets there (snares, cages, Bloom Wells, Aurora Tracks, contact damage) are held to the same rule. A new
 * enemy or boss is covered without adding a case here.
 */
import { describe, expect, it } from "vitest";

import { createProductionReplayComposition } from "../../src/app/world/detached/replay-composition";
import { CONFIG } from "../../src/config/game-config";
import { bossStageOwner } from "../../src/gameplay/run/boss-definitions";
import { ENEMY_HOME_STAGE } from "../../src/gameplay/run/content-director";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";
import { PLAYGROUND_RUNTIME_STAGE_IDS, STAGE_BOSS_HOME, type StageId } from "../../src/gameplay/stages";
import { TEAR_WORLD_ENTITY_FACTORY_IDS } from "../../src/gameplay/runtime/tear-world-entity-construction";

const SEED = scenarioRunSeed("enemy-targeting-rule");
const TICKS = 8 * 120;
const NEAR_X = 760;
const FAR_X = 60;
const ENEMY_X = 1060;

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  hh: number;
}

/** The stage a kind fights on in the game: an enemy's home, a boss's own arena, else the first stage. */
function homeStage(kind: string): StageId {
  const enemyHome = (ENEMY_HOME_STAGE as Readonly<Record<string, StageId | undefined>>)[kind];
  if (enemyHome !== undefined) return enemyHome;
  const owner = bossStageOwner(kind);
  const bossHome = PLAYGROUND_RUNTIME_STAGE_IDS.find((id) => STAGE_BOSS_HOME[id] === owner);
  return bossHome ?? PLAYGROUND_RUNTIME_STAGE_IDS[0] ?? "grounds";
}

const round = (value: number): number => Math.round(value * 1000) / 1000;
const body = (entity: Body): string =>
  [entity.x, entity.y, entity.vx, entity.vy, entity.hp].map((value) => String(round(value))).join(",");

/** One fight; each row names players as near and far, never by index. */
function fight(kind: string, nearIndex: 0 | 1): readonly string[] {
  const source = createProductionReplayComposition({
    runSeed: SEED,
    mode: "playground",
    weaponId: "sword",
    otherPlayers: [{ weapon: "sword" }],
  }).create(undefined);
  source.replay.loadStage(PLAYGROUND_RUNTIME_STAGE_IDS.indexOf(homeStage(kind)), "stage-transition");
  const { state, entities } = source.replay.world;
  const players = state.players() as unknown as Body[];
  expect(players).toHaveLength(2);
  const near = players[nearIndex];
  const far = players[1 - nearIndex];
  if (near === undefined || far === undefined) throw new Error("the world holds two players");
  near.x = NEAR_X;
  far.x = FAR_X;
  const run = state.run();
  const enemy = entities.createEnemy(kind, ENEMY_X, CONFIG.world.groundY - 80, run as never) as unknown as Body & {
    targetPlayer?: number;
    dead?: boolean;
  };
  state.setEnemies([enemy as never]);
  const rows: string[] = [];
  for (let tick = 1; tick <= TICKS; tick += 1) {
    source.simulation.advanceOne([]);
    const target = enemy.targetPlayer;
    const aims = target === undefined ? "unset" : target === nearIndex ? "near" : "far";
    const enemies = state.enemies() as unknown as Body[];
    const projectiles = state.projectiles() as unknown as Body[];
    rows.push(
      [
        `tick ${String(tick)}`,
        `aims ${aims}`,
        `near ${body(near)}`,
        `far ${body(far)}`,
        `enemies ${enemies.map(body).join(";")}`,
        `shots ${projectiles.map(body).join(";")}`,
      ].join(" | "),
    );
  }
  return rows;
}

describe("every enemy and boss takes its target from the targeting rule", () => {
  it.each(TEAR_WORLD_ENTITY_FACTORY_IDS)(
    "%s fights the near player on its home stage wherever they are in the list",
    (kind) => {
      const second = fight(kind, 1);
      const first = fight(kind, 0);
      const differs = second.findIndex((row, index) => row !== first[index]);
      expect(differs === -1 ? null : { second: second[differs], first: first[differs] }).toBeNull();
      expect(second.some((row) => row.includes("aims near"))).toBe(true);
    },
  );
});
