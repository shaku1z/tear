// Multiplayer plan step 1 browser evidence (plans/active/MULTIPLAYER_PLAN.md): the same game in every browser
// engine. Live runs are recorded in Chromium and kept, then each record is verified in Chromium, Firefox and
// WebKit. Verify re-runs the run from its seed and actions in the detached world and compares the state hash
// at every checkpoint (one a second, REPLAY_CHECKPOINT_TICKS), so a verdict of "verified" at the run's last
// tick means every engine computed the same state every second. Co-op and Duel stand on this: each player's
// machine runs the game, and only actions cross the network. Built test target only
// (`pnpm build:test:standalone`).
//
// The world's size never depends on the window: the recording runs in a 5:4 window of 1280 by 1024, where the
// verifying engines run in the default 1600 by 900 and the detached world uses config.view.w. A live world that
// read the window anywhere would record a run that does not verify.
//
// The legs cover what rounds differently between engines when game rules use the engine's own Math: aiming,
// thrown and recalled blades, projectiles and enemy movement in Endless with two weapons, and a boss fight.
// TEAR_REPLAY_DUMP=<folder outside the repository> keeps each record.
const assert = require("node:assert/strict");
const { withJourney } = require("./browser-journey-harness");
const { bootToMenu, recordLiveRun, summary } = require("./browser-replay-live-legs");

/** Thirty seconds of play at 120 ticks a second. */
const ENDLESS_TICKS = 3_600;
const BOSS_TICKS = 2_400;
const LEGS = Object.freeze([
  {
    name: "endless sword",
    start: { mode: "endless", difficulty: "easy", weapon: "sword", seed: 515_601, skipCinematics: true },
    ticks: ENDLESS_TICKS,
  },
  {
    name: "endless riftlock",
    start: { mode: "endless", difficulty: "easy", weapon: "riftlock", seed: 515_602, skipCinematics: true },
    ticks: ENDLESS_TICKS,
  },
  {
    name: "boss rush warden",
    start: {
      mode: "bossonly",
      difficulty: "easy",
      weapon: "chainblade",
      boss: "warden",
      seed: 515_603,
      skipCinematics: true,
    },
    ticks: BOSS_TICKS,
  },
]);
const OTHER_ENGINES = Object.freeze(["firefox", "webkit"]);

const JOURNEY = { tutorialSkipped: true, deferBoot: true, query: { watchagent: "1" } };
/** Not the game's 16:9 1600 by 900, so the view letterboxes differently from the verifying engines. */
const RECORDING_VIEWPORT = Object.freeze({ width: 1280, height: 1024 });

async function recordInChromium() {
  const records = [];
  await withJourney({ ...JOURNEY, viewport: RECORDING_VIEWPORT, name: "Cross-engine replay: record in Chromium" }, async (journey) => {
    for (const leg of LEGS) {
      const played = await recordLiveRun(journey, leg.start, (snapshot) => snapshot.fixedTicks >= leg.ticks);
      console.log(`chromium recorded ${leg.name}`, JSON.stringify(summary(played)));
      assert.ok(played.record.run.checkpoints.length >= 10, `${leg.name}: too few checkpoints to compare`);
      assert.deepEqual(
        played.verdict,
        { status: "verified", tick: played.record.run.result.tick },
        `${leg.name}: the record does not verify in the engine that recorded it`,
      );
      records.push({ leg, record: played.record });
    }
  });
  return records;
}

async function verifyIn(engine, records) {
  await withJourney({ ...JOURNEY, engine, name: `Cross-engine replay: verify in ${engine}` }, async (journey) => {
    await bootToMenu(journey);
    for (const { leg, record } of records) {
      const verdict = await journey.page.evaluate((value) => window.__TEAR_REPLAY_TAP__.verify(value), record);
      console.log(`${engine} ${leg.name}`, JSON.stringify(verdict));
      assert.deepEqual(
        verdict,
        { status: "verified", tick: record.run.result.tick },
        `${leg.name}: ${engine} computed a different state from Chromium's recording`,
      );
    }
  });
}

async function main() {
  const records = await recordInChromium();
  for (const engine of OTHER_ENGINES) await verifyIn(engine, records);
  console.log(`cross-engine replay: ${String(records.length)} records verified in chromium, ${OTHER_ENGINES.join(", ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
