import { describe, expect, expectTypeOf, it } from "vitest";
import { lazyModuleReady, lazySlot } from "../../src/domain/lazy-module";
import type { ReplayEngine } from "../../src/replay/replay-engine";
import type * as ProductionReplayComposition from "../../src/app/world/detached/replay-composition";

describe("replay engine gate", () => {
  it("shows a wait line, runs when ready, and shows one retryable message on failure", async () => {
    const slot = lazySlot<object>("Check the connection and try again.");
    const said: string[] = [];
    slot.install(() => Promise.reject(new TypeError("offline")));
    expect(await lazyModuleReady(slot, (m) => said.push(m), "Loading…")).toBe(false);
    expect(said).toEqual(["Loading…", "Check the connection and try again."]);
    slot.install(() => Promise.resolve({}));
    said.length = 0;
    expect(await lazyModuleReady(slot, (m) => said.push(m), "Loading…")).toBe(true);
    expect(said).toEqual(["Loading…"]);
    expect(await lazyModuleReady(slot, (m) => said.push(m), "Loading…")).toBe(true);
    expect(said).toEqual(["Loading…"]);
  });

  // Synchronous engine use stays inside the modules that load it first: the lint rule
  // tear/replay-engine-loaded (scripts/eslint-rules/replay-engine-loaded.mjs) checks every source file.

  it("gives ReplayEngine the members the engine module really has (the app layer declares them)", () => {
    expectTypeOf<ReplayEngine["createProductionGhostReplayComposition"]>().toEqualTypeOf<
      typeof ProductionReplayComposition.createProductionGhostReplayComposition
    >();
    expectTypeOf<ReplayEngine["captureProductionReplayCheckpoint"]>().toEqualTypeOf<
      typeof ProductionReplayComposition.captureProductionReplayCheckpoint
    >();
    expectTypeOf<ReplayEngine["projectProductionReplayCanonicalState"]>().toEqualTypeOf<
      typeof ProductionReplayComposition.projectProductionReplayCanonicalState
    >();
  });
});
