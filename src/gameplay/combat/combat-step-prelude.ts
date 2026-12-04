import type { BladePlatformPort } from "../entities/blade-contracts";
import type { BladeWeaponEvent } from "../entities/blade-contracts";
import { GameMath } from "../../domain/geometry";

export interface CombatPreludePlayer {
  /** This player's own upgrades. */
  readonly mods: Readonly<CombatPreludeMods>;
  cinematicProtected: boolean;
  cinematicGraceT: number;
  flowDR: number;
  hazardT: number;
  moveBoost: number;
  tempoT: number;
  afterimageT: number;
  afterimageSpeedMult: number;
  supportPlatform: unknown;
  voidLane: unknown;
  voidMajorWindow: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  heal(amount: number): void;
  update(dt: number, platforms: readonly BladePlatformPort[]): void;
}

export interface CombatPreludeBlade {
  state: string;
  secondaryStartedNew: boolean;
  linkBrokenNew: string | false;
  weapon?: Readonly<{ id?: string }> | null;
  drainWeaponEvents(): readonly BladeWeaponEvent[];
  update(dt: number, player: CombatPreludePlayer, platforms: readonly BladePlatformPort[]): void;
}

export interface CombatPreludeMods {
  flowGuard?: boolean;
  flowRegen?: boolean;
  cinderSlow?: boolean;
  secondPass?: number;
  redirect?: boolean;
  stormBurst?: boolean;
  concussive?: number;
  concStun?: boolean;
  concRefund?: boolean;
  phantomDash?: number;
  phantomRefund?: boolean;
  cinder?: boolean;
  overrun?: number;
  overrunStacks?: number;
}
export interface CombatPreludeRun {
  readonly mult: number;
  lifestealCd: number;
  readonly weaponStats: { distanceMoved: number };
  readonly voidScroll?: unknown;
}

/** One player's part of the prelude: the player, their blade and what carries over between their ticks. */
export interface CombatPreludeSlot {
  readonly player: CombatPreludePlayer;
  readonly blade: CombatPreludeBlade;
  readonly protection: { active: boolean; lastMode: string | null };
  readonly timers: { throwCooldown: number };
  readonly tuning: { flowGuardTier: number; flowGuardMultiplier: number; thrownMoveBoost: number };
  readonly overrunMovementMultiplier: number;
}

export interface CombatStepPreludeOptions {
  readonly dt: number;
  readonly blocking: boolean;
  readonly playerMode: string;
  readonly run: CombatPreludeRun;
  readonly platforms: readonly BladePlatformPort[];
  /**
   * Runs `step` for each player in order with that player acting, so the hooks below act for them. Each
   * part of the prelude runs for every player before the next part, and the world's parts run once
   * between them, in the order solo play has always had.
   */
  eachPlayer(step: (slot: CombatPreludeSlot) => void): void;
  stepCinematic(dt: number): void;
  flushClosingInput(): void;
  updateWeaponAbilities(dt: number): void;
  flushWeaponActions(events: readonly BladeWeaponEvent[]): void;
  updateZonesAndWalls(dt: number): void;
  syncVoidSupport(): void;
  activateThrowSecondary(): void;
}

/** What one player's blade did in the prelude, for the secondary step that follows it. */
export interface CombatPreludePlayerResult {
  readonly previousBladeState: string;
  readonly wasReturning: boolean;
  readonly linkBreakReason: string | false;
}

export interface CombatStepPreludeResult {
  readonly blocked: boolean;
  /** One entry per player, in player order; empty when a scene blocks the tick. */
  readonly players: readonly CombatPreludePlayerResult[];
}

export function stepCombatPrelude(options: CombatStepPreludeOptions): CombatStepPreludeResult {
  const { dt, run } = options;
  if (options.blocking) {
    options.eachPlayer(({ player, protection }) => {
      player.cinematicProtected = true;
      protection.active = true;
      protection.lastMode = options.playerMode;
    });
    options.stepCinematic(dt);
    return { blocked: true, players: [] };
  }
  options.eachPlayer(({ player, protection, tuning }) => {
    if (protection.active) {
      player.cinematicProtected = false;
      player.cinematicGraceT = Math.max(
        player.cinematicGraceT,
        protection.lastMode === "landing" || protection.lastMode === "finalLanding" ? 0.7 : 0.45,
      );
      protection.lastMode = null;
      protection.active = false;
      options.flushClosingInput();
    }
    player.flowDR = player.mods.flowGuard && run.mult >= tuning.flowGuardTier ? tuning.flowGuardMultiplier : 1;
    if (player.mods.flowRegen && run.mult >= 3) player.heal(7 * dt);
  });
  if (run.lifestealCd > 0) run.lifestealCd -= dt;
  options.eachPlayer(({ player, timers }) => {
    if (timers.throwCooldown > 0) timers.throwCooldown -= dt;
    options.updateWeaponAbilities(dt);
    if (player.hazardT > 0) player.hazardT = Math.max(0, player.hazardT - dt);
  });
  options.updateZonesAndWalls(dt);
  const players: CombatPreludePlayerResult[] = [];
  options.eachPlayer((slot) => {
    players.push(movePlayerAndBlade(options, slot));
  });
  return { blocked: false, players };
}

function movePlayerAndBlade(options: CombatStepPreludeOptions, slot: CombatPreludeSlot): CombatPreludePlayerResult {
  const { dt, run } = options;
  const { player, blade, tuning } = slot;
  player.moveBoost =
    (blade.state !== "held" ? tuning.thrownMoveBoost : 1) *
    slot.overrunMovementMultiplier *
    (player.tempoT > 0 ? 1.18 : 1) *
    (player.afterimageT > 0 ? player.afterimageSpeedMult : 1);
  player.update(dt, options.platforms);
  run.weaponStats.distanceMoved += GameMath.hypot(player.vx, player.vy) * dt;
  if (run.voidScroll) options.syncVoidSupport();
  else {
    player.supportPlatform = null;
    player.voidLane = null;
    player.voidMajorWindow = false;
  }
  const previousBladeState = blade.state,
    wasReturning = previousBladeState === "returning";
  blade.update(dt, player, options.platforms);
  options.flushWeaponActions(blade.drainWeaponEvents());
  if (blade.secondaryStartedNew) {
    blade.secondaryStartedNew = false;
    options.activateThrowSecondary();
  }
  const linkBreakReason = blade.linkBrokenNew;
  if (linkBreakReason) blade.linkBrokenNew = false;
  return { previousBladeState, wasReturning, linkBreakReason };
}
