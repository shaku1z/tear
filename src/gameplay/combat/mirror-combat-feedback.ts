/**
 * The Mirror's per-tick combat read.
 *
 * The Echo watches how the player fights and answers it, so this advance is
 * simulation, not feedback: skipping it leaves the boss inert. Only the
 * shatter floater and the queued effect flush around it are presentation.
 *
 * Every host that fights the Echo — live, detached, replay, headless — must
 * run this, which is why it lives here rather than inside the live adapter.
 */
export interface MirrorCombatPort<Player, Blade> {
  active: boolean;
  /** The enemy the reflection lives in; it fights the player its host targets (`pickEnemyTarget`). */
  readonly host?: { readonly dead?: boolean; readonly targetPlayer?: number } | null;
  updateCombat(seconds: number, player: Player, blade: Blade): void;
}

/** The player the Mirror fights: its host's target, else the first. */
export function mirrorTarget(mirror: Pick<MirrorCombatPort<unknown, unknown>, "host">, players: number): number {
  const target = mirror.host?.targetPlayer ?? 0;
  return target < players ? target : 0;
}

/** Advances the Mirror against its host's target and reports whether the reflection just shattered. */
export function updateMirrorCombat<Player, Blade>(
  mirror: MirrorCombatPort<Player, Blade>,
  seconds: number,
  players: readonly Player[],
  blades: readonly Blade[],
): boolean {
  if (!mirror.active) return false;
  const target = mirrorTarget(mirror, players.length);
  const player = players[target];
  const blade = blades[target];
  if (player === undefined || blade === undefined) return false;
  mirror.updateCombat(seconds, player, blade);
  if (mirror.host?.dead !== true) return false;
  mirror.active = false;
  return true;
}
