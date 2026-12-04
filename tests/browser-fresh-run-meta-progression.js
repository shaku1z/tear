const assert = require("node:assert/strict");
const { withJourney } = require("./browser-journey-harness");
const { STATE_WAIT_MS } = require("./browser-waits");

withJourney({ name: "fresh-run meta progression", deferBoot: true }, async ({ page, boot }) => {
  await page.addInitScript(() => {
    window.__TEAR_TEST_STORAGE__ = {
      tear_meta: JSON.stringify({
        lifetimeEarned: 10_000,
        lifetimeSpent: 0,
        buy: { headstart: 1 },
      }),
    };
  });
  await boot();
  await page.waitForFunction(() => window.__TEAR_RUNTIME_ENVIRONMENT__, undefined, { timeout: STATE_WAIT_MS });

  const result = await page.evaluate(() => {
    const environment = window.__TEAR_RUNTIME_ENVIRONMENT__.create("A");
    environment.reset({
      format: "tear-contract",
      kind: "scenario",
      schemaVersion: 1,
      id: "fresh-run-head-start",
      version: 1,
      description: "Fresh persisted Head Start applies a config-dependent upgrade",
      stateClass: "recorded-canonical",
      executionClass: "engineering",
      seed: "headstart-44",
      start: { mode: "endless", difficulty: "normal", weapon: "sword" },
      maxTicks: 2,
      assertions: ["runtime.finite-state"],
      tags: ["progression", "startup", "headstart"],
    });
    const current = environment.observe();
    const snapshot = environment.captureSnapshot("fresh-run-head-start-result");
    const player = snapshot.state["tear.player.v1"];
    const configuration = snapshot.state["tear.configuration.v1"];
    environment.terminate();
    return {
      mode: current.run.mode,
      bladeState: current.blade.state,
      keenEdgeStacks: player.mods.owned.keen_edge ?? 0,
      bladeDamageScale: configuration.values.players[0].blade.damageScale,
    };
  });

  assert.equal(result.mode, "endless");
  assert.equal(result.bladeState, "held");
  assert.equal(result.keenEdgeStacks, 1, "the fixed seed must exercise the config-dependent Keen Edge upgrade");
  assert.equal(result.bladeDamageScale, 0.0092 * 1.12, "Head Start must apply Keen Edge to the player's own tuning");
})
  .then(() => console.log("fresh-run persisted Head Start passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
