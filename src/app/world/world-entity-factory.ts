import type { TearWorldEntityConstructionPort } from "../../gameplay/runtime/tear-world-entity-construction";
import { createTearWorldLegacyEntityConstruction } from "../../gameplay/runtime/tear-world-legacy-entity-construction";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type {
  GameBlade,
  GameEnemy,
  GamePlayer,
  GameProjectile,
  GameRun,
} from "../../gameplay/runtime/game-runtime-state";
import { makeCombatEnemy } from "../shell/runtime-type-guards";
import { applyVariant, findVariant } from "../../gameplay/variants";
import { playerTuning } from "../../config/player-tuning";

export type LiveWorldEntityDependencies = Pick<
  GameRuntimeDependencies,
  | "CONFIG"
  | "Player"
  | "Blade"
  | "Projectile"
  | "Charger"
  | "Ranged"
  | "Flyer"
  | "Bomber"
  | "Armored"
  | "Wraith"
  | "Chimera"
  | "Warden"
  | "Colossus"
  | "Aldric"
  | "Rimehound"
  | "Rootbound"
  | "RootboundRebuild"
  | "WhiteHart"
  | "MirrorHost"
  | "Source"
  | "VoidWisp"
  | "ReflectionEnemy"
  | "Support"
  | "Rootbinder"
>;

export type LiveWorldEntityConstructionPort = TearWorldEntityConstructionPort<
  GameRun,
  GamePlayer,
  GameBlade,
  GameEnemy,
  GameProjectile
>;

/**
 * Outward adapter for the production constructors. Gameplay owns the stable
 * IDs and selection; this app module only binds legacy classes to those ports.
 */
export function createLiveWorldEntityFactory(
  dependencies: LiveWorldEntityDependencies,
  copiedPlayer: () => GamePlayer,
): LiveWorldEntityConstructionPort {
  const enemy = (value: unknown): GameEnemy => makeCombatEnemy(value);
  return createTearWorldLegacyEntityConstruction<
    GameRun,
    GamePlayer,
    GameBlade,
    GameEnemy,
    GameProjectile,
    GamePlayer["mods"]
  >({
    createPlayer: (x, y, playerIndex) =>
      new dependencies.Player(x, y, playerTuning(dependencies.CONFIG, playerIndex), playerIndex),
    createBlade: (playerIndex) => new dependencies.Blade(playerTuning(dependencies.CONFIG, playerIndex)),
    createProjectile: (x, y, vx, vy) => new dependencies.Projectile(x, y, vx, vy),
    copiedPlayer,
    echoMods: (player) => player.mods,
    enemy: {
      charger: (x, y) => enemy(new dependencies.Charger(x, y)),
      ranged: (x, y) => enemy(new dependencies.Ranged(x, y)),
      flyer: (x, y) => enemy(new dependencies.Flyer(x, y)),
      bomber: (x, y) => enemy(new dependencies.Bomber(x, y)),
      armored: (x, y) => enemy(new dependencies.Armored(x, y)),
      wraith: (x, y) => enemy(new dependencies.Wraith(x, y)),
      chimera: (x, y) => enemy(new dependencies.Chimera(x, y)),
      warden: (x, y) => enemy(new dependencies.Warden(x, y)),
      colossus: (x, y) => enemy(new dependencies.Colossus(x, y)),
      aldric: (x, y) => enemy(new dependencies.Aldric(x, y)),
      rootbound: (x, y) => enemy(new dependencies.Rootbound(x, y)),
      rootboundRebuild: (x, y) => enemy(new dependencies.RootboundRebuild(x, y)),
      whiteHart: (x, y) => enemy(new dependencies.WhiteHart(x, y)),
      rimehound: (x, y) => enemy(new dependencies.Rimehound(x, y)),
      // Echo must use the live Mirror host, not a visual puppet.
      echo: (x, y, mods) => enemy(new dependencies.MirrorHost(x, y, mods)),
      source: (x, y) => enemy(new dependencies.Source(x, y)),
      voidWisp: (x, y) => enemy(new dependencies.VoidWisp(x, y)),
      reflection: (x, y) => enemy(new dependencies.ReflectionEnemy(x, y)),
      support: (x, y, kind) =>
        kind === "rootbinder" ? enemy(new dependencies.Rootbinder(x, y)) : enemy(new dependencies.Support(x, y, kind)),
    },
    rebindEchoMods(actor, mods): void {
      // Codec hydration clones `_mods`; restore the Echo host's link to the copied
      // player's upgrades once that player has been decoded.
      (actor as GameEnemy & { _mods?: GamePlayer["mods"] })._mods = mods;
    },
    finalizeEnemy(factoryId, actor): void {
      const variantId = actor.variant;
      if (typeof variantId !== "string" || variantId === "") return;
      const variant = findVariant(factoryId, variantId);
      if (variant === null)
        throw new RangeError(`unknown ${factoryId} variant during live State Setup restore: ${variantId}`);
      // Complete snapshots already carry the source-applied behavior and
      // stats. Reapplying a stat-scaling variant would drift their hashes;
      // freshly built payloads omit variantName and still need application.
      if (actor.variantName === variant.name && typeof actor.behavior === "string" && actor.behavior !== "") return;
      applyVariant(actor, variant);
    },
  });
}
