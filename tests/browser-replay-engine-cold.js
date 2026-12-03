const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { withJourney } = require("./browser-journey-harness");
const { STATE_WAIT_MS, pollEvery, settleFor } = require("./browser-waits");

// The replay engine is fetched on first use. WATCH a kept run on a cold page whose engine chunk is held back
// (so neither the idle fetch-ahead nor an earlier fetch can have delivered it): the replay must wait, not
// throw; a failed fetch must leave one plain message on the REPLAYS list; and the next WATCH, with the
// network back, must open the replay.
//
// The engine is the deferred `replayEngine` row in src/app/shell/deferred-modules.ts, whose module is
// src/app/world/detached/replay-composition.ts, so Rollup names its chunk `replay-composition-<hash>.js`. The
// check finds that one file in the build it serves and fails when there is none or more than one: a renamed
// module then fails here, instead of leaving a pattern that holds nothing back.
const ENGINE_CHUNK_NAME = /^replay-composition-[\w-]+\.js$/u;
const assetsDirectory = path.resolve(
  __dirname,
  "..",
  "dist",
  process.env.TEAR_BROWSER_BUILD_DIR || "test-standalone",
  "assets",
);
const engineChunks = fs.readdirSync(assetsDirectory).filter((name) => ENGINE_CHUNK_NAME.test(name));
assert.equal(
  engineChunks.length,
  1,
  `exactly one replay engine chunk must match ${String(ENGINE_CHUNK_NAME)} in ${assetsDirectory}; found ${JSON.stringify(engineChunks)}`,
);
const [ENGINE_CHUNK_FILE] = engineChunks;
const isEngineChunk = (url) => new URL(url).pathname.endsWith(`/assets/${ENGINE_CHUNK_FILE}`);

const SEED = 707_402;
const BATCH_TICKS = 60;
const MAX_BATCHES = 300;
/**
 * What the REPLAYS list says when the engine's code could not be fetched: the engine slot's own message
 * (src/replay/replay-engine.ts), shown by the Profile's replay actions (src/app/library/library-screen-adapters.ts
 * `invokeReplay`) in place of running WATCH.
 */
const NOT_OPENED = "Replay needs one online visit to download its code. Check the connection and try again.";

withJourney(
  {
    name: "Replay engine cold open",
    tutorialSkipped: true,
    deferBoot: true,
    recordFrames: true,
    query: { watchagent: "1" },
  },
  async ({ page, boot, waitScreen, labelPoint }) => {
    // A kept run: a One-Hit run played by the Watch Agent until the player dies, kept by the game's own run end.
    await boot();
    await page.waitForFunction(() => window.__TEAR_WATCH_AGENT__ && window.__TEAR_REPLAY_TAP__, undefined, {
      timeout: STATE_WAIT_MS,
    });
    await page.evaluate(() => window.__TEAR_REPLAY_TAP__.arm());
    let snapshot = await page.evaluate(
      (seed) =>
        window.__TEAR_WATCH_AGENT__.start({
          mode: "endless",
          difficulty: "onehit",
          weapon: "sword",
          seed,
          skipCinematics: true,
        }),
      SEED,
    );
    const died = (value) => value.transitions.some((transition) => transition.screen === "gameover");
    for (let batch = 0; batch < MAX_BATCHES && snapshot.status === "running" && !died(snapshot); batch += 1)
      snapshot = await page.evaluate((ticks) => window.__TEAR_WATCH_AGENT__.runAsync(ticks), BATCH_TICKS);
    await page.evaluate(() => window.__TEAR_WATCH_AGENT__.stop());
    assert.ok(died(snapshot), `the One-Hit run did not end in a death (${snapshot.status}, ${snapshot.screen})`);
    await page.waitForFunction(
      (seed) =>
        window.__TEAR_REPLAY_TAP__
          .stored()
          .then((entries) => Array.isArray(entries) && entries.some((stored) => stored.key.endsWith(`:${seed}`))),
      SEED,
      { timeout: STATE_WAIT_MS, polling: 250 },
    );

    // A fresh page: the engine has not been fetched. Hold its chunk back from the first request on.
    const requested = [];
    page.on("request", (request) => {
      if (isEngineChunk(request.url())) requested.push(request.url());
    });
    let hold = true;
    const gate = [];
    const handler = (route) => {
      if (!hold) return route.continue();
      gate.push(route);
      return undefined;
    };
    await page.route(isEngineChunk, handler);
    await boot();

    // While the chunk is held its script load stays pending, so these steps wait on the game's screen, not on
    // the harness's script-load wait.
    const onScreen = (screen) =>
      page.waitForFunction((expected) => window.__PANTHEON_TEST.state().game === expected, screen, {
        timeout: STATE_WAIT_MS,
      });
    const screenNow = () => page.evaluate(() => window.__PANTHEON_TEST.state().game);
    /** A screen ignores input for a moment after it opens (UI_CONFIRM_SETTLE_SECONDS). */
    const settled = () => page.waitForTimeout(settleFor(450));
    const click = async (label) => {
      const point = await labelPoint(label);
      await settled();
      await page.mouse.click(point.x, point.y);
    };
    // The profile card on the main menu; clicked again only while the menu is still showing.
    for (let attempt = 0; (await screenNow()) !== "profile"; attempt += 1) {
      assert.ok(attempt < 10, "the profile card never opened Profile");
      await page.mouse.click(260, 266);
      await page.waitForTimeout(pollEvery(500));
    }
    await onScreen("profile");
    await click("REPLAYS");

    // 1) WATCH waits for the engine instead of throwing.
    await click("▶  WATCH"); // The row's watch button (src/presentation/screens/profile-replay-list.ts).
    await page.waitForTimeout(settleFor(800));
    assert.equal(await screenNow(), "profile", "the replay must still be waiting while the engine is held back");
    assert.ok(requested.length >= 1, "opening a replay must request the engine");
    assert.ok(gate.length >= 1, "the engine request must be the one held back");

    // 2) The fetch fails: one plain message on the list, no hang.
    hold = false;
    for (const route of gate.splice(0)) await route.abort("failed");
    await labelPoint(NOT_OPENED);
    assert.equal(await screenNow(), "profile", "a failed engine fetch must leave the player on the list");

    // 3) The network is back: the next WATCH opens the replay.
    await page.unroute(isEngineChunk, handler);
    await click("▶  WATCH");
    await waitScreen("replay");
    // The tap inspector is not on this page: it loads after the engine, and the first fetch failed
    // (src/app/engineering/test-build-runtime-hooks.ts). The game's own state says what the replay screen shows.
    const shown = await page.waitForFunction(() => window.__PANTHEON_TEST.state().replay, undefined, {
      timeout: STATE_WAIT_MS,
    });
    assert.ok(await shown.jsonValue(), "the retry must show the replay");
  },
)
  .then(() => console.log("browser replay engine cold open passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
