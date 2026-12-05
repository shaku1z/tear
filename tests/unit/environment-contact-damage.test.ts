/**
 * The one contact damage path: a stage object declares its damage, and the environment runtime applies
 * it once per target while the object is active. No biome feature applies stage-object damage itself.
 */
import { describe, expect, it } from "vitest";

import type { EnvironmentContactTarget } from "../../src/gameplay/environment/environment-contact-damage";
import { createEnvironmentRuntime } from "../../src/gameplay/environment/environment-runtime";
import { bindLiveContactTargets } from "../../src/gameplay/environment/biome-actors/contact-target-actors";

const DT = 1 / 120;

function target(hits: { damage: number; sourceX: number; ownerId: string | null }[], overrides = {}) {
  return {
    id: "player",
    x: 50,
    y: 50,
    hw: 10,
    hh: 20,
    invulnerable: false,
    hazardDamageMultiplier: 0.5,
    takeDamage: (damage: number, sourceX: number, ownerId: string | null) => {
      hits.push({ damage, sourceX, ownerId });
    },
    ...overrides,
  } satisfies EnvironmentContactTarget;
}

function touchField(state: "warning" | "active", extra: Record<string, unknown> = {}) {
  return {
    kind: "bloom-well" as const,
    geometry: { x: 0, y: 40, w: 100, h: 20 },
    state,
    stateTick: 0,
    timer: 0,
    ownerId: "enemy:boss",
    schedule: null,
    eligibility: { player: true, enemies: false, bosses: false },
    force: null,
    cleanupReason: null,
    damage: 20,
    threatening: true,
    hitActorIds: [] as string[],
    ...extra,
  };
}

describe("environment contact damage", () => {
  it("hurts a touching target once while active, scaled only when the object says so", () => {
    const hits: { damage: number; sourceX: number; ownerId: string | null }[] = [];
    const environment = createEnvironmentRuntime({ stageId: "rule-test", worldId: "contact-once" });
    environment.setContactTargets(() => [target(hits)]);
    const scaled = environment.addField(touchField("active", { hazardScaled: true }));
    const plain = environment.addField(touchField("active"));
    for (let tick = 1; tick <= 5; tick += 1) environment.step(tick, DT, () => undefined);
    expect(hits).toEqual([
      { damage: 10, sourceX: 50, ownerId: "enemy:boss" },
      { damage: 20, sourceX: 50, ownerId: "enemy:boss" },
    ]);
    for (const id of [scaled, plain])
      expect(environment.fields().find((field) => field.id === id)).toMatchObject({ hitActorIds: ["player"] });
  });

  it("does not hurt while warning, when harmless, when out of reach or when the target is invulnerable", () => {
    const hits: { damage: number; sourceX: number; ownerId: string | null }[] = [];
    const environment = createEnvironmentRuntime({ stageId: "rule-test", worldId: "contact-none" });
    environment.addField(touchField("warning"));
    environment.addField(touchField("active", { threatening: false }));
    environment.addField(touchField("active", { geometry: { x: 400, y: 40, w: 100, h: 20 } }));
    environment.setContactTargets(() => [target(hits)]);
    environment.step(1, DT, () => undefined);
    environment.setContactTargets(() => [target(hits, { invulnerable: true })]);
    environment.addField(touchField("active"));
    environment.step(2, DT, () => undefined);
    expect(hits).toEqual([]);
  });

  it("measures a route by its path and width, and names the route's first point as the source", () => {
    const hits: { damage: number; sourceX: number; ownerId: string | null }[] = [];
    const environment = createEnvironmentRuntime({ stageId: "rule-test", worldId: "contact-route" });
    environment.setContactTargets(() => [target(hits)]);
    environment.addRoute({
      kind: "ghost-track",
      points: [
        { x: 0, y: 90 },
        { x: 200, y: 90 },
      ],
      width: 24,
      state: "active",
      stateTick: 0,
      ownerId: "enemy:hart",
      cleanupReason: null,
      damage: 16,
      threatening: true,
      hitActorIds: [],
    });
    environment.step(1, DT, () => undefined);
    expect(hits).toEqual([]);
    environment.setContactTargets(() => [target(hits, { y: 62 })]);
    environment.step(2, DT, () => undefined);
    expect(hits).toEqual([{ damage: 16, sourceX: 0, ownerId: "enemy:hart" }]);
  });
});

describe("environment contact damage with two players", () => {
  it("hurts each player it touches once, by their own id, and no one out of reach", () => {
    const hurt: string[] = [];
    const player = (name: string, x: number) => ({
      x,
      y: 50,
      vx: 0,
      vy: 0,
      hw: 10,
      hh: 20,
      hp: 100,
      invulnerable: false,
      hazardDmgMult: 1,
      takeDamage: () => {
        hurt.push(name);
      },
    });
    const players = [player("first", 400), player("second", 50)];
    const boss = { kind: "boss", x: 0, y: 0, vx: 0, vy: 0, weight: 1, dead: false, dying: false };
    const environment = createEnvironmentRuntime({ stageId: "rule-test", worldId: "contact-players" });
    bindLiveContactTargets(
      environment,
      () => players,
      () => [boss],
      () => "enemy:boss",
    );
    const id = environment.addField(touchField("active"));
    environment.step(1, DT, () => undefined);
    const first = players[0];
    if (first !== undefined) first.x = 60;
    for (let tick = 2; tick <= 5; tick += 1) environment.step(tick, DT, () => undefined);
    expect(hurt).toEqual(["second", "first"]);
    expect(environment.fields().find((field) => field.id === id)).toMatchObject({
      hitActorIds: ["player:1", "player"],
    });
  });
});
