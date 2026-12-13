const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { withJourney, frameIntervalMs, keepsPace, UNCAPPED_FRAMES } = require("./browser-journey-harness");
const { STATE_WAIT_MS, clickTarget } = require("./browser-waits");
const { catalog } = require("../public/audio/music.json");

/**
 * The MUSIC screen in a built game: opened from the main menu's MUSIC row, it starts on Home.
 * A stage opens its own page; PLAY previews its first song (STOP appears once it is what is
 * sounding) and the transport's ▶▶ steps to the stage's next song. BACK goes up to Home, Songs
 * lists every catalogued song, and leaving the screen ends the preview so the menu music
 * returns. The same walk runs again on a touch phone in landscape, where the compact layout shows. Screenshots go to
 * TEAR_VISUAL_DIR when it is set. Home and a stage page each wait until the game reports every painting drawn.
 * Mid-preview, the mini-player opens Now Playing; its tabs answer, and Escape closes it back to the same page
 * with the same song still previewing.
 */
// 200 Shards: enough for one song (150).
const PROFILE = { tear_profile: JSON.stringify({ stats: { _biomes: { "The Voidspire": 1 } }, shards: 200 }) };
const TITLES = catalog.works
  .filter(({ unlock }) => unlock.type === "default" || unlock.biome === "The Voidspire")
  .map((work) => work.title);
const LOCKED_BOSS_TITLE = catalog.works.find(({ id }) => id === "the-source").title;
const OPENED = "The Voidspire";
const FIRST = catalog.works.find((work) => work.id === "looking-out");
const NEXT = catalog.works.find((work) => work.id === "bladeless");
assert.ok(FIRST && NEXT, "the catalog keeps the Voidspire songs this journey plays");

async function capture(page, name) {
  if (!process.env.TEAR_VISUAL_DIR) return;
  fs.mkdirSync(process.env.TEAR_VISUAL_DIR, { recursive: true });
  await page.screenshot({ path: path.join(process.env.TEAR_VISUAL_DIR, `music-screen-${name}.png`) });
}

/**
 * Waits until the game reports that the last drawn frame showed every cover that has a painting
 * as that painting (none still waiting on its file), so a capture shows them rather than the hue
 * covers they replace. Every painting request must have returned 200.
 */
async function paintingsShown(page) {
  await page.waitForFunction(
    () => {
      const covers = window.__TEAR_CATALOG_DEBUG__.musicCovers.snapshot();
      return covers.paintings > 0 && covers.waiting === 0;
    },
    undefined,
    { timeout: STATE_WAIT_MS },
  );
  const statuses = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => /-(512|768)[^/]*\.webp$/u.test(new URL(entry.name).pathname))
      .map((entry) => entry.responseStatus || 200),
  );
  assert.ok(statuses.length > 0, "the covers fetched their paintings");
  assert.ok(
    statuses.every((status) => status === 200),
    `every cover painting loads (${statuses.join(", ")})`,
  );
}

/** Texts the last drawn frame shows. */
const frameTexts = (page) => page.evaluate(() => window.__TEAR_JOURNEY_FRAME__.texts.map((entry) => entry.text));

/** Starts audio (it waits for a first input) and waits until the menu shows what is playing. */
async function startAudio(page) {
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__TEAR_CATALOG_DEBUG__.audio.snapshot().state === "running", undefined, {
    timeout: STATE_WAIT_MS,
  });
  await page.waitForFunction(
    () => window.__TEAR_JOURNEY_FRAME__.texts.some((entry) => entry.text === "FILLET"),
    undefined,
    { timeout: STATE_WAIT_MS },
  );
}

/**
 * Opens Now Playing from the mini-player (a press on what plays), then walks its tabs and closes it with
 * Escape: the page under it comes back, and the song is the same one, still previewing.
 */
async function nowPlayingRoundTrip(page, clickLabel, title) {
  const line = await page.evaluate(() =>
    window.__TEAR_JOURNEY_FRAME__.texts.find((entry) => entry.text.startsWith("Preview ·")),
  );
  assert.ok(line, "the mini-player says what previews");
  await page.mouse.click(line.x + 8, line.y - 4);
  await waitText(page, "Mix & Layers");
  assert.ok((await frameTexts(page)).includes(title), "Now Playing shows the song that plays");
  await clickLabel("Mix & Layers", "music");
  await waitText(page, "Soundtrack behavior");
  await clickLabel("Details", "music");
  await waitText(page, "TEMPO");
  await page.keyboard.press("Escape");
  await waitText(page, "STAGE");
  await waitText(page, "■  Stop");
  assert.ok((await frameTexts(page)).includes(title), "closing Now Playing keeps the song playing");
}

/**
 * From the open playlist's page, plays it in the main menu (a tick that saves at once), comes back to the
 * playlist, finds the menu's own choice on the Soundtrack page, sets The Grounds to Calm on its page, then
 * Reset all, which asks once, puts every place back on the default.
 */
/** Clicks the last text the frame draws that starts with `start` (the Shop's UNLOCK · ⬡ price button). */
async function clickTextStarting(page, clickAndWait, start, screen) {
  const handle = await page.waitForFunction(
    (value) => {
      const found = window.__TEAR_JOURNEY_FRAME__.texts.filter((entry) => entry.text.startsWith(value)).at(-1);
      return found ? { x: Math.round(found.x), y: Math.round(found.y - 4) } : null;
    },
    start,
    { timeout: STATE_WAIT_MS },
  );
  const point = await handle.jsonValue();
  await clickAndWait(point.x, point.y, screen);
}

/** Scrolls the page down until `text` is drawn inside the window. */
async function scrollToText(page, text) {
  for (let step = 0; step < 12; step += 1) {
    const visible = await page.evaluate(
      (value) =>
        window.__TEAR_JOURNEY_FRAME__.texts.some(
          (entry) => entry.text === value && entry.y > 80 && entry.y < window.innerHeight - 120,
        ),
      text,
    );
    if (visible) return;
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 240);
    await page.waitForFunction(() => window.__TEAR_JOURNEY_FRAME__.texts.length > 0, undefined, {
      timeout: STATE_WAIT_MS,
    });
  }
  throw new Error(`${text} never scrolled into view`);
}

/**
 * A place's own song plays once the player owns it: the menu's playlist holds no owned song, so the page
 * says so; its price opens the song in the Shop, a purchase there (one debit) and USE IN SOUNDTRACK bring
 * the player back with the menu playing its pick.
 */
async function buySongForPlace(page, clickLabel, clickAndWait, waitScreen) {
  await waitText(page, "Not owned yet · the default plays");
  await clickLabel("Main Menu", "music");
  await waitText(page, "HOW IT PLAYS");
  await scrollToText(page, "Buy in the Shop to play it here");
  await capture(page, "desktop-place-price");
  await clickLabel("Buy in the Shop to play it here", "shop");
  await waitScreen("shop");
  await waitText(page, "Fillet");
  await capture(page, "desktop-shop-song");
  await clickTextStarting(page, clickAndWait, "UNLOCK", "shop");
  await waitText(page, "USE IN SOUNDTRACK");
  const owned = await page.evaluate(() => {
    // The profile's plain mirror carries the same cosmetic record as its saved envelope.
    const saved = window.__TEAR_CATALOG_DEBUG__.storage.snapshot().tear_profile;
    return JSON.parse(saved ?? "{}").cosmetics?.owned ?? {};
  });
  assert.equal(owned.song_fillet, 150, "the song is owned once, for 150 Shards");
  await capture(page, "desktop-shop-owned");
  await clickLabel("USE IN SOUNDTRACK", "music");
  await waitText(page, "PLAYS IN");
  await page.keyboard.press("Escape");
  await waitText(page, "Your Soundtrack");
}

async function soundtrackRoundTrip(page, clickLabel, clickAndWait, waitScreen) {
  await clickLabel("◎  Play in Tear", "music");
  await waitText(page, "PLAYS IN");
  await clickLabel("Main Menu", "music");
  await waitText(page, "Plays here");
  await capture(page, "desktop-source-page");
  await page.keyboard.press("Escape");
  await waitText(page, "◉  Plays in Tear");
  await clickLabel("Soundtrack", "music");
  await waitText(page, "Your Soundtrack");
  await buySongForPlace(page, clickLabel, clickAndWait, waitScreen);
  await waitText(page, "Your pick");
  assert.ok((await frameTexts(page)).includes("My Mix  ›"), "the menu's row names the playlist it plays");
  await clickLabel("The Grounds", "music");
  await waitText(page, "HOW IT PLAYS");
  await clickLabel("Calm", "music");
  await waitText(page, "Same as default: Original soundtrack · Calm");
  await capture(page, "desktop-place-page");
  await page.keyboard.press("Escape");
  await waitText(page, "Your Soundtrack");
  await capture(page, "desktop-soundtrack");
  await clickLabel("Reset all", "music");
  await waitText(page, "Reset 2 places?");
  await clickLabel("Reset 2 places?", "music");
  await page.waitForFunction(
    () => !window.__TEAR_JOURNEY_FRAME__.texts.some((entry) => entry.text === "Your pick"),
    undefined,
    { timeout: STATE_WAIT_MS },
  );
}

/**
 * Waits until the last frame draws `text`: as one line, or, for a tracked kicker (STAGE, PLAYS IN),
 * glyph by glyph, as Tear draws tracked letters by hand.
 */
const waitText = (page, text) =>
  page
    .waitForFunction(
      (value) => {
        const { texts } = window.__TEAR_JOURNEY_FRAME__;
        if (texts.some((entry) => entry.text === value)) return true;
        const glyphs = [...value];
        return texts.some((_, start) => glyphs.every((glyph, index) => texts[start + index]?.text === glyph));
      },
      text,
      { timeout: STATE_WAIT_MS },
    )
    .catch(async (error) => {
      // Name what the frame did show, so a failure says where the screen was.
      const shown = await frameTexts(page);
      throw new Error(`${text} never drawn; the frame shows: ${shown.slice(0, 40).join(" | ")}`, { cause: error });
    });

/**
 * Clicks a song row's + (add to this playlist): the rightmost +, as the rail's "+ New playlist" is
 * also a + at its left edge.
 */
async function clickAddSong(page) {
  const point = await page.evaluate(() =>
    window.__TEAR_JOURNEY_FRAME__.texts
      .filter((entry) => entry.text === "+")
      .reduce((best, entry) => (best === null || entry.x > best.x ? entry : best), null),
  );
  assert.ok(point, "a song row shows +");
  await page.mouse.click(point.x, point.y - 5);
}

/** Opens the MUSIC screen through the main menu's MUSIC row (it shows the playing song's title); it starts on Home. */
async function openMusic(page, clickLabel) {
  await clickLabel("FILLET", "music");
  await page.waitForFunction(
    () => window.__TEAR_JOURNEY_FRAME__.texts.some((entry) => entry.text === "Radio"),
    undefined,
    { timeout: STATE_WAIT_MS },
  );
}

/**
 * Scrolls the list from top to bottom and collects every song title it draws; `shown`, when given,
 * collects every text drawn on the way, and the walk goes on until it holds `until` too.
 */
async function collectTitles(page, viewport, shown = new Set(), until = null) {
  const seen = new Set();
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  for (let step = 0; step < 60; step += 1) {
    for (const text of await frameTexts(page)) {
      shown.add(text);
      if (TITLES.includes(text)) seen.add(text);
    }
    if (seen.size === TITLES.length && (until === null || shown.has(until))) break;
    await page.mouse.wheel(0, viewport.height / 3);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  return seen;
}

const desktop = { width: 1600, height: 900 };
/** Chromium draws as fast as it can: frame intervals are then frame cost, not display intervals. */
const phone = { width: 800, height: 360 };
// `--desktop` (the required check) or `--touch` (the phone walk, parked while mobile is paused,
// plans/MOBILE_LATER.md; `pnpm check:mobile`); both by default.
const args = process.argv.slice(2);
const wantDesktop = args.includes("--desktop") || !args.includes("--touch");
const wantTouch = args.includes("--touch") || !args.includes("--desktop");

(wantDesktop ? withJourney : async () => undefined)(
  {
    name: "music screen journey",
    recordFrames: true,
    viewport: desktop,
    storage: PROFILE,
    browserArgs: UNCAPPED_FRAMES,
  },
  async ({ page, waitScreen, clickLabel, clickAndWait }) => {
    await startAudio(page);
    const menuMs = await frameIntervalMs(page);
    await openMusic(page, clickLabel);
    await paintingsShown(page);
    await keepsPace(page, menuMs, "Music Home");
    await capture(page, "desktop-home");
    // A stage opens its page: PLAY previews its first song, then ▶▶ steps to its boss song.
    await clickLabel(OPENED, "music");
    await waitText(page, "STAGE");
    await paintingsShown(page);
    await keepsPace(page, menuMs, "a stage's page");
    await capture(page, "desktop-stage");
    await clickLabel("▶  Play", "music");
    await waitText(page, "■  Stop");
    await waitText(page, FIRST.title);
    await clickLabel("▶▶", "music");
    await page.waitForFunction(
      (title) => window.__TEAR_JOURNEY_FRAME__.texts.filter((entry) => entry.text === title).length >= 2,
      NEXT.title,
      { timeout: STATE_WAIT_MS },
    );
    await capture(page, "desktop-playing");
    await nowPlayingRoundTrip(page, clickLabel, NEXT.title);
    // BACK goes up one level, to Home; Songs lists the whole soundtrack.
    await page.keyboard.press("Escape");
    await waitText(page, "Radio");
    await clickLabel("Songs", "music");
    await waitText(page, "TEAR: BLADE");
    await keepsPace(page, menuMs, "Songs");
    await capture(page, "desktop-songs");
    // Over the whole list, a locked song shows its unlock hint and never its title.
    const shown = new Set();
    const seen = await collectTitles(page, desktop, shown, "Reach The Grounds");
    assert.ok(shown.has("Reach The Grounds"), "a locked song shows its unlock hint");
    assert.ok(!shown.has(LOCKED_BOSS_TITLE), "the locked boss title stays hidden");
    assert.deepEqual([...seen].sort(), [...TITLES].sort(), "the found song titles are listed");
    assert.equal(catalog.works.length, 14);
    await clickLabel("Playlists", "music");
    await clickLabel("My Mix", "music");
    await waitText(page, "Add songs");
    await clickAddSong(page);
    await waitText(page, "×");
    await clickAddSong(page);
    await clickLabel("Cover", "music");
    await clickLabel("Radio", "music");
    await waitText(page, "My Mix");
    await capture(page, "desktop-my-mix-radio");
    await clickLabel("Playlists", "music");
    await clickLabel("My Mix", "music");
    await waitText(page, "Fillet");
    await clickLabel("↓", "music");
    await page.waitForFunction(
      () => {
        const songs = window.__TEAR_JOURNEY_FRAME__.texts.map((entry) => entry.text);
        const shopkeeper = songs.findIndex((entry) => entry.startsWith("Shopkeeper"));
        return shopkeeper >= 0 && songs.indexOf("Fillet") > shopkeeper;
      },
      undefined,
      { timeout: STATE_WAIT_MS },
    );
    await clickLabel("▶  Play", "music");
    await waitText(page, "■  Stop");
    await page.waitForFunction(
      () => window.__TEAR_JOURNEY_FRAME__.texts.filter((entry) => entry.text.startsWith("Shopkeeper")).length >= 2,
      undefined,
      { timeout: STATE_WAIT_MS },
    );
    await capture(page, "desktop-my-mix");
    await soundtrackRoundTrip(page, clickLabel, clickAndWait, waitScreen);
    await clickLabel("Playback & mix", "music");
    await waitText(page, "Soundtrack behavior");
    await capture(page, "desktop-settings");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // Leaving the screen ends the preview: the menu music (Fillet) plays again.
    await page.waitForFunction(
      () => window.__TEAR_JOURNEY_FRAME__.texts.some((entry) => entry.text === "FILLET"),
      undefined,
      { timeout: STATE_WAIT_MS },
    );
    // SETTINGS sits on the same floating sheet (the menu screens redesign, step 2) and keeps pace too.
    await clickLabel("SETTINGS", "settings");
    await waitText(page, "General");
    await keepsPace(page, menuMs, "Settings");
    await capture(page, "desktop-settings-general");
    await clickLabel("AUDIO", "settings");
    await waitText(page, "Master volume");
    await keepsPace(page, menuMs, "Settings' Audio tab");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // ACHIEVEMENTS is on the sheet too (step 3): its daily challenges and cards keep pace with the menu.
    // The menu's own button, once the menu lists it as pressable (its label is drawn before it takes clicks).
    await clickTarget(page, "menu", "ACHIEVEMENTS");
    await waitScreen("achievements");
    await waitText(page, "DAILY CHALLENGES");
    await keepsPace(page, menuMs, "Achievements");
    await capture(page, "desktop-achievements");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // CODEX too: its browse cards and inspector, and the bestiary's live portraits, keep pace with the menu.
    await clickTarget(page, "menu", "CODEX");
    await waitScreen("codex");
    await waitText(page, "SORT: CATEGORY");
    await keepsPace(page, menuMs, "Codex abilities");
    await clickLabel("BESTIARY", "codex");
    await waitText(page, "Charger");
    await keepsPace(page, menuMs, "Codex bestiary");
    await capture(page, "desktop-codex");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // LEADERBOARDS and its FEED: the sheet, the rail card and the run previews keep pace with the menu. (A test build
    // reaches no service, so the boards show their offline notice; the sheet and rail still draw every frame.)
    await clickTarget(page, "menu", "LEADERBOARDS");
    await waitScreen("leaderboards");
    await keepsPace(page, menuMs, "Leaderboards");
    await clickLabel("FEED", "leaderboards");
    await keepsPace(page, menuMs, "the Feed");
    await capture(page, "desktop-leaderboards");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // PROFILE, opened from the menu's profile card: the identity card, records and stats keep pace too.
    await page.waitForFunction(() =>
      window.__TEAR_UI_TARGETS__().some((t) => t.enabled && t.action && t.action.to === "profile"),
    );
    const card = await page.evaluate(() => {
      const t = window.__TEAR_UI_TARGETS__().find((e) => e.enabled && e.action && e.action.to === "profile");
      return { x: t.clientX, y: t.clientY };
    });
    await page.mouse.click(card.x, card.y);
    await waitScreen("profile");
    await waitText(page, "YOUR FINEST RUNS");
    await keepsPace(page, menuMs, "Profile");
    await clickLabel("STATS", "profile");
    await keepsPace(page, menuMs, "Profile stats");
    await capture(page, "desktop-profile");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
    // THE SHOP: the upgrade grid with its inspector, then the Shards looks with their live previews.
    await clickTarget(page, "menu", "SHOP");
    await waitScreen("shop");
    await waitText(page, "UPGRADES");
    await keepsPace(page, menuMs, "the Shop");
    await clickLabel("SHARDS", "shop");
    await waitText(page, "COLLECTIONS");
    await keepsPace(page, menuMs, "Shards");
    await capture(page, "desktop-shop");
    await page.keyboard.press("Escape");
    await waitScreen("menu");
  },
)
  .then(() =>
    (wantTouch ? withJourney : async () => undefined)(
      {
        name: "music screen journey (phone landscape)",
        recordFrames: true,
        viewport: phone,
        deviceScaleFactor: 3,
        touch: true,
        storage: PROFILE,
      },
      async ({ page, waitScreen, clickLabel }) => {
        await startAudio(page);
        await openMusic(page, clickLabel);
        await paintingsShown(page);
        await capture(page, "phone-home");
        await clickLabel(OPENED, "music");
        await waitText(page, "STAGE");
        await paintingsShown(page);
        await capture(page, "phone-stage");
        await clickLabel("▶  Play", "music");
        await waitText(page, "■  Stop");
        await clickLabel("▶▶", "music");
        await page.waitForFunction(
          (title) => window.__TEAR_JOURNEY_FRAME__.texts.filter((entry) => entry.text === title).length >= 2,
          NEXT.title,
          { timeout: STATE_WAIT_MS },
        );
        await capture(page, "phone-playing");
        await nowPlayingRoundTrip(page, clickLabel, NEXT.title);
        await page.keyboard.press("Escape");
        await waitText(page, "Radio");
        await clickLabel("Songs", "music");
        await waitText(page, "TEAR: BLADE");
        await capture(page, "phone-songs");
        const seen = await collectTitles(page, phone);
        await capture(page, "phone-songs-end");
        assert.deepEqual([...seen].sort(), [...TITLES].sort(), "every found song title is listed at phone size");
        await page.keyboard.press("Escape");
        await waitScreen("menu");
      },
    ),
  )
  .then(() => console.log("browser music screen journey passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
