import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..", "..");
const readJson = (relativePath: string): unknown => JSON.parse(readFileSync(resolve(root, relativePath), "utf8"));

describe("C40 Riftlock Loose Cannon evidence registry", () => {
  it("names the narrow non-certifying browser proof", () => {
    const catalog = readJson("src/tearbench/canonical-scenarios.json") as readonly Record<string, unknown>[];
    expect(catalog.find((entry) => entry.id === "riftlock-loose-cannon")).toMatchObject({
      maxTicks: 720,
      testFiles: ["tests/unit/c40-riftlock-evidence-registry.test.ts"],
      evidence: {
        command: "pnpm build:test:standalone && node tests/browser-replay-matches-live.js",
        executionClass: "engineering",
        certification: "non-certifying",
      },
    });
  });
  it("routes only Riftlock transport and replay-matches-live proof", () => {
    const routes = readJson("src/tearbench/evidence-routes.json") as readonly Record<string, unknown>[];
    expect(routes.find((entry) => entry.id === "riftlock-loose-cannon-replay")).toMatchObject({
      scenarios: ["riftlock-loose-cannon"],
      journeyCheckpoint: "riftlock-loose-cannon-engineering-proof",
      baseComparison: "not-run-by-this-scenario",
      interactionMatrices: ["browser"],
    });
  });
  it("does not turn this engineering proof into a generated C40 completion rule", () => {
    const catalog = readJson("docs/tearbench-ghost3-evidence-catalog.json") as {
      rules: readonly Record<string, unknown>[];
    };
    expect(catalog.rules.find((entry) => entry.id === "EVID-C40-RIFTLOCK-LOOSE-CANNON-SEEK")).toBeUndefined();
  });
});
