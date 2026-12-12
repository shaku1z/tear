import { GameMath } from "../../domain/geometry";
import type { CombatEntityIntent } from "./combat-entity-contracts";

/**
 * Which player the world acts on (plans/active/MULTIPLAYER_PLAN.md step 2, PR 4). One rule for every enemy,
 * boss, shot and stage object, so nothing assumes the first player. Solo is a list of one, so every answer
 * here is player 0 and solo play is unchanged.
 */

/** A player as the targeting rule sees them. */
export interface TargetPlayer {
  readonly x: number;
  readonly y: number;
  /** Down in co-op: no enemy takes them while a teammate stands. */
  readonly down?: boolean;
  readonly departed?: boolean;
}

/** Whether `player` may be taken as a target: standing, or everyone is down. */
function targetable(players: readonly TargetPlayer[], player: TargetPlayer): boolean {
  return (
    player.departed !== true &&
    (player.down !== true || players.every((other) => other.down === true || other.departed === true))
  );
}

/** What the rule reads of an enemy: where it is, whom it has and whether a move is live. */
export interface TargetingEnemy {
  readonly x: number;
  readonly y: number;
  readonly targetPlayer?: number;
  /** The move this enemy is in, from its tell to its end, or null at rest (move-lifetime.ts). */
  liveMove(): string | null;
}

/**
 * How many pixels nearer another player must be before an enemy at rest turns to them. It keeps an enemy
 * from swapping targets every tick while two players cross.
 */
export const TARGET_SWITCH_MARGIN = 60;

/** The nearest player to (x, y) that may be taken (`targetable`), by index; ties go to the lower index. */
export function nearestPlayer(players: readonly TargetPlayer[], x: number, y: number): number {
  let nearest = 0;
  let best = Infinity;
  players.forEach((player, index) => {
    if (!targetable(players, player)) return;
    const away = GameMath.hypot(player.x - x, player.y - y);
    if (away < best) {
      nearest = index;
      best = away;
    }
  });
  return nearest;
}

/**
 * The player an enemy or boss acts on this tick, by index. While a move is live the enemy keeps the player it
 * had, so an attack picks its target when its tell starts and keeps it to the end. At rest it takes the
 * nearest player, but leaves the one it has only for a player nearer by more than `TARGET_SWITCH_MARGIN`.
 */
export function pickEnemyTarget(enemy: TargetingEnemy, players: readonly TargetPlayer[]): number {
  if (players.length <= 1) return 0;
  const held = enemy.targetPlayer;
  const kept = held === undefined ? undefined : players[held];
  // A player who goes down is let go, even mid-move.
  const heldPlayer = kept !== undefined && targetable(players, kept) ? kept : undefined;
  if (held !== undefined && heldPlayer !== undefined && enemy.liveMove() !== null) return held;
  const nearest = nearestPlayer(players, enemy.x, enemy.y);
  const nearestOne = players[nearest];
  if (held === undefined || heldPlayer === undefined || nearestOne === undefined || nearest === held) return nearest;
  const away = (player: TargetPlayer): number => GameMath.hypot(player.x - enemy.x, player.y - enemy.y);
  return away(nearestOne) + TARGET_SWITCH_MARGIN < away(heldPlayer) ? nearest : held;
}

/** Plans `intents` as what happens to one player: they run with that player acting. */
export function toPlayer(player: number, intents: readonly CombatEntityIntent[]): CombatEntityIntent {
  return { type: "as-player", player, intents };
}

/**
 * Credit rule: a kill goes to the player whose hit, shot or status earned it, and runs with that player
 * acting, so their own upgrades, tuning and score apply. A status (`bleedBy`, `burnBy`), a player's shot
 * (`shotBy`: who fired or turned it) and a death that resolves later (`deathBy`, a boss's) keep that
 * player's slot. The first player is the default and is never written, so solo state is unchanged.
 */
export function recordCredit<Field extends string>(
  target: Partial<Record<Field, number>>,
  field: Field,
  by: number,
): void {
  if (by !== 0 || target[field] !== undefined) target[field] = by;
}
