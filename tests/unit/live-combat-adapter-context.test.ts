import { describe, expect, it } from "vitest";
import {
  createLiveCollisionStateView,
  createLiveCombatAdapters,
  type LiveCombatAdapterContext,
} from "../../src/app/combat/combat-adapter-context";
import type { CombatEntityRuntime } from "../../src/gameplay/combat/combat-entity-runtime";
import type { LiveCollisionPhaseHost, LiveCollisionPhaseState } from "../../src/gameplay/combat/live-collision-phase";
import type { LiveOpeningPhaseHost, LiveOpeningState } from "../../src/gameplay/combat/live-opening-phase";

describe("live combat adapter context", () => {
  it("reads and writes only the requested collision-state field", () => {
    let hitStop = 0;
    const enemies: LiveCollisionPhaseState["enemies"] = [];
    let enemyReads = 0,
      enemyWrites = 0;
    const state = createLiveCollisionStateView({
      hitStop: () => hitStop,
      setHitStop: (value) => {
        hitStop = value;
      },
      slowMotion: () => 0,
      setSlowMotion: () => undefined,
      shake: () => 0,
      setShake: () => undefined,
      enemies: () => {
        enemyReads += 1;
        return enemies;
      },
      setEnemies: () => {
        enemyWrites += 1;
      },
      projectiles: () => [],
      setProjectiles: () => undefined,
      floaters: () => [],
      setFloaters: () => undefined,
    });

    expect(state.hitStop).toBe(0);
    state.hitStop = 0.25;
    expect(hitStop).toBe(0.25);
    expect(enemyReads).toBe(0);
    expect(enemyWrites).toBe(0);
    expect(state.enemies).toBe(enemies);
    expect(enemyReads).toBe(1);
  });

  it("reads replaceable live values lazily and writes scalar state through", () => {
    const openingState: LiveOpeningState = {
      throwCooldown: 1,
      wasDashing: false,
      wasSwinging: false,
      wasOnGround: true,
      dashGhostTime: 0,
      landingVelocity: 0,
    };
    const collisionState = {
      hitStop: 0,
      slowMotion: 0,
      shake: 0,
      enemies: [],
      projectiles: [],
      floaters: [],
    } as LiveCollisionPhaseState;
    const firstPlayer = { x: 1 } as LiveOpeningPhaseHost["player"];
    const secondPlayer = { x: 2 } as LiveOpeningPhaseHost["player"];
    let player = firstPlayer;
    const openingValues = {
      player,
      blade: {},
      run: {},
      enemies: [],
      projectiles: [],
      platforms: [],
      width: 1600,
      blocking: false,
      playerMode: "normal",
      protection: { active: false, lastMode: null },
      lowGraphics: false,
      transformationBlocked: false,
    } as unknown as LiveOpeningPhaseHost;
    const context = {
      entities: {},
      opening: {
        values: {
          player: () => player,
          blade: () => openingValues.blade,
          run: () => openingValues.run,
          enemies: () => openingValues.enemies,
          projectiles: () => openingValues.projectiles,
          platforms: () => openingValues.platforms,
          width: () => openingValues.width,
          blocking: () => openingValues.blocking,
          playerMode: () => openingValues.playerMode,
          protection: () => openingValues.protection,
          state: () => openingState,
          lowGraphics: () => openingValues.lowGraphics,
          transformationBlocked: () => openingValues.transformationBlocked,
        },
        actions: {},
      },
      collision: {
        values: {
          player: () => player,
          blade: () => openingValues.blade,
          run: () => openingValues.run,
          width: () => 1600,
        },
        actions: {},
        state: collisionState,
      },
      kill: {},
    } as unknown as LiveCombatAdapterContext;

    const adapters = createLiveCombatAdapters(context);
    expect(adapters.opening.player).toBe(firstPlayer);
    player = secondPlayer;
    expect(adapters.opening.player).toBe(secondPlayer);
    adapters.opening.state.throwCooldown = 4;
    expect(openingState.throwCooldown).toBe(4);

    const combat = {} as CombatEntityRuntime;
    const collision = adapters.collisionFor(combat);
    expect(adapters.collisionFor(combat)).toBe(collision);
    collision.state.hitStop = 0.25;
    expect(collisionState.hitStop).toBe(0.25);
    expect(collision.player).toBe(secondPlayer as unknown as LiveCollisionPhaseHost["player"]);
  });
});
