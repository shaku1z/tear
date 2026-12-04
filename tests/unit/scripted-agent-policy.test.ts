import { describe, expect, it } from "vitest";

import type { TearAgentObservation } from "../../src/agents/contracts";
import {
  BladeMotorModule,
  MovementModule,
  PURSUE_AFTER_TICKS,
  SCRIPTED_POLICY_PROFILES,
  TearScriptedPolicy,
} from "../../src/agents/scripted-policy";
import type { TearObservationV1, TearObservedActorV1 } from "../../src/tearbench";
import { createBlade } from "../../src/gameplay/entities/blade";
import { applyWeapon } from "../../src/gameplay/weapons";
import { CONFIG } from "../../src/config/game-config";
import { clamp, len, lerp, lerpAngle } from "../../src/domain/geometry";
import { createLiveAuthoritativeInputAdapter } from "../../src/gameplay/runtime/authoritative-input-adapter";
import { AuthoritativeInputState } from "../../src/gameplay/runtime/authoritative-input";
import { EnvelopeSequencer } from "../../src/domain/envelopes";
import { projectLiveBladeMechanics } from "../../src/tearbench/live-observation-actors";

function state(
  tick: number,
  entities: readonly TearObservedActorV1[],
  patch: Partial<TearObservationV1["player"]> = {},
  bladeState = "held",
): TearObservationV1 {
  return {
    format: "tear-contract",
    kind: "observation",
    schemaVersion: 1,
    tick,
    observationClass: "structured-state",
    player: {
      x: 100,
      y: 600,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      facing: 1,
      grounded: true,
      dashCharges: 1,
      ...patch,
    },
    blade: {
      handX: 120,
      handY: 580,
      tipX: 180,
      tipY: 560,
      vx: 0,
      vy: 0,
      tipSpeed: 0,
      state: bladeState,
    },
    entities,
    run: {
      mode: "campaign",
      difficulty: "easy",
      weapon: "sword",
      stage: "grounds",
      wave: 1,
      score: 0,
      elapsedTicks: tick,
    },
    availableActions: ["move", "jump", "dash", "aim", "weapon"],
  };
}

function actor(id: string, x: number, y = 600, kind: TearObservedActorV1["kind"] = "charger"): TearObservedActorV1 {
  return { id, kind, x, y, vx: 0, vy: 0, hpRatio: 1, threat: 1 };
}

function observation(current: TearObservationV1): TearAgentObservation {
  return { state: current, ui: { screen: "playing" } };
}

describe("deterministic scripted agent hierarchy", () => {
  it("rearms real Riftlock fire through public readiness and canonical motor edges at 120 Hz", () => {
    const config = structuredClone(CONFIG),
      clock = { sim: 0 };
    const Blade = createBlade({
      CLOCK: clock,
      CONFIG: config,
      Input: {
        touchAim: false,
        stickAim: null,
        locked: false,
        mouseX: 500,
        mouseY: 500,
        tetherHeld: false,
        consumeDelta: () => ({ x: 0, y: 0 }),
      },
      presentation: { draw: () => undefined },
      clamp,
      len,
      lerp,
      lerpAngle,
    });
    const blade = new Blade(config.players[0]),
      player = { x: 400, y: 500, vx: 0, vy: 0, facing: 1 };
    blade.weapon = applyWeapon(config.players[0], "riftlock");
    blade.resetRiftlock();
    const adapter = createLiveAuthoritativeInputAdapter({
      player: () => player,
      blade: () => blade,
      aimRadius: () => config.players[0].blade.aimRadius,
    });
    const motor = new BladeMotorModule(),
      input = new AuthoritativeInputState(),
      sequence = new EnvelopeSequencer();
    let rounds = 0,
      releases = 0,
      tether = 1;
    for (let tick = 1; tick <= 120 && rounds < 2; tick++) {
      const target = actor("close-opponent", blade.x + 40, blade.y),
        current = state(tick, [target]);
      const observed: TearObservationV1 = {
        ...current,
        run: { ...current.run, weapon: "riftlock" },
        blade: { ...current.blade, handX: blade.x, handY: blade.y, ...projectLiveBladeMechanics(blade, "A") },
      };
      const decision = motor.decide({ observation: observation(observed), target, profile: "competent" });
      releases += decision.actions.filter(
        (action) => action.type === "weapon" && action.intent === "primary" && action.phase === "released",
      ).length;
      adapter.actionPort.apply(
        input,
        tick,
        decision.actions.map((action) => sequence.command(tick, action)),
      );
      clock.sim = tick / 120;
      blade.update(1 / 120, player, []);
      rounds += blade.drainWeaponEvents().filter((event) => event.type === "razorRound").length;
      tether = Math.min(tether, blade.tetherFactor);
    }
    expect(rounds).toBe(2);
    expect(releases).toBeGreaterThan(0);
    // Holding the trigger between rounds draws the tether in, as it does for a player.
    expect(tether).toBeLessThan(0.9);
    expect(blade.riftChambers).toBe(config.players[0].weapons.riftlock.chambers - 2);
  });
  it("exercises slash, secondary, throw, recall, parry, navigation, jump, and dash mechanics", () => {
    const competent = new TearScriptedPolicy("competent");
    const style = new TearScriptedPolicy("style");
    const near = competent.decide(observation(state(10, [actor("near", 180)])));
    expect(near.trace.maneuver).toBe("slash");
    expect(near.actions).toContainEqual({ type: "weapon", intent: "primary", phase: "pressed" });

    const flourish = style.decide(observation(state(180, [actor("near", 180)])));
    expect(flourish.trace.maneuver).toBe("secondary");
    expect(flourish.actions).toContainEqual({ type: "weapon", intent: "secondary", phase: "pressed" });

    const distant = style.decide(observation(state(240, [actor("far", 750, 450)])));
    expect(distant.trace.maneuver).toBe("throw");
    expect(distant.actions).toContainEqual({ type: "weapon", intent: "throw", phase: "pressed" });
    expect(distant.actions.some((action) => action.type === "dash")).toBe(true);
    expect(distant.actions).toContainEqual({ type: "jump", phase: "pressed" });

    const recall = competent.decide(observation(state(21, [actor("far", 600)], {}, "thrown")));
    expect(recall.trace.maneuver).toBe("recall");

    const parryProjectile = { ...actor("shot", 260, 600, "projectile"), vx: -500 };
    const parry = competent.decide(observation(state(22, [parryProjectile])));
    expect(parry.trace.maneuver).toBe("parry");
  });

  it("clears representative early waves by acting through semantic controls", () => {
    const policy = new TearScriptedPolicy("competent");
    let enemies = [actor("enemy-1", 180), actor("enemy-2", 420), actor("enemy-3", 650)];
    let bladeState = "held";
    const traces = [];
    for (let tick = 0; tick < 120 && enemies.length > 0; tick += 1) {
      const decision = policy.decide(observation(state(tick, enemies, {}, bladeState)));
      traces.push(decision.trace);
      const attack = decision.actions.find((action) => action.type === "weapon");
      if (attack?.type === "weapon" && attack.intent === "throw") {
        bladeState = "thrown";
        enemies = enemies.slice(1);
      } else if (attack?.type === "weapon" && attack.intent === "recall") {
        bladeState = "held";
      } else if (attack?.type === "weapon" && (attack.intent === "primary" || attack.intent === "secondary")) {
        enemies = enemies.slice(1);
      }
    }
    expect(enemies).toEqual([]);
    expect(traces.some((trace) => trace.objective === "clear-wave")).toBe(true);
    expect(traces.every((trace) => trace.observationClass === "structured-state")).toBe(true);
  });

  it("is byte-deterministic for every initial profile under fixed observations", () => {
    const input = observation(state(77, [actor("a", 260), actor("b", 500)]));
    for (const profile of SCRIPTED_POLICY_PROFILES) {
      const decisions = Array.from({ length: 100 }, () =>
        JSON.stringify(new TearScriptedPolicy(profile).decide(input)),
      );
      expect(new Set(decisions), profile).toHaveLength(1);
    }
  });

  it("locks a living target and uses the real throw lifecycle for held-blade-immune wraiths", () => {
    const policy = new TearScriptedPolicy("competent");
    expect(policy.decide(observation(state(1, [actor("locked", 180), actor("other", 500)]))).trace.targetId).toBe(
      "locked",
    );
    const locked = policy.decide(observation(state(2, [actor("locked", 500), actor("other", 180)])));
    expect(locked.trace.targetId).toBe("locked");

    const wraith = new TearScriptedPolicy("competent").decide(
      observation(state(3, [actor("wraith", 220, 600, "wraith")])),
    );
    expect(wraith.actions).toContainEqual({ type: "weapon", intent: "throw", phase: "pressed" });
    const flying = new TearScriptedPolicy("competent").decide(
      observation(state(4, [actor("wraith", 500, 600, "wraith")], {}, "flying")),
    );
    expect(flying.actions.some((action) => action.type === "weapon")).toBe(false);
    const embedded = new TearScriptedPolicy("competent").decide(
      observation(state(5, [actor("wraith", 500, 600, "wraith")], {}, "embedded")),
    );
    expect(embedded.actions).toContainEqual({ type: "weapon", intent: "recall", phase: "pressed" });
  });

  it("recalls a launched Riftlock once and waits through its return route", () => {
    const policy = new TearScriptedPolicy("competent");
    const flying = state(40, [actor("target", 500)], {}, "flying");
    const recalled = policy.decide(observation({ ...flying, run: { ...flying.run, weapon: "riftlock" } }));
    expect(recalled.actions).toContainEqual({ type: "weapon", intent: "recall", phase: "pressed" });

    const returning = state(41, [actor("target", 500)], {}, "returning");
    const waiting = policy.decide(observation({ ...returning, run: { ...returning.run, weapon: "riftlock" } }));
    expect(waiting.actions.filter((action) => action.type === "weapon")).toEqual([
      { type: "weapon", intent: "primary", phase: "released" },
    ]);
    const unknown = state(42, [actor("close", 160)]);
    const unavailable = policy.decide(observation({ ...unknown, run: { ...unknown.run, weapon: "riftlock" } }));
    expect(unavailable.actions).toContainEqual({ type: "weapon", intent: "primary", phase: "released" });
  });

  it("evades a nearby movement threat without abandoning its locked attack target", () => {
    const policy = new TearScriptedPolicy("competent");
    const riftlockState = (tick: number, entities: readonly TearObservedActorV1[]) => {
      const current = state(tick, entities);
      return { ...current, run: { ...current.run, weapon: "riftlock" } } satisfies TearObservationV1;
    };
    expect(policy.decide(observation(riftlockState(1, [actor("locked", -300)]))).trace.targetId).toBe("locked");

    const decision = policy.decide(observation(riftlockState(2, [actor("locked", -300), actor("contact", 180)])));

    expect(decision.trace.targetId).toBe("locked");
    expect(decision.actions).toContainEqual({ type: "move", x: -1_000, y: 0 });
    expect(decision.actions).toContainEqual({ type: "weapon", intent: "throw", phase: "pressed" });
  });

  it("offers Source a throw in the void and waits through hostile recovery", () => {
    const source = { ...actor("source", 500, 400, "source"), behaviorMode: "void" };
    const voidObservation = (tick: number, bladeState: string): TearAgentObservation => ({
      state: state(tick, [source], {}, bladeState),
      ui: { screen: "playing" },
      boss: { id: "source", phase: "3" },
    });
    const policy = new TearScriptedPolicy("competent");

    const offered = policy.decide(voidObservation(10, "held"));
    expect(offered.trace.maneuver).toBe("throw");
    expect(offered.actions).toContainEqual({ type: "weapon", intent: "throw", phase: "pressed" });
    for (const bladeState of ["flying", "returning"]) {
      const recovery = policy.decide(voidObservation(11, bladeState));
      expect(recovery.actions.some((action) => action.type === "weapon")).toBe(false);
    }
  });

  it("routes across observed transfer surfaces and avoids active live hazards", () => {
    const movement = new MovementModule();
    const target = actor("upper-target", 600, 580);
    const navigation = {
      surfaces: [
        {
          id: "lower",
          bounds: { minX: 0, maxX: 300, minY: 780, maxY: 800 },
          oneWay: false,
          collidable: true,
          materializationState: "active",
          lane: "lower" as const,
          connectionIds: ["upper"],
        },
        {
          id: "transfer",
          bounds: { minX: 250, maxX: 350, minY: 700, maxY: 720 },
          oneWay: true,
          collidable: true,
          materializationState: "active",
          lane: "lower" as const,
          transferNode: true,
          connectionIds: ["upper"],
        },
        {
          id: "upper",
          bounds: { minX: 500, maxX: 700, minY: 600, maxY: 620 },
          oneWay: true,
          collidable: true,
          materializationState: "active",
          lane: "upper" as const,
          transferNode: true,
          connectionIds: ["lower"],
        },
      ],
      hazards: [],
    };
    const route = movement.decide({
      observation: observation({ ...state(30, [target]), navigation }),
      target,
      profile: "competent",
    });
    expect(route.actions).toContainEqual({ type: "move", x: 1_000, y: 0 });
    expect(route.actions).toContainEqual({ type: "jump", phase: "pressed" });

    const hazard = movement.decide({
      observation: observation({
        ...state(31, [actor("enemy", 500)]),
        navigation: {
          surfaces: navigation.surfaces.slice(0, 1),
          hazards: [
            {
              id: "hazard:fire",
              surfaceId: "lower",
              type: "fire",
              state: "hot",
              active: true,
              bounds: { minX: 140, maxX: 300, minY: 580, maxY: 800 },
            },
          ],
        },
      }),
      target: actor("enemy", 500),
      profile: "competent",
    });
    expect(hazard.actions).toContainEqual({ type: "move", x: -1_000, y: 0 });
    expect(hazard.actions).toContainEqual({ type: "jump", phase: "pressed" });
  });

  it("closes in on a target once its attacks have landed nothing for a while, and backs off again when they do", () => {
    const riftlock = (tick: number, hpRatio: number): TearAgentObservation => {
      const base = state(tick, [{ ...actor("herald", 640, 600, "herald"), hpRatio }]);
      return observation({ ...base, run: { ...base.run, weapon: "riftlock" } });
    };
    const moveX = (movement: MovementModule, current: TearAgentObservation): number | undefined => {
      const target = current.state.entities[0];
      if (target === undefined) throw new Error("the test needs a target");
      const move = movement.decide({ observation: current, target, profile: "competent" }).actions[0];
      return move?.type === "move" ? move.x : undefined;
    };
    const movement = new MovementModule();
    expect(moveX(movement, riftlock(0, 1))).toBe(-1_000);
    expect(moveX(movement, riftlock(PURSUE_AFTER_TICKS - 1, 1))).toBe(-1_000);
    expect(moveX(movement, riftlock(PURSUE_AFTER_TICKS, 1))).toBe(1_000);
    expect(moveX(movement, riftlock(PURSUE_AFTER_TICKS + 1, 0.9))).toBe(-1_000);

    // At low health the player retreats from a target in reach; a target it never hurts would hold it there for good.
    const hurt = (tick: number): TearAgentObservation =>
      observation(state(tick, [actor("herald", 400, 600, "herald")], { hp: 30 }));
    const melee = new MovementModule();
    expect(moveX(melee, hurt(0))).toBe(-1_000);
    expect(moveX(melee, hurt(PURSUE_AFTER_TICKS))).toBe(1_000);
  });
});
