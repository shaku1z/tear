// Current boss identities in snapshots, practice selection and Playground.
import { describe, expect, it } from "vitest";
import { BOSS_DEFINITIONS, isBossDefinitionId } from "../../src/gameplay/run/boss-definitions";
import { AUTHORED_BOSS_ROSTER } from "../../src/gameplay/run/content-director";
import { isTearWorldEntityFactoryId } from "../../src/gameplay/runtime/tear-world-entity-construction";
import { isPracticeBossId } from "../../src/gameplay/training/boss-phase-practice-runtime";
import { practiceBossCatalog } from "../../src/gameplay/training/practice-boss-catalog";
import { validateLiveCodecPayload } from "../../src/gameplay/snapshot/validation";

describe("boss identities", () => {
  it("accepts a known boss and refuses undefined boss IDs in a run snapshot", () => {
    const run = { mode: "campaign", difficulty: "normal", wave: 1, tick: 0, curBoss: "warden" };
    expect(validateLiveCodecPayload("tear.run.v1", run)).toEqual([]);
    for (const [fields, path] of [
      [{ curBoss: "boss" }, "$.curBoss"],
      [{ bossOrder: ["warden", "boss"] }, "$.bossOrder"],
      [{ miniBoss: "mirror" }, "$.miniBoss"],
      [{ spawnQueue: [{ type: "miniboss", bossId: "boss" }] }, "$.spawnQueue[0].bossId"],
    ] as const)
      expect(validateLiveCodecPayload("tear.run.v1", { ...run, ...fields })).toEqual([
        expect.objectContaining({ path }),
      ]);
  });

  it("refuses an enemy built by the removed generic Boss factory", () => {
    expect(isTearWorldEntityFactoryId("boss")).toBe(false);
  });

  it("offers practice only for boss definitions, whatever a saved profile counts", () => {
    // A profile that counts every encounter, including ones for ids that are not bosses.
    const entries = practiceBossCatalog(() => 1);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.filter((entry) => !isBossDefinitionId(entry.bossId))).toEqual([]);
    expect(isPracticeBossId("boss")).toBe(false);
  });

  it("lets the Playground summon only boss definitions", () => {
    // The Playground's SUMMON A BOSS choices are this roster (training-host-runtime.ts).
    expect(AUTHORED_BOSS_ROSTER.map((boss) => boss.id)).toEqual(BOSS_DEFINITIONS.map((boss) => boss.id));
  });
});
