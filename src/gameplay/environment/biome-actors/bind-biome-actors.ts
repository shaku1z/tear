import type { CONFIG } from "../../../config/game-config";
import type { EnvironmentRuntime } from "../environment-runtime";
import type { BiomeActorEnemy, BiomeActorPlayer } from "./actor-entities";
import {
  bindLiveAuroraTrackActors,
  type LiveAuroraBlade,
  type LiveAuroraEnemy,
  type LiveAuroraPlayer,
  type LiveAuroraPlayerTuning,
  type LiveAuroraProjectile,
} from "./aurora-track-actors";
import type { BloomWellEntity } from "./bloom-well-actors";
import { bindLiveVerdantActors } from "./rootbound-actors";
import { bindLiveWhiteHartActors } from "./white-hart-actors";

export interface BiomeActorSources {
  readonly environment: EnvironmentRuntime;
  readonly config: typeof CONFIG;
  /** Every player, in player order; stage objects act on each (`playerActorId` names them). */
  readonly players: () => readonly (BiomeActorPlayer & LiveAuroraPlayer & BloomWellEntity)[];
  /** Every player's blade, in the same order. */
  readonly blades: () => readonly LiveAuroraBlade[];
  readonly enemies: () => readonly (BiomeActorEnemy & LiveAuroraEnemy & BloomWellEntity)[];
  readonly projectiles: () => readonly LiveAuroraProjectile[];
  /** Stable combat identity; the combat runtime is constructed after the bindings. */
  readonly entityId: (entity: object, prefix: "enemy" | "projectile") => string;
}

/**
 * The one registration path for biome actors. Live play, the production replay world and headless
 * runs all call this, so a new biome's actors are bound everywhere once they are added here.
 * Order matters for determinism: Verdant, then Pale's Aurora Track, then the White Hart.
 */
export function bindBiomeActors(sources: BiomeActorSources): void {
  const { environment, config, players, enemies, entityId } = sources;
  const enemyId = (enemy: object) => entityId(enemy, "enemy");
  const [first, ...rest] = config.players.map((tuning): LiveAuroraPlayerTuning => ({
    playerAcceleration: tuning.player.groundAccel,
    playerMaximumSpeed: tuning.player.moveSpeed,
    bladeAcceleration: tuning.blade.throw.speed,
    bladeMaximumSpeed: tuning.blade.throw.maxSpeed,
  }));
  if (first === undefined) throw new Error("A world's configuration holds at least one player's tuning");
  bindLiveVerdantActors(environment, players, enemies, enemyId, config);
  bindLiveAuroraTrackActors(
    environment,
    players,
    sources.blades,
    enemies,
    sources.projectiles,
    enemyId,
    (projectile) => entityId(projectile, "projectile"),
    {
      players: [first, ...rest],
      projectileAcceleration: config.proj.speed,
      projectileMaximumSpeed: config.chargedShot.speed,
    },
  );
  bindLiveWhiteHartActors(environment, players, enemies, enemyId);
}
