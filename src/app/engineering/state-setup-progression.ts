import { planRunStart, type DifficultyStartDefinition } from "../../gameplay/run/run-start-plan";
import { replayProgressionConfiguration, type TearProgressionReplayResult } from "../../tearbench/progression-replay";
import type { TearProgressionLedger } from "../../tearbench/progression-ledger";
import { PRODUCTION_CONFIGURATION_REVISION } from "../../tearbench/progression-synthesis-policy";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { LiveGameHostState } from "../world/game-host-state";
import type { TearWorldConfiguration } from "../../gameplay/runtime/tear-world-configuration";

export interface LiveStateSetupProgressionOptions {
  readonly dependencies: GameRuntimeDependencies;
  readonly state: LiveGameHostState;
  readonly configuration: TearWorldConfiguration<GameRuntimeDependencies["CONFIG"]>;
}

/** Applies a canonical ledger through the same production mutation functions used by live rewards. */
export function replayLiveStateSetupProgression(
  options: LiveStateSetupProgressionOptions,
  ledger: TearProgressionLedger,
): TearProgressionReplayResult {
  const d = options.dependencies;
  const run = options.state.run();
  const player = options.state.player();
  const blade = options.state.blade();
  if (run === null || player === undefined || blade === undefined) {
    throw new Error("live progression replay requires an active run");
  }
  return replayProgressionConfiguration(ledger, {
    resetConfiguration(revision) {
      if (revision !== PRODUCTION_CONFIGURATION_REVISION) {
        throw new TypeError("progression ledger configuration revision is not current");
      }
      options.configuration.resetToBase();
    },
    setupRun(mode, difficulty) {
      if (run.mode !== mode) throw new TypeError(`active mode ${run.mode} does not match ledger mode ${mode}`);
      const definitions = d.CONFIG.difficulties.map((entry): DifficultyStartDefinition => ({
        id: entry.id,
        ...(entry.oneHit === undefined ? {} : { oneHit: entry.oneHit }),
        mods: entry.mods,
      }));
      const plan = planRunStart(difficulty, definitions, d.REMOTE);
      run.diff = plan.difficulty;
      run.diffDmg = plan.playerDamageMultiplier;
      run.coinMod = plan.scaling.coin;
      run.scoreMod = plan.scaling.score;
      run.diffHp = plan.scaling.enemyHp;
      run.diffCount = plan.scaling.enemyCount;
      player.oneHit = plan.oneHit;
      player.tuning.player.dmgTakenMult *= plan.playerDamageMultiplier;
    },
    selectWeapon(weaponId) {
      const weapon = d.applyWeapon(player.tuning, weaponId);
      run.weaponId = weapon.id;
      blade.weapon = weapon;
      blade.model = weapon.model;
    },
    applyMeta(id, value) {
      if (value !== 0) throw new TypeError(`live State Setup does not invent unsupported meta mutation ${id}`);
    },
    applyDraft(id, occurrence) {
      const upgrade = d.UPGRADES.find((entry) => entry.id === id);
      if (upgrade === undefined) throw new TypeError(`unknown live upgrade ${id}`);
      if ((player.mods.owned[id] ?? 0) + 1 !== occurrence) {
        throw new TypeError(`live occurrence for ${id} does not match canonical ledger`);
      }
      d.applyUpgrade(upgrade, {
        config: options.configuration.value,
        tuning: player.tuning,
        player,
        blade,
        mods: player.mods,
      });
    },
    applyTier(id, tier) {
      const before = player.mods.tier[id] ?? 1;
      d.tierUp(id, { config: options.configuration.value, tuning: player.tuning, player, blade, mods: player.mods });
      if (player.mods.tier[id] !== tier || tier !== before + 1) {
        throw new TypeError(`live tier transition for ${id} did not reach tier ${String(tier)}`);
      }
    },
  });
}
