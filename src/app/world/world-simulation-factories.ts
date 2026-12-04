import type { TearWorldEntityPresentationPorts } from "../../gameplay/runtime/tear-world-simulation-factories";
import type { CosmeticLooks } from "../../presentation/cosmetic-styles";
import { createEnemyPresentation } from "../../presentation/enemies/enemy-presentation";
import { createBladeRenderer } from "../../presentation/entities/blade-renderer";
import { createMirrorRenderer } from "../../presentation/entities/mirror-renderer";
import { createPlayerRenderer } from "../../presentation/entities/player-renderer";
import { createProjectileRenderer } from "../../presentation/entities/projectile-renderer";

type EnemyPresentationOptions = Parameters<typeof createEnemyPresentation>[0];

/** The part of a player's tuning a blade's drawing reads. */
type BladeCountTuning = Readonly<{
  weapons: Readonly<{ chainblade: Readonly<{ linkSegments: number }>; riftlock: Readonly<{ chambers: number }> }>;
}>;

/**
 * The application-facing renderer adapter for one world. It binds Canvas
 * renderers to structural entity ports; constructor selection remains in the
 * portable gameplay factory.
 */
export interface LiveWorldSimulationPresentationAdapterOptions {
  readonly clock: { readonly sim: number };
  readonly effects: Parameters<typeof createMirrorRenderer>[0]["effects"];
  readonly ui: EnemyPresentationOptions["UI"];
  readonly configuration: Readonly<{
    accessibility: EnemyPresentationOptions["A11Y"];
    config: EnemyPresentationOptions["policy"] &
      Readonly<{
        juice: Readonly<{ trailAlpha: number }>;
        players: readonly [BladeCountTuning, ...BladeCountTuning[]];
      }>;
    graphics: EnemyPresentationOptions["GFX"];
    theme: EnemyPresentationOptions["THEME"];
  }>;
  readonly geometry: Readonly<{
    clamp: EnemyPresentationOptions["clamp"];
    len: EnemyPresentationOptions["len"];
    lerp: EnemyPresentationOptions["lerp"];
  }>;
  readonly cosmeticRandom: () => number;
  /** Who wears which cosmetics in this world: every blade is drawn with the style these looks give it. */
  readonly looks: CosmeticLooks;
}

/**
 * Builds the real Canvas renderer ports for one world.
 *
 * Configuration, graphics, theme, accessibility and geometry are explicit
 * presentation/tuning inputs. Cosmetic emission entropy is a captured world
 * owner. Everything a running world mutates — the clock,
 * effect sink, sound sink, input source, and named RNG streams — arrives here
 * explicitly. Constructing this twice yields two fully independent factory
 * sets; the live application still constructs exactly one.
 */
export function createLiveWorldSimulationPresentationAdapter(
  options: LiveWorldSimulationPresentationAdapterOptions,
): TearWorldEntityPresentationPorts {
  const { clock, effects, ui, configuration, geometry, cosmeticRandom, looks } = options;
  const { accessibility, config, graphics, theme } = configuration;
  const { aldric, bossTheater, chargedShot, colors, exotic, juice, source, warden, world, view } = config;
  const playerPresentation = createPlayerRenderer({ colors: config.colors, graphics, theme, clamp: geometry.clamp });
  const bladePresentation = createBladeRenderer({
    clock,
    policy: {
      colors,
      juice,
      // No upgrade changes these, so every player's blade draws with the first player's counts.
      chainSegments: config.players[0].weapons.chainblade.linkSegments,
      chamberCount: config.players[0].weapons.riftlock.chambers,
    },
    graphics,
    theme,
    clamp: geometry.clamp,
    len: geometry.len,
    lerp: geometry.lerp,
    looks,
  });
  const projectilePresentation = createProjectileRenderer({
    clock,
    policy: { colors, world },
    graphics,
    theme,
    clamp: geometry.clamp,
  });
  const mirrorPresentation = createMirrorRenderer({
    clock,
    policy: { colors, world },
    effects,
    graphics,
    theme,
    clamp: geometry.clamp,
    cosmeticRandom,
  });
  const enemyPresentation = createEnemyPresentation({
    A11Y: accessibility,
    CLOCK: clock,
    policy: { aldric, bossTheater, chargedShot, colors, exotic, source, warden, world, view },
    GFX: graphics,
    THEME: theme,
    UI: ui,
    clamp: geometry.clamp,
    len: geometry.len,
    lerp: geometry.lerp,
  });
  return Object.freeze({
    blade: bladePresentation,
    player: playerPresentation,
    projectile: projectilePresentation,
    enemy: Object.freeze({ port: enemyPresentation, install: enemyPresentation.install }),
    mirror: mirrorPresentation,
  });
}
