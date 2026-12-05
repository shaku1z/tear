/**
 * Difficulty for a team (MULTIPLAYER_PLAN.md step 2, PR 5c): a wave grows with each player after the first,
 * enemy count first and then a little health (`TEAM_SCALING` in src/gameplay/run/wave-rules.ts), and a boss,
 * which cannot come in greater numbers, takes more health. One player's waves are exactly as they were.
 */
import { describe, expect, it } from "vitest";

import { createProductionReplayComposition } from "../../src/app/world/detached/replay-composition";
import { CONFIG } from "../../src/config/game-config";
import { SeededRandom } from "../../src/domain/random";
import { PRESETS } from "../../src/gameplay/affixes";
import { BOSS_ROSTER } from "../../src/gameplay/run/content-director";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";
import type { RunMode } from "../../src/gameplay/run/session";
import {
  planNextWave,
  type PlannedWave,
  type WavePlanningState,
  type WaveStage,
} from "../../src/gameplay/run/wave-planner";
import { TEAM_SCALING, teamScale } from "../../src/gameplay/run/wave-rules";
import { STAGES } from "../../src/gameplay/stages";

const STAGE_INPUT: readonly WaveStage[] = STAGES.map((stage) => ({
  id: stage.id,
  name: stage.name,
  boss: stage.boss,
  pool: stage.pool.map(([kind, weight, unlockWave]) => ({ kind, weight, unlockWave: unlockWave ?? 1 })),
}));

/** Plans the wave after `wave` from the same seed, for `players` players at the given difficulty. */
function plan(mode: RunMode, wave: number, players: number, diffHp = 1, diffCount = 1): PlannedWave {
  const state: WavePlanningState = {
    mode,
    wave,
    diffHp,
    diffCount,
    ...(players === 1 ? {} : { players }),
    bossOrder: BOSS_ROSTER.map((boss) => boss.id),
    bossIdx: 0,
    bossesBeaten: 0,
    curBoss: null,
    currentStageIndex: mode === "campaign" ? Math.floor(wave / 10) : 0,
    biomeIdx: null,
    pendingBossOutro: null,
  };
  return planNextWave({
    state,
    tuning: CONFIG.run,
    stages: STAGE_INPUT,
    presets: PRESETS,
    random: new SeededRandom(`coop-difficulty-${mode}-${String(wave)}`),
    startDelay: CONFIG.run.startDelay,
    currentMultiplier: 1,
  });
}

const hasBoss = (planned: PlannedWave): boolean =>
  planned.state.spawnQueue.some((spec) => spec.type === "boss" || spec.type === "miniboss");
const MODES: readonly RunMode[] = ["endless", "campaign", "gauntlet"];
/** Every wave of the Gauntlet's six trials, and the first two stages of the others. */
const WAVES = 18;

describe("a wave for a team", () => {
  it("is a solo wave with the team's count and health folded into its difficulty, in every wave mode", () => {
    for (const mode of MODES)
      for (let wave = 0; wave < WAVES; wave += 1) {
        const solo = plan(mode, wave, 1);
        if (hasBoss(solo)) continue;
        const team = plan(mode, wave, 2);
        const folded = plan(
          mode,
          wave,
          1,
          teamScale(2, TEAM_SCALING.enemyHealth),
          teamScale(2, TEAM_SCALING.enemyCount),
        );
        expect(team.state.spawnQueue, `${mode} wave ${String(wave + 1)}`).toEqual(folded.state.spawnQueue);
        expect(team.state.spawnQueue.length, `${mode} wave ${String(wave + 1)}`).toBeGreaterThan(
          solo.state.spawnQueue.length,
        );
      }
  });

  it("gives a boss and a mini-boss the team's boss health, and a solo boss no field", () => {
    let bosses = 0;
    for (const mode of MODES)
      for (let wave = 0; wave < WAVES; wave += 1) {
        const solo = plan(mode, wave, 1);
        const team = plan(mode, wave, 2);
        for (const [index, spec] of solo.state.spawnQueue.entries()) {
          if (spec.type !== "boss" && spec.type !== "miniboss") continue;
          bosses += 1;
          expect(Object.keys(spec), `${mode} wave ${String(wave + 1)}`).not.toContain("hpScale");
          expect(team.state.spawnQueue[index]?.hpScale).toBe(teamScale(2, TEAM_SCALING.bossHealth));
        }
      }
    expect(bosses, "the waves planned include bosses and mini-bosses").toBeGreaterThan(3);
  });

  it("grows with each player after the first", () => {
    expect([1, 2, 3].map((players) => teamScale(players, TEAM_SCALING.enemyCount))).toEqual([
      1,
      1 + TEAM_SCALING.enemyCount,
      1 + 2 * TEAM_SCALING.enemyCount,
    ]);
  });
});

describe("a team's Endless run", () => {
  /** The first wave's enemies, queued and arrived, in a production world of `players` players. */
  function firstWave(players: number): number {
    const source = createProductionReplayComposition({
      runSeed: scenarioRunSeed("coop-difficulty"),
      mode: "endless",
      weaponId: "sword",
      otherPlayers: Array.from({ length: players - 1 }, () => ({ weapon: "sword" })),
    }).create(undefined);
    const { state } = source.replay.world;
    const run = state.run() as unknown as { wave: number; spawnQueue?: unknown[] };
    for (let tick = 0; tick < 120 * 10 && run.wave < 1; tick += 1) source.simulation.advanceOne([]);
    expect(run.wave, "the first wave starts").toBe(1);
    return (run.spawnQueue?.length ?? 0) + state.enemies().length;
  }

  it("meets more enemies with two players than with one", () => {
    const solo = firstWave(1);
    expect(firstWave(2)).toBe(Math.round(solo * teamScale(2, TEAM_SCALING.enemyCount)));
  });
});
