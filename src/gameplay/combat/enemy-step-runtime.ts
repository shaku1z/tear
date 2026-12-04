import { coordinateRimehoundPack } from "../entities/enemy-types/rimehound";
import { pickEnemyTarget, type TargetPlayer } from "./player-targeting";

export interface EnemyStepActor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hw: number;
  hh: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  dying?: boolean;
  spawnT: number;
  stun: number;
  hitCd: number;
  onGround: boolean;
  tutDummy?: boolean;
  cinematicRequest?: unknown;
  kind?: string;
  enraged?: boolean;
  isBoss?: boolean;
  bleedStacks: number;
  burnT: number;
  markT: number;
  slowStatus: number;
  _stFx: number;
  color?: string;
  _deathCause?: string;
  behavior?: string;
  /** The player this enemy acts on, by index (`pickEnemyTarget`). Absent until a second player is in the world. */
  targetPlayer?: number;
  /** The move this enemy is in, or null at rest (move-lifetime.ts). */
  liveMove(): string | null;
  packFlank?: -1 | 1;
  packRole?: "line" | "flank";
  packLockT?: number;
  packAttackAuthorized?: boolean;
  lockPackAssignment?(role: "line" | "flank", flank: -1 | 1, duration: number): void;
  tickTimers(dt: number): void;
  /** Ends the live move on the tick a boss's phase changes (enemy-base.ts). */
  noticePhase?(): void;
  updateDeath(dt: number): boolean;
  tickStatus(dt: number): void;
  update(dt: number, platforms: readonly unknown[], player: unknown, projectiles: unknown[]): void;
}

export interface EnemyActorStepOptions {
  readonly dt: number;
  readonly enemies: EnemyStepActor[];
  readonly platforms: readonly unknown[];
  /** Every player in the world, in player order. Each enemy acts on the one `pickEnemyTarget` gives it. */
  readonly players: readonly TargetPlayer[];
  readonly projectiles: unknown[];
  readonly freeze: boolean;
  readonly gravity: number;
  readonly groundY: number;
  readonly viewportWidth: number;
  onKill(enemy: EnemyStepActor, cause: string): void;
  startTransformation(enemy: EnemyStepActor, request: unknown): boolean;
}

export function stepEnemyActors(options: EnemyActorStepOptions): boolean {
  if (!options.freeze) coordinateRimehoundPack(options.enemies);
  for (const enemy of options.enemies) {
    if (enemy.dying) {
      enemy.tickTimers(options.dt);
      if (enemy.updateDeath(options.dt)) options.onKill(enemy, enemy._deathCause ?? "");
      continue;
    }
    if (enemy.spawnT > 0) {
      enemy.spawnT -= options.dt;
      continue;
    }
    if (options.freeze) continue;
    if (enemy.tutDummy) {
      enemy.tickTimers(options.dt);
      enemy.stun = 1;
      enemy.vy = (enemy.vy || 0) + options.gravity * options.dt;
      enemy.onGround = false;
      enemy.x += (enemy.vx || 0) * options.dt;
      enemy.y += enemy.vy * options.dt;
      enemy.vx = (enemy.vx || 0) * Math.max(0, 1 - 4 * options.dt);
      const floorY = options.groundY - enemy.hh;
      if (enemy.y >= floorY) {
        enemy.y = floorY;
        enemy.vy = 0;
        enemy.vx *= 0.85;
        enemy.onGround = true;
      }
      enemy.x = Math.max(enemy.hw, Math.min(enemy.x, options.viewportWidth - enemy.hw));
      continue;
    }
    enemy.noticePhase?.();
    if (enemy.stun > 0) {
      enemy.tickTimers(options.dt);
      continue;
    }
    const target = pickEnemyTarget(enemy, options.players);
    // Solo never records a target, so a solo enemy keeps its fields and the state's hash.
    if (options.players.length > 1) enemy.targetPlayer = target;
    enemy.update(options.dt, options.platforms, options.players[target], options.projectiles);
    if (enemy.cinematicRequest && options.startTransformation(enemy, enemy.cinematicRequest)) return true;
  }
  return false;
}

export interface EnemyStatusStepOptions {
  readonly dt: number;
  readonly enemies: EnemyStepActor[];
  readonly cinderSlow: boolean;
  readonly random: () => number;
  ember(x: number, y: number): void;
  drip(x: number, y: number): void;
  didDie(enemy: EnemyStepActor): boolean;
  onArmorBypass(): void;
  onKill(enemy: EnemyStepActor): void;
}

export function stepEnemyStatuses(options: EnemyStatusStepOptions): void {
  for (const enemy of options.enemies) {
    if (enemy.dead || enemy.dying || enemy.spawnT > 0) continue;
    enemy.slowStatus = options.cinderSlow && enemy.burnT > 0 ? 0.65 : 1;
    if (enemy.bleedStacks <= 0 && enemy.burnT <= 0 && enemy.markT <= 0) continue;
    enemy.tickStatus(options.dt);
    enemy._stFx -= options.dt;
    if (enemy._stFx <= 0) {
      enemy._stFx = 0.05;
      if (enemy.burnT > 0) {
        options.ember(enemy.x, enemy.y);
        options.ember(enemy.x, enemy.y - enemy.hh * 0.4);
      }
      if (enemy.bleedStacks > 0) {
        options.drip(enemy.x, enemy.y + enemy.hh * 0.35);
        if (enemy.bleedStacks > 2)
          options.drip(enemy.x + (options.random() - 0.5) * enemy.hw, enemy.y + enemy.hh * 0.2);
      }
    }
    if (options.didDie(enemy)) {
      if (enemy.kind === "armored" && !enemy.enraged) options.onArmorBypass();
      options.onKill(enemy);
    }
  }
}
