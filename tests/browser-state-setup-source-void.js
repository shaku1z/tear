const assert = require("node:assert/strict");
const { withJourney } = require("./browser-journey-harness");
const { STATE_WAIT_MS } = require("./browser-waits");

const resolved = Object.freeze({
  document: Object.freeze({
    format: "tearsdl",
    schemaVersion: 1,
    id: "c40.source-phase-two-void",
    stateClass: "reconstructed-reachable",
    seed: "c40-source-void",
    start: Object.freeze({ mode: "bossonly", difficulty: "normal", weapon: "sword", boss: "source" }),
    // One HP proves the void-fall bite stays nonfatal at the lethal boundary. The fall is caused only by a
    // movement command after the real Unmake-to-void handoff.
    state: Object.freeze({ playerHp: 1, boss: Object.freeze({ hp: 4100 }) }),
    constraints: Object.freeze({ legalProgression: true }),
    tags: Object.freeze(["c40", "state-forge", "source", "void"]),
    maxTicks: 720,
  }),
  scenario: Object.freeze({
    format: "tear-contract",
    kind: "scenario",
    schemaVersion: 1,
    id: "c40.source-phase-two-void",
    version: 1,
    description: "Source phase-two State Setup Unmake handoff and one-HP void rescue",
    stateClass: "reconstructed-reachable",
    executionClass: "engineering",
    seed: "c40-source-void",
    start: Object.freeze({ mode: "bossonly", difficulty: "normal", weapon: "sword", wave: 1, boss: "source" }),
    maxTicks: 720,
    assertions: Object.freeze(["runtime.finite-state", "boss.valid-phase"]),
    tags: Object.freeze(["c40", "state-forge", "source", "void"]),
  }),
  structural: Object.freeze({ valid: true, issues: Object.freeze([]) }),
  reachability: Object.freeze({ reachable: true, reasons: Object.freeze([]) }),
  plausibility: Object.freeze({ plausible: true, provisional: false, reasons: Object.freeze([]) }),
  resolvedHash: "c40-source-phase-two-void",
});

withJourney({ name: "State Setup Source void" }, async ({ page }) => {
  await page.waitForFunction(() => window.__TEAR_RUNTIME_ENVIRONMENT__, undefined, { timeout: STATE_WAIT_MS });
  const result = await page.evaluate((scenario) => {
    const environment = window.__TEAR_RUNTIME_ENVIRONMENT__.create("A");
    const launched = environment.buildResolvedScenario(scenario);
    if (!launched.ok) return { launched };
    let collapseFrame;
    for (let index = 0; index < 120; index += 1) {
      collapseFrame = environment.advanceApplicationFrame(1 / 60);
      const boss = environment
        .captureSnapshot(`c40-source-intro-${String(index)}`)
        .state["tear.boss.v1"].find((entry) => entry.factoryId === "source");
      if (boss?.mode === "collapse") break;
    }
    const collapse = environment.captureSnapshot("c40-source-collapse");
    // The Unmake is a move in the fight (1.6 s): no cinematic beat is left to advance, so frames carry it.
    const beat = environment.advanceStateSetupCinematicBeat();
    for (let index = 0; index < 150; index += 1) environment.advanceApplicationFrame(1 / 60);
    const voidSnapshot = environment.captureSnapshot("c40-source-void");
    let rescueSnapshot = null;
    for (let index = 0; index < 510; index += 1) {
      if (index === 20) {
        const tick = environment.captureSnapshot("c40-source-action-origin").tick + 1;
        environment.step([{ kind: "command", tick, id: 1, command: { type: "move", x: 1000, y: 0 } }]);
      } else environment.advanceApplicationFrame(1 / 60);
      if (environment.engineEventProjection().some((event) => event.type === "world.void-rescue")) {
        rescueSnapshot = environment.captureSnapshot("c40-source-void-rescue");
        break;
      }
    }
    for (let index = 0; index < 120; index += 1) environment.advanceApplicationFrame(1 / 60);
    const afterRescue = environment.captureSnapshot("c40-source-post-rescue");
    const events = environment.engineEventProjection();
    const metrics = environment.metrics();
    environment.terminate();
    return { launched, collapseFrame, beat, collapse, voidSnapshot, rescueSnapshot, afterRescue, events, metrics };
  }, resolved);

  assert.equal(result.launched.ok, true, JSON.stringify(result.launched));
  const collapseBoss = result.collapse.state["tear.boss.v1"].find((entry) => entry.factoryId === "source");
  assert.equal(collapseBoss.mode, "collapse", "State Setup phase-two launch must enter the Source's Unmake");
  assert.equal(result.beat.advanced, false, "the Unmake plays in the fight, with no cinematic beat to advance");
  const voidBoss = result.voidSnapshot.state["tear.boss.v1"].find((entry) => entry.factoryId === "source");
  const voidPlatforms = result.voidSnapshot.state["tear.platform.v1"].filter((entry) => entry.void === true);
  assert.equal(voidBoss.mode, "void", "the Unmake must hand the Source into production void combat");
  assert.ok(voidPlatforms.length > 0, "void handoff must produce authoritative hazard/navigation platforms");
  assert.ok(
    result.voidSnapshot.tick > result.collapse.tick,
    "real application frames must continue authoritative ticks after the handoff",
  );
  assert.ok(
    result.metrics.fixedTicks >= result.voidSnapshot.tick,
    "Class-A metrics must account for authoritative continuation ticks",
  );
  const rescue = result.events.find((event) => event.type === "world.void-rescue");
  assert.ok(rescue, "only the real void fall after semantic movement may publish the native rescue fact");
  assert.ok(result.rescueSnapshot, "the native rescue must be observable in the live Source world");
  const rescuedPlayer = result.rescueSnapshot.state["tear.player.v1"];
  assert.equal(rescuedPlayer.hp, 1, "the authored void bite must clamp the one-HP player rather than end the run");
  assert.ok(
    rescuedPlayer.voidTransferT > 0 && rescuedPlayer.voidSlowT > 0,
    "rescue must grant the authored transfer grace and movement penalty",
  );
  assert.ok(["lower", "upper"].includes(rescue.payload.lane), "rescue must choose a valid generated lane");
  assert.ok(
    result.rescueSnapshot.state["tear.platform.v1"].some(
      (platform) =>
        platform.void === true &&
        platform.voidLane === rescue.payload.lane &&
        rescuedPlayer.x >= platform.x &&
        rescuedPlayer.x <= platform.x + platform.w,
    ),
    "rescue must relocate above a live platform in its reported lane",
  );
  assert.ok(
    result.afterRescue.tick > result.rescueSnapshot.tick && result.afterRescue.state["tear.player.v1"].hp === 1,
    "the rescued Source world must continue simulating without a soft-lock or delayed defeat",
  );
  console.log("State Setup Source Unmake-to-void handoff and one-HP void rescue passed");
});
