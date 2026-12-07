// The retired story-scenes preference (plans/active/CINEMATICS_OVERHAUL.md, PR 7). A player whose saved settings
// still hold `cinematics: "full"` (the old default) loads without it, and Adventure opens the way it does for
// everyone: in play from the first frame under the chapter card, with no scene, and the first wave comes by itself.
const assert = require("node:assert/strict");
const { withJourney } = require("./browser-journey-harness");
const { STATE_WAIT_MS } = require("./browser-waits");

const OLD_SAVE = { tear_settings: JSON.stringify({ cinematics: "full", masterVolume: 0.4 }) };

withJourney({ name: "retired cinematic preference", storage: OLD_SAVE }, async ({ page, waitScreen }) => {
  const loaded = await page.evaluate(() => window.__PANTHEON_TEST.state().settings);
  assert.equal("cinematics" in loaded, false, "an old save's story-scenes preference is dropped");
  assert.equal(loaded.masterVolume, 0.4, "the rest of the old save is kept");

  await page.evaluate(() => window.__PANTHEON_TEST.startMode("campaign", "normal"));
  await waitScreen("playing");
  await page.waitForFunction(() => window.__PANTHEON_TEST.state().stageBeat === "chapter", undefined, {
    timeout: STATE_WAIT_MS,
  });
  const opened = await page.evaluate(() => window.__PANTHEON_TEST.state());
  assert.equal(opened.active, false, "no scene holds the Adventure opening");
  await page.waitForFunction(() => window.__PANTHEON_TEST.state().enemyCount > 0, undefined, {
    timeout: STATE_WAIT_MS,
  });
})
  .then(() => console.log("browser retired cinematic preference passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
