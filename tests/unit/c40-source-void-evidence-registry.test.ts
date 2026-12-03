import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..", "..");
const readJson = (relativePath: string): unknown => JSON.parse(readFileSync(resolve(root, relativePath), "utf8"));

describe("C40 Source one-HP void rescue evidence registry", () => {
  it("names the narrow browser proof and its non-retained engineering artifact", () => {
    const catalog = readJson("src/tearbench/canonical-scenarios.json") as readonly Record<string, unknown>[];
    const scenario = catalog.find((entry) => entry.id === "source-void-low-hp-rescue");
    expect(scenario).toMatchObject({
      id: "source-void-low-hp-rescue",
      maxTicks: 1200,
      testFiles: ["tests/unit/c40-source-void-evidence-registry.test.ts"],
      evidence: {
        command: "pnpm build:test:standalone && node tests/browser-state-setup-source-void.js",
        executionClass: "engineering",
        certification: "non-certifying",
      },
    });
    expect(String((scenario?.evidence as Record<string, unknown>).artifact)).toMatch(
      /world\.void-rescue.*one-HP clamp.*transfer grace.*rescue lane/iu,
    );
    // The browser check asserts what the artifact names.
    const check = readFileSync(resolve(root, "tests/browser-state-setup-source-void.js"), "utf8");
    for (const needle of [
      "playerHp: 1",
      '"world.void-rescue"',
      "voidTransferT > 0",
      "platform.voidLane === rescue.payload.lane",
    ])
      expect(check).toContain(needle);
    expect(String((scenario?.evidence as Record<string, unknown>).artifactRetention)).toMatch(
      /does not retain a checked-in release artifact/iu,
    );
  });

  it("routes Source handoff changes to the evidence without broad matrices", () => {
    const routes = readJson("src/tearbench/evidence-routes.json") as readonly Record<string, unknown>[];
    const route = routes.find((entry) => entry.id === "source-void-rescue");
    expect(route).toEqual({
      id: "source-void-rescue",
      specialized: true,
      owner: "source-void",
      requiredScenarios: ["source-void-low-hp-rescue"],
      reducedDisposition: "detached-source-void-unsupported",
      prefixes: [
        "src/gameplay/campaign/source-void-",
        "src/gameplay/runtime/gameplay-events.ts",
        "src/app/run/source-void-",
        "src/tearbench/gameplay-causal-events.ts",
        "src/gameplay/snapshot/state-codec.ts",
        "src/tearbench/canonical-scenarios.json",
        "src/tearbench/evidence-routes.json",
        "tests/browser-state-setup-source-void.js",
        "tests/unit/c40-source-void-evidence-registry.test.ts",
      ],
      scenarios: ["source-void-low-hp-rescue"],
      journeyCheckpoint: "source-void-low-hp-rescue-engineering-proof",
      baseComparison: "not-run-by-this-scenario",
      interactionMatrices: ["browser"],
    });
  });

  it("does not create an ungenerated C40 completion mapping", () => {
    const catalog = readJson("docs/tearbench-ghost3-evidence-catalog.json") as {
      rules: readonly Record<string, unknown>[];
    };
    const rule = catalog.rules.find((entry) => entry.id === "EVID-C40-SOURCE-VOID-HAZARD-SEEK");
    expect(rule).toBeUndefined();
  });
});
