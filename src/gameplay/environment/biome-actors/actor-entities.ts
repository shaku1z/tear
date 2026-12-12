/**
 * A player's id as stage objects name them: the first player is "player" and their blade "blade", as they
 * always were, and each player after them adds their index ("player:1", "blade:1"). Both hosts list these
 * ids as present actors, so a stage object aimed at any player outlives the tick it was made on.
 */
export function playerActorId(index: number): string {
  return index === 0 ? "player" : `player:${String(index)}`;
}

/** A player's blade's id as stage objects name it; see `playerActorId`. */
export function bladeActorId(index: number): string {
  return index === 0 ? "blade" : `blade:${String(index)}`;
}

/** Every player's and blade's id, for a world of `count` players. */
export function playerActorIds(count: number, isPresent: (index: number) => boolean = () => true): readonly string[] {
  const ids: string[] = [];
  for (let index = 0; index < Math.max(1, count); index += 1) {
    if (isPresent(index)) ids.push(playerActorId(index), bladeActorId(index));
  }
  return ids;
}

/** The player an enemy acts on, from its recorded target; the first player while the world has one. */
export function enemyTarget<P extends { departed?: boolean }>(
  players: readonly P[],
  enemy: Readonly<{ targetPlayer?: number }>,
): P | undefined {
  const target = players[enemy.targetPlayer ?? 0];
  return target && target.departed !== true ? target : players.find((player) => player.departed !== true);
}

/**
 * The parts of the live player and enemies that biome actor bindings read or write. Live play and
 * the production replay world pass their own entities; both satisfy these shapes structurally.
 */
export interface BiomeActorPlayer {
  readonly departed?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly hw: number;
  readonly hh: number;
  readonly hp: number;
  readonly onGround?: boolean;
  readonly invulnerable: boolean;
  readonly hazardDmgMult: number;
  takeDamage(damage: number, sourceX: number, source: never): unknown;
}

export interface BiomeActorEnemy {
  readonly kind: string;
  /** The player this enemy acts on, by index (player-targeting.ts). Absent while the world has one player. */
  readonly targetPlayer?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly weight: number;
  readonly isBoss?: boolean;
  readonly dead: boolean;
  readonly dying: boolean;
}
