import type { AuroraTransportActor, AuroraTransportKind } from "../aurora-track-runtime";
import { fieldEnemyClass } from "../field-runtime";
import { createPaleEnvironmentFeature } from "../pale-environment-feature";
import { bladeActorId, playerActorId } from "./actor-entities";

interface DirectionInput {
  right(): boolean;
  left(): boolean;
}
export interface LiveAuroraPlayer {
  readonly departed?: boolean;
  x: number;
  y: number;
  vx: number;
  aiInput?: DirectionInput;
}
export interface LiveAuroraBlade {
  x: number;
  y: number;
  vx: number;
  state: string;
}
export interface LiveAuroraEnemy {
  x: number;
  y: number;
  vx: number;
  weight?: number;
  isBoss?: boolean;
  auroraBossChargeActive?: boolean;
  cfg?: Readonly<{ speed?: number }>;
  onAuroraTrackInfluence?(direction: -1 | 1, onTrack: boolean): void;
}
export interface LiveAuroraProjectile {
  x: number;
  y: number;
  vx: number;
  dead: boolean;
  deflected: boolean;
}
interface AuroraEnvironment {
  addFeature(feature: ReturnType<typeof createPaleEnvironmentFeature>): void;
  setFeatureActorSource(featureId: string, slot: string, source: () => readonly AuroraTransportActor[]): void;
}

/** How fast one player and their thrown blade move on their own, from that player's tuning. */
export interface LiveAuroraPlayerTuning {
  readonly playerAcceleration: number;
  readonly playerMaximumSpeed: number;
  readonly bladeAcceleration: number;
  readonly bladeMaximumSpeed: number;
}

export interface LiveAuroraTrackTuning {
  /** Each player's own speeds, in player order. A player past the end uses the first player's. */
  readonly players: readonly [LiveAuroraPlayerTuning, ...LiveAuroraPlayerTuning[]];
  readonly projectileAcceleration: number;
  readonly projectileMaximumSpeed: number;
}

function velocityIntent(value: number): number {
  return value === 0 ? 0 : Math.sign(value);
}

/** Binds live mutable transport subjects to the shared fixed-step environment port. */
export function bindLiveAuroraTrackActors(
  environment: AuroraEnvironment,
  players: () => readonly LiveAuroraPlayer[],
  blades: () => readonly LiveAuroraBlade[],
  enemies: () => readonly LiveAuroraEnemy[],
  projectiles: () => readonly LiveAuroraProjectile[],
  actorId: (enemy: LiveAuroraEnemy) => string,
  projectileId: (projectile: LiveAuroraProjectile) => string,
  tuning: LiveAuroraTrackTuning,
): void {
  environment.addFeature(createPaleEnvironmentFeature());
  environment.setFeatureActorSource("pale", "aurora-track", () => {
    const actors: AuroraTransportActor[] = [];
    // Each player, then their thrown blade, in player order; then enemies and deflected shots.
    const liveBlades = blades();
    players().forEach((hero, index) => {
      if (hero.departed === true) return;
      const input = hero.aiInput;
      const own = tuning.players[index] ?? tuning.players[0];
      actors.push({
        id: playerActorId(index),
        kind: "player",
        get x() {
          return hero.x;
        },
        get y() {
          return hero.y;
        },
        get intentX() {
          return input === undefined ? 0 : (input.right() ? 1 : 0) - (input.left() ? 1 : 0);
        },
        normalAcceleration: own.playerAcceleration,
        maximumSpeed: own.playerMaximumSpeed,
        get vx() {
          return hero.vx;
        },
        set vx(value: number) {
          hero.vx = value;
        },
      });
      const liveBlade = liveBlades[index];
      if (liveBlade === undefined || liveBlade.state === "held" || liveBlade.state === "embedded") return;
      actors.push({
        id: bladeActorId(index),
        kind: "thrown-blade",
        get x() {
          return liveBlade.x;
        },
        get y() {
          return liveBlade.y;
        },
        get intentX() {
          return velocityIntent(liveBlade.vx);
        },
        normalAcceleration: own.bladeAcceleration,
        maximumSpeed: own.bladeMaximumSpeed,
        get vx() {
          return liveBlade.vx;
        },
        set vx(value: number) {
          liveBlade.vx = value;
        },
      });
    });

    for (const enemy of enemies()) {
      const speed = enemy.cfg?.speed ?? Math.max(1, Math.abs(enemy.vx));
      const kind: AuroraTransportKind =
        enemy.isBoss === true
          ? enemy.auroraBossChargeActive === true
            ? "boss-charge"
            : "boss"
          : fieldEnemyClass(enemy);
      actors.push({
        id: actorId(enemy),
        kind,
        get x() {
          return enemy.x;
        },
        get y() {
          return enemy.y;
        },
        get intentX() {
          return velocityIntent(enemy.vx);
        },
        normalAcceleration: speed * 4,
        maximumSpeed: speed * 4,
        get vx() {
          return enemy.vx;
        },
        set vx(value: number) {
          enemy.vx = value;
        },
        onInfluenced: (direction, onTrack) => enemy.onAuroraTrackInfluence?.(direction, onTrack),
      });
    }

    projectiles().forEach((projectile) => {
      if (projectile.dead || !projectile.deflected) return;
      actors.push({
        id: projectileId(projectile),
        kind: "deflected-projectile",
        get x() {
          return projectile.x;
        },
        get y() {
          return projectile.y;
        },
        get intentX() {
          return velocityIntent(projectile.vx);
        },
        normalAcceleration: tuning.projectileAcceleration,
        maximumSpeed: tuning.projectileMaximumSpeed,
        get vx() {
          return projectile.vx;
        },
        set vx(value: number) {
          projectile.vx = value;
        },
      });
    });
    return actors;
  });
}
