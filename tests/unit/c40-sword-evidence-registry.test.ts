import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..", "..");
const readJson = (relativePath: string): unknown => JSON.parse(readFileSync(resolve(root, relativePath), "utf8"));

describe("C40 Sword Reversal/Threadcut evidence registry", () => {
  it("names the narrow non-certifying browser proof", () => {
    const catalog = readJson("src/tearbench/canonical-scenarios.json") as readonly Record<string, unknown>[];
    expect(catalog.find((entry) => entry.id === "sword-reversal-threadcut")).toMatchObject({
      maxTicks: 720,
      testFiles: ["tests/unit/c40-sword-evidence-registry.test.ts"],
      evidence: {
        command: "pnpm build:test:standalone && node tests/browser-replay-matches-live.js",
        executionClass: "engineering",
        certification: "non-certifying",
      },
    });
  });
  it("routes only Sword transport and replay-matches-live proof", () => {
    const routes = readJson("src/tearbench/evidence-routes.json") as readonly Record<string, unknown>[];
    expect(routes.find((entry) => entry.id === "sword-reversal-threadcut-replay")).toMatchObject({
      scenarios: ["sword-reversal-threadcut"],
      journeyCheckpoint: "sword-reversal-threadcut-engineering-proof",
      baseComparison: "not-run-by-this-scenario",
      interactionMatrices: ["browser"],
    });
  });
  it("does not turn this engineering proof into a generated C40 completion rule", () => {
    const catalog = readJson("docs/tearbench-ghost3-evidence-catalog.json") as {
      rules: readonly Record<string, unknown>[];
    };
    expect(catalog.rules.find((entry) => entry.id === "EVID-C40-SWORD-SEAM-CROSSCUT-SEEK")).toBeUndefined();
  });
});
