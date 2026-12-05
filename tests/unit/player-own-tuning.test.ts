import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config/game-config";
import type { PlayerTuning } from "../../src/config/player-tuning";
import {
  captureProductionReplayCheckpoint,
  createProductionReplayComposition,
} from "../../src/app/world/detached/replay-composition";
import type { GamePlayer } from "../../src/gameplay/runtime/game-runtime-state";
import { UPGRADE_HOOK_BINDINGS, upgradeHookIdentity } from "../../src/gameplay/upgrade-hooks";
import { UPGRADES, applyUpgrade, tierUp, type UpgradeApplyContext } from "../../src/gameplay/upgrades";
import { applyWeapon } from "../../src/gameplay/weapons";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

// MULTIPLAYER_PLAN.md step 2: each player owns their tuning and their upgrades. A weapon, an upgrade or a
// status one player takes or lands must never reach the other player, whichever of them acted first.

type Build = Readonly<{ weapon: string; upgrades: readonly (readonly [string, number])[] }>;

const BUILDS: readonly [Build, Build] = [
  {
    weapon: "hammer",
    upgrades: [
      ["keen_edge", 1],
      ["cinder", 2],
      ["sunder", 3],
    ],
  },
  { weapon: "riftlock", upgrades: [["keen_edge", 1]] },
];

function upgrade(id: string) {
  const found = UPGRADES.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`fixture needs the ${id} upgrade`);
  return found;
}

/** What a player owns: their tuning record and their upgrades (counts, tiers and bound hooks). */
type Owned = Readonly<{ tuning: PlayerTuning; owned: object; tier: object; hooks: object }>;

function owned(player: GamePlayer): Owned {
  const hooks = Object.fromEntries(
    UPGRADE_HOOK_BINDINGS.map(({ hook }) => [hook, player.mods[hook].map(upgradeHookIdentity)]),
  );
  return {
    tuning: structuredClone(player.tuning),
    owned: { ...player.mods.owned },
    tier: { ...player.mods.tier },
    hooks,
  };
}

/** Both players after each takes their build in the given order, built by the production world. */
function buildsAfter(order: readonly (0 | 1)[]): readonly [Owned, Owned] {
  const { replay } = createProductionReplayComposition({
    runSeed: scenarioRunSeed("player-own-builds"),
    mode: "endless",
  }).create(undefined);
  const players = [0, 1].map((index) => replay.world.entities.createPlayer(0, 0, index));
  const blades = [0, 1].map((index) => replay.world.entities.createBlade(index));
  for (const index of order) {
    const build = BUILDS[index];
    const player = players[index],
      blade = blades[index];
    if (player === undefined || blade === undefined) throw new Error("fixture needs two players");
    applyWeapon(player.tuning, build.weapon);
    const context: UpgradeApplyContext = {
      config: replay.configuration.value,
      tuning: player.tuning,
      player,
      blade,
      mods: player.mods,
    };
    for (const [id, tier] of build.upgrades) {
      applyUpgrade(upgrade(id), context);
      for (let level = 1; level < tier; level++) tierUp(id, context);
    }
  }
  const [first, second] = players;
  if (first === undefined || second === undefined) throw new Error("fixture needs two players");
  return [owned(first), owned(second)];
}

describe("each player's own tuning", () => {
  it("keeps two players' builds apart, tuning and upgrades, whichever player acts first", () => {
    const firstThenSecond = buildsAfter([0, 1]);
    const secondThenFirst = buildsAfter([1, 0]);
    expect(secondThenFirst).toEqual(firstThenSecond);

    const [first, second] = firstThenSecond;
    // Each player ends exactly where their build alone would leave them.
    expect(first).toEqual(buildsAfter([0])[0]);
    expect(second).toEqual(buildsAfter([1])[1]);
    // Cinder and Sunder are the first player's: the second keeps the base status strengths.
    expect(first.tuning.status.burnDps).toBe(30);
    expect(first.tuning.status.markMult).toBe(1.5);
    expect(second.tuning.status).toEqual(CONFIG.players[1].status);
    // Each player holds only their own upgrades, and Sunder's hook is bound for the first player alone.
    expect(first.owned).toEqual({ keen_edge: 1, cinder: 1, sunder: 1 });
    expect(second.owned).toEqual({ keen_edge: 1 });
    expect(first.hooks).toMatchObject({ onHit: ["sunder"] });
    expect(second.hooks).toMatchObject({ onHit: [] });
    expect(first).not.toEqual(second);
  });

  it("gives a status the strength of the player who put it on", () => {
    const host = createProductionReplayComposition({
      runSeed: scenarioRunSeed("player-own-tuning"),
      mode: "endless",
    }).create(undefined);
    const { replay } = host;
    const run = replay.world.state.run();
    if (run === null) throw new Error("fixture run missing");
    const strong = structuredClone(replay.configuration.value.players[0]);
    strong.status.burnDps = 34;
    strong.status.markMult = 1.5;
    const plain = replay.configuration.value.players[1];
    const burnedByStrong = replay.world.entities.createEnemy("charger", 400, 700, run);
    const burnedByPlain = replay.world.entities.createEnemy("charger", 800, 700, run);
    burnedByStrong.applyBurn(strong.status, 0);
    burnedByPlain.applyBurn(plain.status, 1);
    burnedByStrong.applyMark(strong.status);
    burnedByPlain.applyMark(plain.status);
    expect([burnedByStrong.burnDps, burnedByStrong.markMult]).toEqual([34, 1.5]);
    expect([burnedByPlain.burnDps, burnedByPlain.markMult]).toEqual([plain.status.burnDps, plain.status.markMult]);
    // A weaker mark landing on a marked enemy leaves the stronger one in place.
    burnedByStrong.applyMark(plain.status);
    expect(burnedByStrong.markMult).toBe(1.5);
  });

  it("keeps a restored player and blade on the world's own tuning record", () => {
    const composition = createProductionReplayComposition({
      runSeed: scenarioRunSeed("player-own-tuning-restore"),
      mode: "endless",
    });
    const source = composition.create(undefined);
    const checkpoint = captureProductionReplayCheckpoint(source.replay, source.combat, source.waveReward, "play");
    const restored = composition.create(checkpoint.snapshot);
    const player = restored.replay.world.state.player();
    const blade = restored.replay.world.state.blade();
    const own = restored.replay.configuration.value.players[0];
    expect(player?.tuning).toBe(own);
    expect((blade as { tuning?: PlayerTuning } | undefined)?.tuning).toBe(own);
  });
});
