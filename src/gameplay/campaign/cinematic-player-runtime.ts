import { GameMath } from "../../domain/geometry";

/**
 * The player under a boss ritual, the one scene left (cinematics PR 5 removes it): held where they stand, while
 * their blade settles with the trigger released. Every other beat in the game is played on the live combat step.
 */
export interface CinematicRuntimePlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hw: number;
  hh: number;
  onGround: boolean;
  facing: number;
  updateSafetyTimers(dt: number): void;
}

export interface CinematicRuntimeBlade {
  /** The trigger the blade reads in place of the player's input. */
  lmbOverride?: boolean;
  update(dt: number, player: CinematicRuntimePlayer, platforms: readonly CinematicRuntimePlatform[]): void;
}

export interface CinematicRuntimePlatform {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly floor?: boolean;
  readonly oneway?: boolean;
  readonly void?: boolean;
  readonly materializationState?: string;
}

export interface CinematicPlayerRuntimeOptions {
  readonly dt: number;
  readonly player: CinematicRuntimePlayer;
  readonly blade: CinematicRuntimeBlade | null;
  readonly platforms: readonly CinematicRuntimePlatform[];
}

export function stepCinematicPlayer(options: CinematicPlayerRuntimeOptions): void {
  const { player, dt } = options;
  player.vx *= GameMath.exp(-10 * dt);
  player.vy = 0;
  player.updateSafetyTimers(dt);
  const blade = options.blade;
  if (blade === null) return;
  // The player is not in control, so the weapon sees the trigger released: a shot fired here (Riftlock's
  // recoil) would move the player the scene holds.
  const trigger = blade.lmbOverride;
  blade.lmbOverride = false;
  blade.update(dt, player, options.platforms);
  if (trigger === undefined) delete blade.lmbOverride;
  else blade.lmbOverride = trigger;
}
