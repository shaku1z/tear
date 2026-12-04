import { describe, expect, it } from "vitest";

import { TEAR_WORLD_ENTITY_FACTORY_IDS } from "../../src/gameplay/runtime/tear-world-entity-construction";
import { createTearWorldLegacyEntityConstruction } from "../../src/gameplay/runtime/tear-world-legacy-entity-construction";

type Run = Readonly<{ id: string }>;
type Mods = Readonly<{ id: string }>;
interface Actor {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  mods?: Mods | undefined;
}

describe("Tear world legacy entity construction", () => {
  it("owns the complete stable factory-ID mapping and links the Echo to the copied player's upgrades", () => {
    const calls: string[] = [];
    const actor = (kind: string, x: number, y: number): Actor => {
      calls.push(kind);
      return { kind, x, y };
    };
    const livePlayer: Actor = { kind: "player", x: 0, y: 0, mods: { id: "live" } },
      restoredPlayer: Actor = { kind: "player", x: 0, y: 0, mods: { id: "restored" } };
    const factory = createTearWorldLegacyEntityConstruction<Run, Actor, Actor, Actor, Actor, Mods | undefined>({
      createPlayer: (x, y) => actor("player", x, y),
      createBlade: () => actor("blade", 0, 0),
      createProjectile: (x, y) => actor("projectile", x, y),
      copiedPlayer: () => livePlayer,
      echoMods: (player) => player.mods,
      enemy: {
        charger: (x, y) => actor("charger", x, y),
        ranged: (x, y) => actor("ranged", x, y),
        flyer: (x, y) => actor("flyer", x, y),
        bomber: (x, y) => actor("bomber", x, y),
        armored: (x, y) => actor("armored", x, y),
        wraith: (x, y) => actor("wraith", x, y),
        chimera: (x, y) => actor("chimera", x, y),
        warden: (x, y) => actor("warden", x, y),
        colossus: (x, y) => actor("colossus", x, y),
        aldric: (x, y) => actor("aldric", x, y),
        rootbound: (x, y) => actor("rootbound", x, y),
        rootboundRebuild: (x, y) => actor("rootbound-rebuild", x, y),
        whiteHart: (x, y) => actor("white-hart", x, y),
        rimehound: (x, y) => actor("rimehound", x, y),
        echo: (x, y, mods) => ({ ...actor("echo", x, y), mods }),
        source: (x, y) => actor("source", x, y),
        voidWisp: (x, y) => actor("void-wisp", x, y),
        reflection: (x, y) => actor("reflection", x, y),
        support: (x, y, kind) => actor(kind, x, y),
      },
      rebindEchoMods: (enemy, mods) => {
        enemy.mods = mods;
      },
    });
    const run: Run = { id: "run" };
    const actors = TEAR_WORLD_ENTITY_FACTORY_IDS.map((id) => factory.createEnemy(id, 4, 5, run));
    const echo = actors[TEAR_WORLD_ENTITY_FACTORY_IDS.indexOf("echo")];
    if (echo === undefined) throw new Error("fixture did not create Echo");
    factory.finalizeEnemy?.("echo", echo, run, restoredPlayer);

    expect(calls).toEqual([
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
      "priest",
      "herald",
      "mender",
      "anchor",
      "rootbinder",
      "rimehound",
      "rootbound-rebuild",
    ]);
    expect(echo.mods).toBe(restoredPlayer.mods);
    expect(factory.createEnemy("charger", 9, 10, run)).toMatchObject({ x: 9, y: 10 });
  });
});
