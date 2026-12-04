import { describe, expect, it } from "vitest";

import { CONFIG } from "../../src/config/game-config";
import { clamp, len, lerp, lerpAngle } from "../../src/domain/geometry";
import {
  resolveEnvironmentWeaponProjectileContacts,
  resolveHeldEnvironmentWeaponContacts,
  resolveThrownEnvironmentWeaponContacts,
} from "../../src/gameplay/combat/environment-weapon-contact-runtime";
import { createBlade } from "../../src/gameplay/entities/blade";
import { EnvironmentRuntime } from "../../src/gameplay/environment/environment-runtime";
import type { EnvironmentCombatObjectState } from "../../src/gameplay/environment/environment-contracts";
import { getWeapon } from "../../src/gameplay/weapons";

function makeBlade(weaponId: "sword" | "hammer" | "greatsword" | "chainblade" | "riftlock") {
  const config = structuredClone(CONFIG);
  const input = {
    touchAim: false,
    stickAim: null,
    locked: false,
    mouseX: 0,
    mouseY: 0,
    tetherHeld: false,
    consumeDelta: () => ({ x: 0, y: 0 }),
  };
  const Blade = createBlade({
    CLOCK: { sim: 0 },
    CONFIG: config,
    Input: input,
    presentation: { draw: () => undefined },
    clamp,
    len,
    lerp,
    lerpAngle,
  });
  const blade = new Blade(config.players[0]),
    weapon = getWeapon(weaponId);
  blade.weapon = weapon;
  blade.model = weapon.model;
  weapon.onReset?.({ blade });
  return { blade, config, input };
}

function object(
  id: string,
  kind: "root-link" | "graft-anchor",
  geometry: EnvironmentCombatObjectState["geometry"],
  integrity = 1,
): EnvironmentCombatObjectState {
  return Object.freeze({
    id,
    factoryId: kind,
    kind,
    ownerId: "rootbound",
    targetId: null,
    geometry,
    integrity,
    maxIntegrity: integrity,
    counterplayTags: Object.freeze(["cut", "break", "projectile-cut"]),
    procEligible: false,
    damageDedupeId: `${id}:damage`,
    state: "active",
    stateTick: 1,
    cleanupReason: null,
  });
}

describe("environment weapon contact runtime", () => {
  it("routes Sword cuts through object capabilities without creating Reversal or Threadcut targets", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "sword-contact");
    environment.addCombatObject(
      object("network-link", "root-link", {
        x: 20,
        y: 0,
        points: Object.freeze([
          { x: 20, y: -20 },
          { x: 20, y: 20 },
        ]),
      }),
    );
    environment.addCombatObject(object("graft", "graft-anchor", { x: 35, y: -8, w: 16, h: 16 }, 40));
    environment.addCombatObject(
      object("regrowth-link", "root-link", {
        x: 60,
        y: 0,
        points: Object.freeze([
          { x: 60, y: -20 },
          { x: 60, y: 20 },
        ]),
      }),
    );
    const reversals: object[] = [];
    const threadcutRoute: object[] = [];
    const blade = {
      state: "held",
      weapon: getWeapon("sword"),
      swingId: 7,
      damageAt: () => 20,
      reversals,
      threadcutRoute,
    };

    const result = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: { x1: 0, y1: 0, x2: 80, y2: 0, pad: 4 },
      tick: 12,
    });

    expect(result).toMatchObject({ considered: 3, accepted: 3, damaged: 3, destroyed: 2 });
    expect(environment.combatObjects().map(({ id, integrity, state }) => ({ id, integrity, state }))).toEqual([
      { id: "network-link", integrity: 0, state: "destroyed" },
      { id: "graft", integrity: 20, state: "active" },
      { id: "regrowth-link", integrity: 0, state: "destroyed" },
    ]);
    expect(reversals).toEqual([]);
    expect(threadcutRoute).toEqual([]);
  });

  it("uses Hammer Break pressure without changing its Meteor flight and catch route", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "hammer-contact");
    environment.addCombatObject(
      object("network-link", "root-link", {
        x: 20,
        y: 0,
        points: Object.freeze([
          { x: 20, y: -20 },
          { x: 20, y: 20 },
        ]),
      }),
    );
    environment.addCombatObject(object("graft", "graft-anchor", { x: 35, y: -8, w: 16, h: 16 }, 60));
    environment.addCombatObject(
      object("regrowth-link", "root-link", {
        x: 60,
        y: 0,
        points: Object.freeze([
          { x: 60, y: -20 },
          { x: 60, y: 20 },
        ]),
      }),
    );
    const { blade, config } = makeBlade("hammer");
    blade.state = "held";
    blade.x = 0;
    blade.y = 0;
    blade.tipX = 80;
    blade.tipY = 0;
    blade.angle = 0;
    blade.vx = 900;
    blade.vy = 0;
    blade.tipVX = 0;
    blade.tipVY = 1800;
    blade.tipSpeed = 1800;
    blade.swingId = 4;
    blade.aimX = 300;
    blade.aimY = -120;

    const contact = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: blade.heldCollisionSegment({} as never),
      tick: 20,
    });
    expect(contact).toMatchObject({ accepted: 3, damaged: 3, destroyed: 2 });
    expect(environment.combatObjects().find(({ id }) => id === "graft")?.integrity).toBeLessThan(60);
    expect(blade.state).toBe("held");

    const player = { x: 0, y: 0, vx: 0, vy: 0, facing: 1 };
    expect(blade.throwBlade()).toBe(true);
    expect(blade.state).toBe("flying");
    expect(blade.throwGravity).toBe(config.players[0].weapons.hammer.meteorGravity);
    const vy = blade.vy;
    blade._updateBallisticThrown(1 / 120, player, []);
    expect(blade.vy).toBeGreaterThan(vy);
    blade.state = "embedded";
    blade.x = 10;
    blade.y = 0;
    expect(blade.tryRecall(player)).toBe("recalled");
    expect(blade.state).toBe("returning");
    blade.x = 0;
    blade.y = 0;
    blade._updateBallisticThrown(1 / 120, player, []);
    expect(blade.state).toBe("held");
  });

  it("lets one Greatsword swing sever distinct segments once without corrupting Wheel Cut recovery", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "greatsword-contact");
    for (const [index, x] of [20, 40, 60].entries())
      environment.addCombatObject(
        object(`segment-${String(index + 1)}`, "root-link", {
          x,
          y: 0,
          points: Object.freeze([
            { x, y: -20 },
            { x, y: 20 },
          ]),
        }),
      );
    const { blade } = makeBlade("greatsword");
    blade.state = "held";
    blade.x = 0;
    blade.y = 0;
    blade.tipX = 80;
    blade.tipY = 0;
    blade.angle = 0;
    blade.vx = 900;
    blade.vy = 0;
    blade.tipVX = 0;
    blade.tipVY = 1800;
    blade.tipSpeed = 1800;
    blade.swingId = 9;
    blade.aimX = 300;
    blade.aimY = 0;
    const momentumBefore = blade.vx;

    const first = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: blade.heldCollisionSegment({} as never),
      tick: 30,
    });
    const repeated = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: blade.heldCollisionSegment({} as never),
      tick: 31,
    });
    expect(first).toMatchObject({ accepted: 3, damaged: 3, destroyed: 3 });
    expect(repeated).toMatchObject({ damaged: 0, destroyed: 0 });
    expect(blade._repeatHits.size).toBe(0);
    expect(blade.vx).toBe(momentumBefore);

    const player = { x: 0, y: 0, vx: 0, vy: 0, facing: 1 };
    blade.x = 120;
    blade.y = 180;
    blade.angle = Math.PI / 2;
    blade.tipX = blade.x + Math.cos(blade.angle) * blade.curLength;
    blade.tipY = blade.y + Math.sin(blade.angle) * blade.curLength;
    blade.aimX = 300;
    blade.aimY = 0;
    expect(blade.throwBlade()).toBe(true);
    expect(blade.state).toBe("flying");
    const angle = blade.angle;
    blade._updateWheelCut(1 / 120, player, []);
    expect(blade.angle).not.toBe(angle);
    blade.state = "embedded";
    blade.x = 10;
    blade.y = 0;
    expect(blade.tryRecall(player)).toBe("recalled");
    blade.x = 0;
    blade.y = 0;
    blade._updateWheelCut(1 / 120, player, []);
    expect(blade.state).toBe("held");
  });

  it("limits Chainblade object damage to the head and preserves Hook & Sling release/catch", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "chainblade-contact");
    environment.addCombatObject(
      object("chain-only", "root-link", {
        x: 20,
        y: 0,
        points: Object.freeze([
          { x: 20, y: -20 },
          { x: 20, y: 20 },
        ]),
      }),
    );
    environment.addCombatObject(
      object("head-contact", "root-link", {
        x: 68,
        y: 0,
        points: Object.freeze([
          { x: 68, y: -20 },
          { x: 68, y: 20 },
        ]),
      }),
    );
    const { blade, config, input } = makeBlade("chainblade");
    blade.state = "held";
    blade.x = 0;
    blade.y = 0;
    blade.tipX = 80;
    blade.tipY = 0;
    blade.angle = 0;
    blade.vx = 900;
    blade.vy = 0;
    blade.tipVX = 0;
    blade.tipVY = 1800;
    blade.tipSpeed = 1800;
    blade.swingId = 11;

    const contact = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: blade.heldCollisionSegment({} as never),
      tick: 40,
    });
    expect(contact).toMatchObject({ considered: 1, accepted: 1, damaged: 1, destroyed: 1 });
    expect(environment.combatObjects().find(({ id }) => id === "chain-only")?.state).toBe("active");
    expect(environment.combatObjects().find(({ id }) => id === "head-contact")?.state).toBe("destroyed");

    const player = { x: 0, y: 0, vx: 0, vy: 0, facing: 1 };
    const target = {
      x: 150,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 16,
      weight: 1,
      stun: 0,
      dead: false,
      dying: false,
      isBoss: false,
      hp: 100,
      hit: () => undefined,
    };
    blade.state = "hooked";
    blade.hookTarget = target;
    blade.linkT = 2;
    blade.aimX = 0;
    blade.aimY = config.players[0].weapons.chainblade.maxRadius;
    input.tetherHeld = true;
    blade._updateHookThrown(0.1, player, []);
    expect(blade.slingRadius).toBeGreaterThanOrEqual(config.players[0].weapons.chainblade.minRadius);
    expect(blade._releaseHook(player)).toBe("recalled");
    expect(blade.hookTarget).toBeNull();
    blade.x = 0;
    blade.y = 0;
    blade._updateHookThrown(1 / 120, player, []);
    expect(blade.state).toBe("held");
  });

  it("routes Riftlock bayonet and Razor Round cuts without Capture or Backblast corruption", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "riftlock-contact");
    environment.addCombatObject(
      object("bayonet-link", "root-link", {
        x: 68,
        y: 0,
        points: Object.freeze([
          { x: 68, y: -20 },
          { x: 68, y: 20 },
        ]),
      }),
    );
    environment.addCombatObject(
      object("razor-link", "root-link", {
        x: 120,
        y: 0,
        points: Object.freeze([
          { x: 120, y: -20 },
          { x: 120, y: 20 },
        ]),
      }),
    );
    environment.addCombatObject(
      object("backblast-link", "root-link", {
        x: 140,
        y: 0,
        points: Object.freeze([
          { x: 140, y: -20 },
          { x: 140, y: 20 },
        ]),
      }),
    );
    const { blade } = makeBlade("riftlock");
    blade.state = "held";
    blade.x = 0;
    blade.y = 0;
    blade.tipX = 80;
    blade.tipY = 0;
    blade.angle = 0;
    blade.vx = 900;
    blade.vy = 0;
    blade.tipVX = 0;
    blade.tipVY = 1800;
    blade.tipSpeed = 1800;
    blade.swingId = 13;
    const bayonet = resolveHeldEnvironmentWeaponContacts({
      environment,
      blade,
      segment: blade.heldCollisionSegment({} as never),
      tick: 50,
    });
    expect(bayonet).toMatchObject({ accepted: 1, damaged: 1, destroyed: 1 });

    const razor = {
      x: 120,
      y: 0,
      r: 6,
      dead: false,
      dmg: 42,
      family: "weaponProjectile",
      playerOwned: true,
      weaponId: "riftlock",
      attackId: 71,
      secondary: false,
    };
    const backblast = {
      x: 140,
      y: 0,
      r: 6,
      dead: false,
      dmg: 42,
      family: "weaponProjectile",
      playerOwned: true,
      weaponId: "riftlock",
      attackId: 72,
      secondary: true,
    };
    const projectiles = resolveEnvironmentWeaponProjectileContacts({
      environment,
      weapon: getWeapon("riftlock"),
      projectiles: [razor, backblast],
      tick: 51,
    });
    expect(projectiles).toMatchObject({ considered: 1, accepted: 1, damaged: 1, destroyed: 1 });
    expect(razor.dead).toBe(true);
    expect(backblast.dead).toBe(false);
    expect(environment.combatObjects().find(({ id }) => id === "backblast-link")?.state).toBe("active");
    expect(blade.hookTarget).toBeNull();
    expect(blade.state).toBe("held");

    const player = { x: 0, y: 0, vx: 0, vy: 0, facing: 1 };
    blade.riftChambers = 0;
    blade.state = "embedded";
    blade.x = 10;
    blade.y = 0;
    expect(blade._beginBackblast(player)).toBe("recalled");
    expect(blade.backblastActive).toBe(true);
    expect(blade.riftChambers).toBe(0);
    expect(blade.drainWeaponEvents()).toEqual([expect.objectContaining({ type: "backblastRound", secondary: true })]);
    blade.x = 0;
    blade.y = 0;
    blade._updateLooseCannon(1 / 120, player, []);
    expect(blade.state).toBe("held");
  });

  it("lets a thrown blade cut what the held blade cuts, once on the way out and once on the way back", () => {
    const environment = new EnvironmentRuntime("verdant-sanctum", "thrown-contact");
    environment.addCombatObject(object("graft", "graft-anchor", { x: 180, y: -45, w: 54, h: 90 }, 100));
    const sword = getWeapon("sword");
    const thrown = (state: string, x1: number, throwDmg = 30) =>
      resolveThrownEnvironmentWeaponContacts({
        environment,
        blade: { thrown: state !== "held", state, throwId: 7, throwDmg, weapon: sword },
        segment: { x1, y1: 0, x2: x1 + 30, y2: 0 },
        pad: 4,
        tick: 12,
      });
    const integrity = () => environment.combatObjects()[0]?.integrity;
    // Short of the Graft, held in hand, or with no throw damage: nothing.
    expect(thrown("flying", 20)).toMatchObject({ considered: 0, damaged: 0 });
    expect(thrown("held", 170)).toMatchObject({ considered: 0, damaged: 0 });
    expect(thrown("flying", 170, 0)).toMatchObject({ considered: 0, damaged: 0 });
    expect(integrity()).toBe(100);
    // Passing through it: one cut per pass, however many ticks the blade overlaps it.
    expect(thrown("flying", 170)).toMatchObject({ considered: 1, accepted: 1, damaged: 1, destroyed: 0 });
    expect(thrown("flying", 190)).toMatchObject({ considered: 1, damaged: 0 });
    expect(integrity()).toBe(70);
    expect(thrown("returning", 190)).toMatchObject({ damaged: 1 });
    expect(integrity()).toBe(40);
    // A weapon whose held blade cannot cut the object cannot cut it thrown either.
    const blunt = { id: "blunt", environmentCounterplay: {} };
    expect(
      resolveThrownEnvironmentWeaponContacts({
        environment,
        blade: { thrown: true, state: "flying", throwId: 8, throwDmg: 30, weapon: blunt },
        segment: { x1: 170, y1: 0, x2: 200, y2: 0 },
        pad: 4,
      }),
    ).toMatchObject({ considered: 0, damaged: 0 });
  });

  it("a throw overlapping an object hits it once per pass across a snapshot restore and a state change", () => {
    const sword = getWeapon("sword");
    const run = (between: (environment: EnvironmentRuntime) => void): readonly (number | undefined)[] => {
      const environment = new EnvironmentRuntime("verdant-sanctum", "thrown-restore");
      environment.addCombatObject(object("graft", "graft-anchor", { x: 180, y: -45, w: 54, h: 90 }, 100));
      const integrity: (number | undefined)[] = [];
      for (let tick = 1; tick <= 4; tick += 1) {
        resolveThrownEnvironmentWeaponContacts({
          environment,
          blade: { thrown: true, state: "flying", throwId: 7, throwDmg: 30, weapon: sword },
          segment: { x1: 170 + tick, y1: 0, x2: 200 + tick, y2: 0 },
          pad: 4,
          tick,
        });
        integrity.push(environment.combatObjects()[0]?.integrity);
        if (tick === 2) between(environment);
      }
      return integrity;
    };
    const continuous = run(() => undefined);
    expect(continuous).toEqual([70, 70, 70, 70]);
    // Restored from a snapshot in the middle of the overlap.
    expect(
      run((environment) => {
        environment.replace(structuredClone(environment.snapshot()));
      }),
    ).toEqual(continuous);
    // The object changes state in the middle of the overlap, as a Graft does when it finishes growing in.
    expect(
      run((environment) => {
        const [graft] = environment.combatObjects();
        if (graft !== undefined) environment.updateCombatObject(graft.id, { ...graft, state: "warning", stateTick: 2 });
      }),
    ).toEqual(continuous);
  });
});
