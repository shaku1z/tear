// The Adventure opening, on each input device (plans/active/CINEMATICS_OVERHAUL.md, PR 7): the run is in play
// from its first frame with the chapter card over the arena, no scene holds the device, and the first wave
// waits for the card. A throw (mouse right button, controller X) ends the card at once; a jump (keyboard
// Space) moves the player under it and leaves it up; left alone (touch) it ends by itself after its 2.4 s.
// Called from tests/browser-input-matrix.js.
const assert = require("node:assert/strict");
const { STATE_WAIT_MS, holdFor, pollEvery } = require("./browser-waits");

/** The card's hold in simulation ticks (src/gameplay/stage-beat.ts: STAGE_BEAT_KINDS.chapter). */
const CARD_TICKS = 288;
const SLACK_TICKS = 12;

const state = (page) => page.evaluate(() => window.__PANTHEON_TEST.state());

function gamepadStub() {
  window.__testGamepad = null;
  Object.defineProperty(navigator, "getGamepads", {
    configurable: true,
    value: () => (window.__testGamepad ? [window.__testGamepad] : []),
  });
}

async function connectGamepad(page) {
  await page.evaluate(() => {
    window.__testGamepad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
      connected: true,
      id: "Chapter Opening Pad",
      index: 0,
      mapping: "standard",
      timestamp: 1,
    };
    const event = new Event("gamepadconnected");
    Object.defineProperty(event, "gamepad", { value: window.__testGamepad });
    window.dispatchEvent(event);
  });
}

async function padButton(page, index) {
  const set = (pressed) =>
    page.evaluate(
      ([button, down]) => {
        window.__testGamepad.buttons[button] = { pressed: down, touched: down, value: down ? 1 : 0 };
        window.__testGamepad.timestamp += 1;
      },
      [index, pressed],
    );
  await set(true);
  await page.waitForTimeout(holdFor(80));
  await set(false);
}

const DEVICES = [
  {
    name: "mouse",
    context: { viewport: { width: 1280, height: 720 } },
    act: "throw",
    press: async (page) => page.mouse.click(640, 400, { button: "right" }),
  },
  {
    name: "keyboard",
    context: { viewport: { width: 1280, height: 720 } },
    act: "jump",
    press: async (page) => page.keyboard.press("Space", { delay: holdFor(60) }),
  },
  {
    name: "touch",
    context: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
    act: "none",
    press: async () => undefined,
  },
  {
    name: "controller",
    context: { viewport: { width: 1280, height: 720 } },
    gamepad: true,
    act: "throw",
    press: async (page) => padButton(page, 2),
  },
];

/** Starts Adventure and returns the first state seen in play under the chapter card. */
async function openUnderTheCard(page, where) {
  await page.evaluate(() => window.__PANTHEON_TEST.startMode("campaign", "easy"));
  await page.waitForFunction(
    () => {
      const now = window.__PANTHEON_TEST.state();
      return now.game === "playing" && now.stageBeat === "chapter";
    },
    undefined,
    { timeout: STATE_WAIT_MS },
  );
  const opened = await state(page);
  assert.equal(opened.active, false, `${where}: no scene holds the opening`);
  assert.equal(opened.enemyCount, 0, `${where}: no enemy under the card`);
  return opened;
}

/** Polls until the card is gone, checking that no enemy arrived while it showed; returns the state then. */
async function untilTheCardEnds(page, where) {
  const deadline = Date.now() + STATE_WAIT_MS;
  for (;;) {
    const now = await state(page);
    if (now.stageBeat !== "chapter") return now;
    assert.equal(now.enemyCount, 0, `${where}: an enemy arrived under the card`);
    assert.ok(Date.now() < deadline, `${where}: the card never ended`);
    await page.waitForTimeout(pollEvery(40));
  }
}

async function chapterOpeningCarriesThroughOnEveryDevice(browser, configure, want = { desktop: true, touch: true }) {
  for (const device of DEVICES.filter((entry) => (entry.context.hasTouch === true ? want.touch : want.desktop))) {
    const where = `${device.name}, the chapter card`;
    const context = await browser.newContext(device.context);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if (device.gamepad) await page.addInitScript(gamepadStub);
    await configure(page);
    if (device.gamepad) await connectGamepad(page);

    const opened = await openUnderTheCard(page, where);
    // A jump is pressed once the player stands, so leaving the ground can only be the jump. Airborne lasts the
    // whole arc, so one slow frame that steps many ticks cannot hide it (a rising speed lasts a few frames).
    if (device.act === "jump")
      await page.waitForFunction(() => window.__PANTHEON_TEST.state().playerTrace?.onGround === true, undefined, {
        timeout: STATE_WAIT_MS,
      });
    await device.press(page);
    if (device.act === "jump") {
      // The press is play under the card: it reaches the player, and the card stays up.
      await page.waitForFunction(
        () => {
          const trace = window.__PANTHEON_TEST.state().playerTrace;
          return trace !== null && (trace.jumpBuffer > 0 || !trace.onGround);
        },
        undefined,
        { timeout: STATE_WAIT_MS },
      );
      assert.equal((await state(page)).stageBeat, "chapter", `${where}: a jump leaves the card up`);
    }
    const ended = await untilTheCardEnds(page, where);
    const shown = ended.simulationTick - opened.simulationTick;
    if (device.act === "throw")
      assert.ok(shown < CARD_TICKS - SLACK_TICKS, `${where}: a throw ended the card after ${String(shown)} ticks`);
    else assert.ok(shown <= CARD_TICKS + SLACK_TICKS, `${where}: the card held ${String(shown)} ticks`);
    assert.equal(ended.game, "playing", `${where}: still in play`);
    await page.waitForFunction(() => window.__PANTHEON_TEST.state().enemyCount > 0, undefined, {
      timeout: STATE_WAIT_MS,
    });
    assert.deepEqual(errors, [], `${device.name}: the opening raises no page errors`);
    await context.close();
  }
}

module.exports = { chapterOpeningCarriesThroughOnEveryDevice };
