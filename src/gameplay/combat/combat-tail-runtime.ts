import { GameMath } from "../../domain/geometry";

export interface TailEnemy {
  dead: boolean;
  y: number;
  bleedStacks: number;
  burnT: number;
  /** Native defeat facts are published at cleanup, exactly once per actor. */
  nativeDefeatPublished?: boolean;
}
export interface TailProjectile {
  dead: boolean;
  update(dt: number): void;
}
export interface TailFloater {
  y: number;
  life: number;
}
export interface TailPlayer {
  x: number;
  y: number;
  vy: number;
  hp: number;
  maxHp: number;
  iframe: number;
  onGround: boolean;
  tookHit: boolean;
  shopRevives: number;
  abilityRevives: number;
  oneHit: boolean;
  /** Down in co-op, and how far a teammate's revive has come (player.ts). */
  down?: boolean;
  reviveT?: number;
}
export interface TailRun {
  mode: string;
  runTime: number;
  runTicks?: number;
  hitsTaken?: number;
  waveTime: number;
  adRevived?: boolean;
  /** Defeats a training mode answered by restoring the player instead of ending the run. */
  trainingResets?: number;
  _prevGround?: boolean;
  _airT?: number;
  _updraftChain?: number;
  _achTick?: number;
  _dmgThisWave?: boolean;
  _dmgThisRun?: boolean;
  _dmgThisStage?: boolean;
}
export interface CombatCleanupHooks {
  enemyDefeated(enemy: TailEnemy): void;
  updateTrick(dt: number): void;
  breakStreak(): void;
  jumped(): void;
  achievementTick(dt: number): void;
  maxStat(name: string, value: number): void;
  checkAchievements(): void;
  achievementsEnabled(): boolean;
}

export interface TrainingTickHooks {
  updateTutorial(dt: number): void;
  updatePlayground(): void;
}

/**
 * Runs the training-mode tick. This MUST happen after the caller has installed the
 * surviving entity lists: training spawns push onto the live enemy array, and the
 * source (ee5e931 js/game.js:3419 then :3446) filters the array before stepping the
 * playground. Running it inside finalizeCombatTick pushed onto the pre-filter array,
 * which the caller then overwrote — silently discarding every hotkey spawn.
 */
export function runTrainingTick(mode: string, dt: number, hooks: TrainingTickHooks): void {
  if (mode === "tutorial") hooks.updateTutorial(dt);
  else if (mode === "playground") hooks.updatePlayground();
}
export interface CombatCleanupInput {
  dt: number;
  enemies: readonly TailEnemy[];
  projectiles: readonly TailProjectile[];
  floaters: readonly TailFloater[];
  shake: number;
  shakeDecay: number;
  floaterMotionScale?: number;
  player: TailPlayer;
  run: TailRun;
  hooks: CombatCleanupHooks;
}
export interface CombatCleanupResult {
  enemies: TailEnemy[];
  projectiles: TailProjectile[];
  floaters: TailFloater[];
  shake: number;
}

export function markFallenEnemies(enemies: readonly TailEnemy[], worldBottom: number): void {
  for (const enemy of enemies) if (enemy.y > worldBottom) enemy.dead = true;
}

/** Finalizes one simulation tick after collision side effects have settled. */
export function finalizeCombatTick(input: CombatCleanupInput): CombatCleanupResult {
  const { dt, player, run, hooks } = input;
  for (const enemy of input.enemies) {
    if (!enemy.dead || enemy.nativeDefeatPublished === true) continue;
    // Mark before publishing so a re-entrant or repeated cleanup cannot emit it twice.
    enemy.nativeDefeatPublished = true;
    hooks.enemyDefeated(enemy);
  }
  const enemies = input.enemies.filter((enemy) => !enemy.dead);
  const projectiles = input.projectiles.filter((projectile) => !projectile.dead);
  for (const projectile of projectiles) projectile.update(dt);
  const floaterMotionScale = input.floaterMotionScale ?? 1;
  for (const floater of input.floaters) {
    floater.y -= 30 * dt * floaterMotionScale;
    floater.life -= dt;
  }
  const floaters = input.floaters.filter((floater) => floater.life > 0);
  const shake = input.shake > 0 ? Math.max(0, input.shake - input.shakeDecay * dt) : input.shake;
  run.runTime += dt;
  run.runTicks = (run.runTicks ?? 0) + 1;
  run.waveTime += dt;
  hooks.updateTrick(dt);
  if (player.tookHit) {
    player.tookHit = false;
    run._dmgThisWave = true;
    run._dmgThisRun = true;
    run.hitsTaken = (run.hitsTaken ?? 0) + 1;
    run._dmgThisStage = true;
    hooks.breakStreak();
  }
  if (run._prevGround && !player.onGround && player.vy < -100) hooks.jumped();
  run._prevGround = player.onGround;
  if (player.onGround) {
    run._airT = 0;
    run._updraftChain = 0;
  } else run._airT = (run._airT ?? 0) + dt;
  if (hooks.achievementsEnabled()) updateAchievements(dt, enemies, run, hooks);
  return { enemies, projectiles, floaters, shake };
}

function updateAchievements(dt: number, enemies: readonly TailEnemy[], run: TailRun, hooks: CombatCleanupHooks): void {
  hooks.maxStat("maxAirTime", Math.floor(run._airT ?? 0));
  let maxBleed = 0,
    burning = 0;
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    if (enemy.bleedStacks > maxBleed) maxBleed = enemy.bleedStacks;
    if (enemy.burnT > 0) burning++;
  }
  hooks.maxStat("maxBleedStacks", maxBleed);
  hooks.maxStat("maxConcurrentBurn", burning);
  hooks.achievementTick(dt);
  run._achTick = (run._achTick ?? 0) + dt;
  if (run._achTick >= 0.5) {
    run._achTick = 0;
    hooks.checkAchievements();
  }
}

export interface PlayerDeathHooks {
  trainingReset(player: TailPlayer): void;
  shopRevive(player: TailPlayer): void;
  abilityRevive(player: TailPlayer): void;
  adAvailable(): boolean;
  requestAdContinue(): void;
  endRun(): void;
  wentDown(player: TailPlayer): void;
}
export type PlayerDeathResolution =
  "alive" | "down" | "training-reset" | "shop-revive" | "ability-revive" | "ad-continue" | "run-ended";

/**
 * Co-op revive tuning (MULTIPLAYER_PLAN.md step 2, PR 5b): a standing teammate within `radius` px of a down
 * player for `seconds` brings them back with `hpFraction` of their health and `iframe` seconds of safety.
 * Progress drains at the same rate while nobody is near.
 */
export const REVIVE = Object.freeze({ radius: 90, seconds: 3, hpFraction: 0.35, iframe: 1.6 });

/**
 * Resolves the mutually exclusive death ladder in its canonical priority order. `team` is every player, the
 * dying one included: after their own revives, a player goes down while a teammate stands, and the run ends
 * when the last one falls. Co-op has no ad continue; reviving takes its place.
 */
export function resolvePlayerDeath(
  player: TailPlayer,
  run: TailRun,
  hooks: PlayerDeathHooks,
  team: readonly TailPlayer[] = [player],
): PlayerDeathResolution {
  if (player.hp > 0 || player.down === true) return "alive";
  if (run.mode === "tutorial" || run.mode === "playground") {
    player.hp = player.maxHp;
    player.iframe = 2;
    run.trainingResets = (run.trainingResets ?? 0) + 1;
    hooks.trainingReset(player);
    return "training-reset";
  }
  if (player.shopRevives > 0 && !player.oneHit) {
    player.shopRevives--;
    player.hp = Math.round(player.maxHp * 0.35);
    player.iframe = 1.6;
    hooks.shopRevive(player);
    return "shop-revive";
  }
  if (player.abilityRevives > 0 && !player.oneHit) {
    player.abilityRevives--;
    player.hp = Math.round(player.maxHp * 0.4);
    player.iframe = 2;
    hooks.abilityRevive(player);
    return "ability-revive";
  }
  if (team.some((other) => other !== player && other.down !== true && other.hp > 0)) {
    player.down = true;
    player.reviveT = 0;
    hooks.wentDown(player);
    return "down";
  }
  if (team.length === 1 && hooks.adAvailable() && !run.adRevived && !player.oneHit) {
    hooks.requestAdContinue();
    return "ad-continue";
  }
  hooks.endRun();
  return "run-ended";
}

/**
 * Advances every revive: a down player with a standing teammate within `REVIVE.radius` gains progress, and
 * loses it at the same rate while nobody is near. At `REVIVE.seconds` they stand again.
 */
export function stepRevives(players: readonly TailPlayer[], dt: number, revived: (player: TailPlayer) => void): void {
  for (const player of players) {
    if (player.down !== true) continue;
    const helped = players.some(
      (other) =>
        other.down !== true && other.hp > 0 && GameMath.hypot(other.x - player.x, other.y - player.y) <= REVIVE.radius,
    );
    const progress = Math.max(0, (player.reviveT ?? 0) + (helped ? dt : -dt));
    player.reviveT = progress;
    if (progress < REVIVE.seconds) continue;
    player.down = false;
    player.reviveT = 0;
    player.hp = Math.round(player.maxHp * REVIVE.hpFraction);
    player.iframe = REVIVE.iframe;
    revived(player);
  }
}
