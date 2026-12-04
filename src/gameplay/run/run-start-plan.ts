import type { RunDifficulty, RunDifficultyScaling } from "./session";

export interface DifficultyStartDefinition {
  readonly id: RunDifficulty;
  readonly oneHit?: boolean;
  readonly mods?: Readonly<{
    readonly dmg?: number;
    readonly coin?: number;
    readonly score?: number;
    readonly hp?: number;
    readonly count?: number;
  }>;
}

export interface RemoteRunScaling {
  readonly coinMult: number;
  readonly scoreMult: number;
  readonly enemyHpMult: number;
  readonly enemyDensityMult: number;
}

export interface RunStartPlan {
  readonly difficulty: RunDifficulty;
  readonly oneHit: boolean;
  readonly playerDamageMultiplier: number;
  readonly scaling: RunDifficultyScaling;
}

function positive(value: number | undefined, fallback = 1): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Derives per-run difficulty values without mutating the shared difficulty definition. */
export function planRunStart(
  requested: RunDifficulty,
  definitions: readonly DifficultyStartDefinition[],
  remote: RemoteRunScaling,
): RunStartPlan {
  const definition = definitions.find((candidate) => candidate.id === requested) ?? definitions[0];
  if (definition === undefined) throw new Error("at least one run difficulty is required");
  const mods = definition.mods ?? {};
  return Object.freeze({
    difficulty: definition.id,
    oneHit: definition.oneHit === true,
    playerDamageMultiplier: positive(mods.dmg),
    scaling: Object.freeze({
      coin: positive(mods.coin) * positive(remote.coinMult),
      score: positive(mods.score) * positive(remote.scoreMult),
      enemyHp: positive(mods.hp) * positive(remote.enemyHpMult),
      enemyCount: positive(mods.count) * positive(remote.enemyDensityMult),
    }),
  });
}

/** How far apart players stand when a run starts: each one after the first stands this far to the right. */
export const RUN_START_PLAYER_SPACING = 90;

/** The parts of a player a fresh run sets. */
export interface RunStartPlayer {
  oneHit: boolean;
  readonly tuning: Readonly<{ player: { dmgTakenMult: number } }>;
  readonly mods: { weaponId?: string };
}

/** The parts of a blade a fresh run sets. */
export interface RunStartBlade {
  weapon?: unknown;
  model?: unknown;
}

/** What a run start needs from its world to make a player: the world's entity factory and weapons. */
export interface RunStartPlayerPort<Player extends RunStartPlayer, Blade, Weapon> {
  createPlayer(x: number, y: number, playerIndex: number): Player;
  createBlade(playerIndex: number): Blade;
  applyWeapon(tuning: Player["tuning"], weaponId: string): Weapon;
}

/**
 * Makes one player of a fresh run and their blade: the player's own tuning and upgrades (from the factory),
 * the run's difficulty, and the weapon they start with. Every host starts every player through this.
 */
export function startRunPlayer<
  Player extends RunStartPlayer,
  Blade extends RunStartBlade,
  Weapon extends Readonly<{ id: string; model?: unknown }>,
>(
  port: RunStartPlayerPort<Player, Blade, Weapon>,
  playerIndex: number,
  first: Readonly<{ x: number; y: number }>,
  plan: Pick<RunStartPlan, "oneHit" | "playerDamageMultiplier">,
  weaponId: string,
): Readonly<{ player: Player; blade: Blade; weapon: Weapon }> {
  const player = port.createPlayer(first.x + RUN_START_PLAYER_SPACING * playerIndex, first.y, playerIndex);
  player.oneHit = plan.oneHit;
  player.tuning.player.dmgTakenMult *= plan.playerDamageMultiplier;
  const blade = port.createBlade(playerIndex);
  const weapon = port.applyWeapon(player.tuning, weaponId);
  // The Echo copies the weapon its player started the run with.
  player.mods.weaponId = weapon.id;
  blade.weapon = weapon;
  blade.model = weapon.model;
  return Object.freeze({ player, blade, weapon });
}
