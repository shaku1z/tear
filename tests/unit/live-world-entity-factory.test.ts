import { describe, expect, it } from "vitest";

import { TEAR_WORLD_ENTITY_FACTORY_IDS } from "../../src/gameplay/runtime/tear-world-entity-construction";
import {
  createLiveWorldEntityFactory,
  type LiveWorldEntityDependencies,
} from "../../src/app/world/world-entity-factory";
import type { GamePlayer, GameRun } from "../../src/gameplay/runtime/game-runtime-state";
import { findVariant } from "../../src/gameplay/variants";

interface ConstructorCall {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly extra: readonly unknown[];
}

const FIRST_TUNING = { name: "first" },
  SECOND_TUNING = { name: "second" };

function fixtureDependencies(calls: ConstructorCall[]): LiveWorldEntityDependencies {
  class FixturePlayer {
    constructor(
      readonly x: number,
      readonly y: number,
      readonly tuning: unknown,
    ) {}
  }
  class FixtureBlade {
    readonly kind = "blade";
    constructor(readonly tuning: unknown) {}
  }
  class FixtureProjectile {
    constructor(
      readonly x: number,
      readonly y: number,
      readonly vx: number,
      readonly vy: number,
    ) {}
  }
  const enemy = (kind: string) =>
    class {
      readonly cfg = {};
      readonly damageTakenMult = 1;
      readonly kind = kind;
      constructor(
        readonly x: number,
        readonly y: number,
        ...extra: unknown[]
      ) {
        calls.push({ kind, x, y, extra });
      }
      hit(): number {
        return 0;
      }
    };
  return {
    CONFIG: { players: [FIRST_TUNING, SECOND_TUNING] },
    Player: FixturePlayer,
    Blade: FixtureBlade,
    Projectile: FixtureProjectile,
    Charger: enemy("charger"),
    Ranged: enemy("ranged"),
    Flyer: enemy("flyer"),
    Bomber: enemy("bomber"),
    Armored: enemy("armored"),
    Wraith: enemy("wraith"),
    Chimera: enemy("chimera"),
    Warden: enemy("warden"),
    Colossus: enemy("colossus"),
    Aldric: enemy("aldric"),
    Rootbound: enemy("rootbound"),
    RootboundRebuild: enemy("rootbound-rebuild"),
    WhiteHart: enemy("white-hart"),
    Rimehound: enemy("rimehound"),
    MirrorHost: enemy("echo"),
    Source: enemy("source"),
    VoidWisp: enemy("void-wisp"),
    ReflectionEnemy: enemy("reflection"),
    Support: enemy("support"),
    Rootbinder: enemy("rootbinder"),
    Boss: enemy("boss"),
  } as unknown as LiveWorldEntityDependencies;
}

describe("live world entity factory", () => {
  it("maps every portable ID to the production constructor family and links the Echo to the copied player's upgrades", () => {
    const calls: ConstructorCall[] = [];
    const livePlayer = { mods: { source: "live" } } as unknown as GamePlayer;
    const restoredPlayer = { mods: { source: "restored" } } as unknown as GamePlayer;
    const factory = createLiveWorldEntityFactory(fixtureDependencies(calls), () => livePlayer);
    const run = {} as GameRun;

    // Each player and blade is built over its own player's tuning.
    expect(factory.createPlayer(1, 2, 0)).toMatchObject({ x: 1, y: 2, tuning: FIRST_TUNING });
    expect(factory.createPlayer(1, 2, 1)).toMatchObject({ tuning: SECOND_TUNING });
    expect(factory.createBlade(0)).toMatchObject({ kind: "blade", tuning: FIRST_TUNING });
    expect(factory.createBlade(1)).toMatchObject({ tuning: SECOND_TUNING });
    expect(() => factory.createPlayer(1, 2, 2)).toThrow(RangeError);
    expect(factory.createProjectile(3, 4, -5, 6)).toMatchObject({ x: 3, y: 4, vx: -5, vy: 6 });
    const actors = TEAR_WORLD_ENTITY_FACTORY_IDS.map((id) => factory.createEnemy(id, 40, 50, run));
    const echo = actors[TEAR_WORLD_ENTITY_FACTORY_IDS.indexOf("echo")];
    if (echo === undefined) throw new Error("fixture did not construct Echo");
    factory.finalizeEnemy?.("echo", echo, run, restoredPlayer);

    expect(calls.map((call) => call.kind)).toEqual([
      "charger",
      "ranged",
      "flyer",
      "bomber",
      "armored",
      "wraith",
      "chimera",
      "warden",
      "colossus",
      "aldric",
      "rootbound",
      "white-hart",
      "echo",
      "source",
      "void-wisp",
      "reflection",
      "support",
      "support",
      "support",
      "support",
      "rootbinder",
      "rimehound",
      "rootbound-rebuild",
    ]);
    expect(calls.every((call) => call.x === 40 && call.y === 50)).toBe(true);
    expect(calls.find((call) => call.kind === "echo")?.extra).toEqual([livePlayer.mods]);
    expect(calls.filter((call) => call.kind === "support").map((call) => call.extra[0])).toEqual([
      "priest",
      "herald",
      "mender",
      "anchor",
    ]);
    expect((echo as { _mods?: unknown })._mods).toBe(restoredPlayer.mods);
  });

  it("rehydrates a matching variant name when serialized behavior is missing", () => {
    const player = { mods: {} } as unknown as GamePlayer;
    const factory = createLiveWorldEntityFactory(fixtureDependencies([]), () => player);
    const run = {} as GameRun;
    const actor = factory.createEnemy("charger", 1, 2, run);
    const variant = findVariant("charger", "briar-stalker");
    if (variant === null) throw new Error("briar-stalker fixture variant is missing");
    actor.variant = variant.id;
    actor.variantName = variant.name;
    (actor as unknown as { behavior?: unknown }).behavior = undefined;
    actor.speedMult = 1;

    factory.finalizeEnemy?.("charger", actor, run, player);

    expect(actor.behavior).toBe("briar-stalker");
    expect(actor.speedMult).toBeCloseTo(1.18);
  });
});
