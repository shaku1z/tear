import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config/game-config";
import { playerTuning, type PlayerTuning } from "../../src/config/player-tuning";
import {
  captureProductionReplayCheckpoint,
  createProductionReplayComposition,
} from "../../src/app/world/detached/replay-composition";
import { createTearWorldConfiguration } from "../../src/gameplay/runtime/tear-world-configuration";
import { UPGRADES, applyUpgrade, newMods, tierUp, type UpgradeApplyContext } from "../../src/gameplay/upgrades";
import { applyWeapon } from "../../src/gameplay/weapons";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

// MULTIPLAYER_PLAN.md step 2: each player owns their tuning. A weapon, an upgrade or a status one player
// takes or lands must never reach the other player, whichever of them acted first.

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

/** Both players' tuning after each takes their build, in the given order of players. */
function tuningAfter(order: readonly (0 | 1)[]): readonly [PlayerTuning, PlayerTuning] {
  const configuration = createTearWorldConfiguration(structuredClone(CONFIG));
  for (const index of order) {
    const build = BUILDS[index];
    const tuning = playerTuning(configuration.value, index);
    applyWeapon(tuning, build.weapon);
    const context: UpgradeApplyContext = {
      config: configuration.value,
      tuning,
      // These upgrades change only tuning and the owner's mods.
      player: {} as UpgradeApplyContext["player"],
      blade: {} as UpgradeApplyContext["blade"],
      mods: newMods(),
    };
    for (const [id, tier] of build.upgrades) {
      applyUpgrade(upgrade(id), context);
      for (let level = 1; level < tier; level++) tierUp(id, context);
    }
  }
  return [structuredClone(configuration.value.players[0]), structuredClone(configuration.value.players[1])];
}

describe("each player's own tuning", () => {
  it("keeps two players' builds apart, whichever player acts first", () => {
    const firstThenSecond = tuningAfter([0, 1]);
    const secondThenFirst = tuningAfter([1, 0]);
    expect(secondThenFirst).toEqual(firstThenSecond);

    const [first, second] = firstThenSecond;
    // Each player ends exactly where their build alone would leave them.
    expect(first).toEqual(tuningAfter([0])[0]);
    expect(second).toEqual(tuningAfter([1])[1]);
    // Cinder and Sunder are the first player's: the second keeps the base status strengths.
    expect(first.status.burnDps).toBe(30);
    expect(first.status.markMult).toBe(1.5);
    expect(second.status).toEqual(CONFIG.players[1].status);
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
    burnedByStrong.applyBurn(strong.status);
    burnedByPlain.applyBurn(plain.status);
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
