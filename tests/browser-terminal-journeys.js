const assert = require("node:assert/strict");
const { withJourney } = require("./browser-journey-harness");
const { pollEvery } = require("./browser-waits");

withJourney({ name: "terminal journeys", recordFrames: true }, async ({ page, waitArmed, clickLabel }) => {
  const hooks = await page.evaluate(() => Object.keys(window.__PANTHEON_TEST));
  assert.ok(hooks.includes("openTerminal"), "built artifact is missing required PANTHEON_DEBUG hook: openTerminal");

  // Results screens ignore pointer input until they settle; then press the drawn control.
  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("gameover"));
  await waitArmed("gameover");
  await clickLabel("RETRY", "playing");

  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("gameover"));
  await waitArmed("gameover");
  await clickLabel("MAIN MENU", "menu");

  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("continue"));
  await waitArmed("continue");
  await clickLabel("GIVE UP", "gameover");

  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("win"));
  await waitArmed("win");
  await clickLabel("PLAY AGAIN", "playing");

  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("win"));
  await waitArmed("win");
  await clickLabel("MAIN MENU", "menu");

  await page.evaluate(() => window.__PANTHEON_TEST.openTerminal("campaignWin"));
  await waitArmed("win");
  await clickLabel("MAIN MENU", "menu");

  // The finale plays in the world on ticks (cinematics PR 8): each anchor is cut as it is offered, then the
  // restoration and the epilogue card run out on their own and the run is won, with no press.
  await page.evaluate(() => window.__PANTHEON_TEST.startFinale());
  await page.waitForFunction(() => window.__PANTHEON_TEST.state().finale !== null);
  const phases = [];
  let finaleState = null;
  for (let poll = 0; poll < 400; poll++) {
    finaleState = await page.evaluate(() => window.__PANTHEON_TEST.state());
    if (finaleState.game === "win") break;
    const phase = finaleState.finale?.phase;
    if (phase && phases.at(-1) !== phase) phases.push(phase);
    if (phase === "cut") await page.evaluate(() => window.__PANTHEON_TEST.cut());
    await page.waitForTimeout(pollEvery(50));
  }
  assert.equal(finaleState.game, "win", `the finale did not reach the results: ${JSON.stringify(finaleState)}`);
  assert.deepEqual(phases, ["opening", "cut", "restoration", "epilogue"]);
})
  .then(() => console.log("browser terminal journeys passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
