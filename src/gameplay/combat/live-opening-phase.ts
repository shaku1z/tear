import type { TutorialAttemptFact } from "../training/tutorial-failure-coach";
import type { CONFIG as GameConfiguration } from "../../config/game-config";
import type { PlayerTuning } from "../../config/player-tuning";
import {
  arrivalBanner,
  chapterHoldsWave,
  lastFeedbackBanner,
  stepStageBeat,
  type FeedbackBannerBatch,
  type StageBeat,
} from "../stage-beat";
import {
  stepCombatPrelude,
  type CombatPreludeBlade,
  type CombatPreludePlayer,
  type CombatPreludeRun,
} from "./combat-step-prelude";
import {
  stepLocomotionCombat,
  type LocomotionBlade,
  type LocomotionEnemy,
  type LocomotionPlayer,
} from "./locomotion-combat-runtime";
import { stepWeaponSecondary, type SecondaryBlade, type SecondaryEnemy } from "./weapon-secondary-runtime";
import { handleWeaponTransport, type TransportBlade } from "./weapon-transport-runtime";
import { stepEnemyActors, stepEnemyStatuses, type EnemyStepActor } from "./enemy-step-runtime";
import {
  stepBossRuntime,
  type BossStepEnemy,
  type BossStepPlatform,
  type BossStepPlayer,
  type BossStepRun,
} from "./boss-step-runtime";
import { advancePlatformLifecycle, type BrokenPlatform, type CrackingPlatform } from "./platform-lifecycle-runtime";
import { resolveEnemyBladeCatch, type BladeCatchEnemy } from "./enemy-blade-catch-runtime";
import type { BladeWeaponEvent } from "../entities/blade-contracts";
import { advanceBossIntro, type BossIntroClock } from "../run/boss-encounter";
import type { FinaleBladeSegment, FinaleStepInput } from "../campaign/finale-runtime";

export type LivePlayer = CombatPreludePlayer & LocomotionPlayer & BossStepPlayer & { readonly tuning: PlayerTuning };
export type LiveBlade = CombatPreludeBlade &
  LocomotionBlade &
  SecondaryBlade &
  TransportBlade & {
    readonly prevTipX: number;
    readonly prevTipY: number;
    readonly tipX: number;
    readonly tipY: number;
  };
export type LiveEnemy = LocomotionEnemy & SecondaryEnemy & EnemyStepActor & BossStepEnemy & BladeCatchEnemy;
export type LivePlatform = CrackingPlatform & BossStepPlatform;
export type LiveRun = CombatPreludeRun &
  BossStepRun & {
    pg?: { readonly freeze?: boolean };
    readonly weaponId: string;
    readonly weaponStats: CombatPreludeRun["weaponStats"] & { throws: number };
    _dashContacts?: Set<LocomotionEnemy>;
    _brokenPlats?: BrokenPlatform[];
  };

export interface LiveOpeningState {
  throwCooldown: number;
  wasDashing: boolean;
  wasSwinging: boolean;
  wasOnGround: boolean;
  dashGhostTime: number;
  landingVelocity: number;
}

/**
 * The world records this phase advances once per tick: the boss arrival in progress (`advanceBossIntro`)
 * and what is written over the world (`src/gameplay/stage-beat.ts`).
 */
export interface OpeningWorld {
  bossIntro(): BossIntroClock | null;
  setBossIntro(value: null): void;
  stageBeat(): StageBeat | null;
  setStageBeat(value: StageBeat | null): void;
}

export interface LiveOpeningPhaseHost {
  /** The owning world's mutable configuration, captured before any actors. */
  readonly config: typeof GameConfiguration;
  readonly world: OpeningWorld;
  /** The acting player: the one `eachPlayer` is stepping, else the first. */
  readonly player: LivePlayer;
  /** Stable roster, including seats that left the run. */
  players?(): readonly LivePlayer[];
  /** The acting player's blade. */
  readonly blade: LiveBlade;
  readonly run: LiveRun;
  readonly enemies: LiveEnemy[];
  readonly projectiles: unknown[];
  readonly platforms: LivePlatform[];
  /** The acting player's carry-over between ticks. */
  readonly state: LiveOpeningState;
  /** Runs `step` once for each player in order, with that player acting; the first acts again afterwards. */
  eachPlayer(step: (index: number) => void): void;
  /** Runs `step` with the player in slot `index` acting: a kill credited to them resolves as them. */
  asPlayer(index: number, step: () => void): void;
  readonly width: number;
  readonly blocking: boolean;
  readonly playerMode: string;
  /** The acting player's scene protection. */
  readonly protection: { active: boolean; lastMode: string | null };
  readonly lowGraphics: boolean;
  readonly transformationBlocked: boolean;
  readonly practicePreparing?: boolean;
  overrunMovementMultiplier: () => number;
  runDamageMultiplier: () => number;
  stepCinematic: (dt: number) => void;
  /** Steps the Adventure finale one tick when one is playing (`FinaleRuntimeApi.step`); nothing otherwise. */
  stepFinale: (input: FinaleStepInput) => void;
  flushClosingInput: () => void;
  updateWeaponAbilities: (dt: number) => void;
  flushWeaponActions?(events: readonly BladeWeaponEvent[]): void;
  updateWorldHazards: (dt: number) => void;
  syncVoidSupport: () => void;
  activateThrowSecondary: () => void;
  linkBroken: (reason: string) => void;
  distance: (ax: number, ay: number, bx: number, by: number) => number;
  areaDamage: (x: number, y: number, radius: number, damage: number) => void;
  ring: (x: number, y: number, radius: number, color: string) => void;
  burst: (x: number, y: number, dx: number, dy: number, count: number, color?: string) => void;
  floater: (x: number, y: number, text: string, big: boolean, color?: string) => void;
  shake: (big?: boolean) => void;
  sound: (name: "dash" | "swing" | "slam" | "land" | "throwBlade", speed?: number) => void;
  ghost: (x: number, y: number, hw: number, hh: number, color: "slam" | null) => void;
  ember: (x: number, y: number) => void;
  smoke: (x: number, y: number) => void;
  drip: (x: number, y: number) => void;
  overlap: (player: LocomotionPlayer, enemy: LocomotionEnemy, padding?: number) => boolean;
  styleHit: () => void;
  onKill: (enemy: LiveEnemy, cause?: string) => void;
  fireDashStart: () => void;
  fireDashContact: (enemy: LiveEnemy) => void;
  fireWeaponCatch: () => void;
  fireThrowLaunch: (throwId: number) => void;
  observeTutorialAttempt?(fact: TutorialAttemptFact): void;
  logThrowLaunch: (throwId: number) => void;
  weaponWorldImpact: () => Readonly<{ mechanic?: string }> | null;
  lobExplode: () => void;
  emitThrowResolve: () => void;
  nearestEnemy: () => LiveEnemy | null;
  /**
   * Drains the tick's boss and Mirror feedback events (live play presents them) and returns them, so this
   * phase writes their banner as world state the same way in every host.
   */
  updateFeedback: (dt: number) => readonly FeedbackBannerBatch[];
  consumeThrow: () => boolean;
  updateWave: (dt: number) => void;
  startTransformation: (enemy: LiveEnemy, request: unknown) => boolean;
  updateSupports: (dt: number) => void;
  armorBypass: () => void;
  resolveBossZones: () => void;
  updateBossArenaPlatforms: (dt: number) => void;
  updateVoidScroll: (dt: number) => void;
  unlockWitness: () => void;
  advanceSourceUnmake: (boss: LiveEnemy, dt: number) => boolean;
  spawnBossAdds: (boss: LiveEnemy) => LiveEnemy[];
  spawnBossClone: (boss: LiveEnemy) => void;
  removeBossClone: (clone: LiveEnemy) => void;
  dramaticBeat: () => void;
  onBladeStolen: (enemy: LiveEnemy) => void;
  updateEffects: (dt: number) => void;
  random: () => number;
}

export interface LiveOpeningPhaseResult {
  readonly blocked: boolean;
}

/**
 * Runs the movement, actor, arena, and boss half of one deterministic fixed tick. Each player's movement and
 * blade run in their own slot (`host.eachPlayer`); enemies, bosses and the arena run once.
 */
export function runLiveOpeningPhase(host: LiveOpeningPhaseHost, dt: number): LiveOpeningPhaseResult {
  const { run, config, world } = host;
  world.setStageBeat(stepStageBeat(world.stageBeat()));
  const intro = world.bossIntro();
  if (intro !== null) {
    // The arrival's first tick past its delay writes the boss's name and epithet as a banner.
    const arriving = intro.delay <= 0 && intro.t === 0 && intro.boss !== null;
    if (!advanceBossIntro(intro, dt)) world.setBossIntro(null);
    else if (arriving && intro.boss !== null) {
      const banner = arrivalBanner(intro.boss);
      if (banner !== null) world.setStageBeat(banner);
    }
  }
  const preparing = host.practicePreparing === true && !host.blocking;
  if (preparing) {
    host.eachPlayer(() => {
      const { player, blade } = host;
      player.cinematicProtected = true;
      host.protection.active = true;
      host.protection.lastMode = "locked";
      host.flushClosingInput();
      host.consumeThrow();
      blade.update(dt, player, host.platforms);
      blade.drainWeaponEvents();
    });
  } else {
    const stepped = stepPlayers(host, dt);
    if (stepped === null) return { blocked: true };
    host.stepFinale(stepped);
  }
  host.updateWave(dt);
  const players = everyPlayer(host);
  const creditedKill = (enemy: LiveEnemy, cause: string, by: number) => {
    host.asPlayer(by, () => {
      host.onKill(enemy, cause);
    });
  };
  const transformed = stepEnemyActors({
    dt,
    enemies: host.enemies,
    platforms: host.platforms,
    players,
    projectiles: host.projectiles,
    freeze: run.pg?.freeze === true,
    gravity: config.world.gravity,
    groundY: config.world.groundY,
    viewportWidth: host.width,
    onKill: (enemy, cause, by) => {
      creditedKill(enemy as LiveEnemy, cause, by);
    },
    startTransformation: (enemy, request) => host.startTransformation(enemy as LiveEnemy, request),
  });
  if (transformed || host.transformationBlocked) return { blocked: true };
  host.eachPlayer(() => {
    const bladeThief = resolveEnemyBladeCatch(host.enemies, host.blade, host.player);
    if (bladeThief !== null) host.onBladeStolen(bladeThief);
  });
  host.updateSupports(dt);
  stepEnemyStatuses({
    dt,
    enemies: host.enemies,
    cinderSlow: (by) => Boolean(players[by]?.mods.cinderSlow),
    random: host.random,
    ember: host.ember,
    drip: host.drip,
    didDie: (enemy) => enemy.dead,
    onArmorBypass: host.armorBypass,
    onKill: (enemy, by) => {
      creditedKill(enemy as LiveEnemy, "skill", by);
    },
  });
  host.resolveBossZones();
  host.updateBossArenaPlatforms(dt);
  runPlatformLifecycle(host, dt);
  host.updateVoidScroll(dt);
  runBosses(host, dt);
  host.updateEffects(dt);
  return { blocked: preparing };
}

/** Every player, in player order. */
function everyPlayer(host: LiveOpeningPhaseHost): readonly LivePlayer[] {
  const roster = host.players?.();
  if (roster) return roster;
  const players: LivePlayer[] = [];
  host.eachPlayer(() => {
    players.push(host.player);
  });
  return players;
}

/**
 * Every player's prelude, secondary, locomotion and transport. Returns what the finale reads from them (their
 * blades' tips, whether they stand and whether one threw), or null when a scene blocks the tick.
 */
function stepPlayers(host: LiveOpeningPhaseHost, dt: number): FinaleStepInput | null {
  // Read before the prelude starts, as solo play always has.
  const overrun: number[] = [];
  host.eachPlayer((slot) => {
    overrun[slot] = host.overrunMovementMultiplier();
  });
  const prelude = stepCombatPrelude({
    dt,
    blocking: host.blocking,
    playerMode: host.playerMode,
    run: host.run,
    platforms: host.platforms,
    eachPlayer: (step) => {
      host.eachPlayer((index) => {
        const tuning = host.player.tuning;
        step({
          player: host.player,
          blade: host.blade,
          protection: host.protection,
          timers: host.state,
          tuning: {
            flowGuardTier: tuning.resilience.flowGuardTier,
            flowGuardMultiplier: tuning.resilience.flowGuardMult,
            thrownMoveBoost: tuning.player.thrownMoveBoost,
          },
          overrunMovementMultiplier: overrun[index] ?? 1,
        });
      });
    },
    stepCinematic: host.stepCinematic,
    flushClosingInput: host.flushClosingInput,
    updateWeaponAbilities: host.updateWeaponAbilities,
    flushWeaponActions: (events) => {
      host.flushWeaponActions?.(events);
    },
    updateZonesAndWalls: host.updateWorldHazards,
    syncVoidSupport: host.syncVoidSupport,
    activateThrowSecondary: host.activateThrowSecondary,
  });
  if (prelude.blocked) return null;
  let movedIndex = 0;
  host.eachPlayer((index) => {
    const moved = prelude.players[movedIndex++];
    if (moved === undefined) throw new Error(`player ${String(index)} has no prelude result`);
    if (moved.linkBreakReason) host.linkBroken(moved.linkBreakReason);
    runSecondary(host, dt, moved.previousBladeState, moved.wasReturning, !!moved.linkBreakReason);
  });
  const banner = lastFeedbackBanner(...host.updateFeedback(dt));
  if (banner !== null) host.world.setStageBeat(banner);
  const threw: boolean[] = [];
  const blades: FinaleBladeSegment[] = [];
  let standing = true;
  host.eachPlayer(() => {
    runLocomotion(host, dt);
    threw.push(runTransport(host));
    const { blade, player } = host;
    blades.push({
      previousX: blade.prevTipX,
      previousY: blade.prevTipY,
      x: blade.tipX,
      y: blade.tipY,
      speed: blade.tipSpeed,
    });
    standing &&= player.onGround;
  });
  // A chapter card ends at a player's first throw, and its wave comes in (`chapterHoldsWave`). A swing is not
  // counted: the blade's tip speed crosses the swing threshold whenever the aim moves, and as it settles on spawn.
  if (threw.includes(true) && chapterHoldsWave(host.world.stageBeat())) host.world.setStageBeat(null);
  return {
    blades,
    standing,
    threw: threw.includes(true),
    epilogueShowing: host.world.stageBeat()?.kind === "epilogue",
  };
}

function runSecondary(
  host: LiveOpeningPhaseHost,
  dt: number,
  previousState: string,
  wasReturning: boolean,
  linkBroken: boolean,
): void {
  const { blade, config, player } = host;
  const tuning = player.tuning;
  stepWeaponSecondary({
    previousState,
    wasReturning,
    linkBroken,
    blade,
    enemies: host.enemies,
    secondPass: Number(player.mods.secondPass) || 1,
    redirect: !!player.mods.redirect,
    stormBurst: Number(player.mods.stormBurst) || 0,
    collisionDamage: tuning.weapons.chainblade.collisionDamage,
    slingSpeed: tuning.weapons.chainblade.slingSpeed,
    throwSpeed: tuning.blade.throw.speed,
    damageMultiplier: host.runDamageMultiplier(),
    distance: host.distance,
    dt,
    platforms: host.platforms,
    width: host.width,
    groundY: config.world.groundY,
    worldCollisionCooldown: tuning.weapons.chainblade.worldCollisionCooldown,
    aoe: host.areaDamage,
    ring: (x, y, radius) => {
      host.ring(x, y, radius, "perfect");
    },
    burst: (enemy, vx, vy) => {
      host.burst(enemy.x, enemy.y, vx, vy, 7, "perfect");
    },
    floater: (enemy, text) => {
      host.floater(enemy.x, enemy.y - 30, text, true, "perfect");
    },
    didDie: (enemy) => enemy.dead,
    onKill: (enemy) => {
      host.onKill(enemy as LiveEnemy, "skill");
    },
    onCatch: host.fireWeaponCatch,
    onStormBurst: () => {
      host.areaDamage(host.player.x, host.player.y, 155, 30);
      host.ring(host.player.x, host.player.y, 15, "perfect");
      host.shake(true);
      host.sound("slam");
    },
    worldImpact: host.weaponWorldImpact,
    lobExplode: host.lobExplode,
    emitThrowResolve: host.emitThrowResolve,
    nearestEnemy: host.nearestEnemy,
  });
}

function runLocomotion(host: LiveOpeningPhaseHost, dt: number): void {
  const { player, blade, run, state, config } = host;
  const tuning = host.player.tuning;
  const locomotion = {
    wasDashing: state.wasDashing,
    wasSwinging: state.wasSwinging,
    wasOnGround: state.wasOnGround,
    dashGhostTime: state.dashGhostTime,
    landingVelocity: state.landingVelocity,
    contacts: run._dashContacts ?? new Set<LocomotionEnemy>(),
  };
  stepLocomotionCombat({
    dt,
    player,
    blade,
    enemies: host.enemies,
    state: locomotion,
    concussive: Number(player.mods.concussive) || 0,
    concussiveStun: !!player.mods.concStun,
    concussiveRefund: !!player.mods.concRefund,
    phantomDamage: Number(player.mods.phantomDash) || 0,
    phantomRefund: !!player.mods.phantomRefund,
    cinder: !!player.mods.cinder,
    maxFall: tuning.player.maxFall,
    ghostInterval: config.juice.dashGhostInterval,
    lowGraphics: host.lowGraphics,
    overlap: host.overlap,
    distance: (actor, enemy) => host.distance(actor.x, actor.y, enemy.x, enemy.y),
    aoe: (radius, damage) => {
      host.areaDamage(player.x, player.y, radius, damage);
    },
    dashStarted: host.fireDashStart,
    dashContact: (enemy) => {
      host.fireDashContact(enemy as LiveEnemy);
    },
    swing: (speed) => {
      host.sound("swing", speed);
    },
    ring: host.ring,
    burst: host.burst,
    shake: () => {
      host.shake();
    },
    slam: () => {
      host.sound("slam");
    },
    land: () => {
      host.sound("land");
    },
    ghost: (color) => {
      host.ghost(player.x, player.y, player.hw, player.hh, color);
    },
    ember: host.ember,
    smoke: host.smoke,
    floater: (enemy, damage) => {
      host.floater(enemy.x, enemy.y - 24, String(Math.round(damage)), false);
    },
    styleHit: host.styleHit,
    kill: (enemy) => {
      host.onKill(enemy as LiveEnemy);
    },
    didDie: (enemy) => enemy.dead,
  });
  state.wasDashing = locomotion.wasDashing;
  state.wasSwinging = locomotion.wasSwinging;
  state.wasOnGround = locomotion.wasOnGround;
  state.dashGhostTime = locomotion.dashGhostTime;
  state.landingVelocity = locomotion.landingVelocity;
  run._dashContacts = locomotion.contacts;
}

/** The acting player's throw and recall; returns whether a throw launched this tick. */
function runTransport(host: LiveOpeningPhaseHost): boolean {
  let threw = false;
  const result = handleWeaponTransport({
    requested: host.consumeThrow(),
    player: host.player,
    blade: host.blade,
    cooldown: host.state.throwCooldown,
    onThrow: (throwId) => {
      threw = true;
      host.run.weaponStats.throws++;
      host.logThrowLaunch(throwId);
      host.burst(host.blade.x, host.blade.y, host.blade.vx, host.blade.vy, 6);
      host.shake();
      host.sound("throwBlade");
      host.fireThrowLaunch(throwId);
    },
    onRecall: host.activateThrowSecondary,
    onQueued: (x, y) => {
      host.floater(x, y - 40, "LINK QUEUED", false, "bladeTrail");
    },
    onTooFar: (x, y) => {
      host.observeTutorialAttempt?.({ kind: "recall", result: "too-far" });
      host.floater(x, y - 40, "too far", false);
    },
  });
  host.state.throwCooldown = result.cooldown;
  return threw;
}

function runPlatformLifecycle(host: LiveOpeningPhaseHost, dt: number): void {
  const broken = host.run._brokenPlats ?? [];
  for (const intent of advancePlatformLifecycle(host.platforms, broken, dt)) {
    const x = intent.platform.x + intent.platform.w / 2;
    if (intent.type === "break") {
      const color = intent.color && intent.color.length > 0 ? intent.color : "ink";
      host.ring(x, intent.platform.y, 18, color);
      host.burst(x, intent.platform.y, 0, 1, 8, color);
    } else host.ring(x, intent.platform.y, 12, "reform");
  }
  if (!host.run._brokenPlats && broken.length > 0) host.run._brokenPlats = broken;
}

function runBosses(host: LiveOpeningPhaseHost, dt: number): void {
  stepBossRuntime({
    dt,
    players: everyPlayer(host),
    platforms: host.platforms,
    enemies: host.enemies,
    run: host.run,
    thawMultiplier: host.config.source.thawSpeedMult || 1.35,
    maximumScrollSpeed: host.config.source.scrollSpeedMax,
    unlockWitness: host.unlockWitness,
    advanceSourceUnmake: (boss, dt) => host.advanceSourceUnmake(boss as LiveEnemy, dt),
    spawnAdds: (boss) => host.spawnBossAdds(boss as LiveEnemy),
    spawnClone: (boss) => {
      host.spawnBossClone(boss as LiveEnemy);
    },
    floater: (x, y, text) => {
      host.floater(x, y, text, true, "charger");
    },
    dramaticBeat: host.dramaticBeat,
    removeClone: (clone) => {
      host.removeBossClone(clone as LiveEnemy);
    },
    spikeImpact: (enemy) => {
      const ground = enemy.y + enemy.hh;
      host.ring(enemy.x, ground, 10, "slam");
      host.burst(enemy.x, ground, 0, -1, 7, "slam");
      host.shake(true);
      host.sound("slam");
    },
  });
}
