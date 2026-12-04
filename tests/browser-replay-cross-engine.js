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
//
// The state hash keeps positions to a thousandth (canonical-state.ts), so a last-bit difference shows there
// only once play has grown it. The legs passed with the engines' own Math too (measured 2026-12-03, before
// #436). So each engine also runs src/domain/geometry.ts itself, and GameMath's results must equal Node's bit
// for bit over the same inputs; the engine's own Math is digested beside it for the record, not judged.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { stripTypeScriptTypes } = require("node:module");
const { withJourney } = require("./browser-journey-harness");
const { bootToMenu, recordLiveRun, summary } = require("./browser-replay-live-legs");
const { STATE_WAIT_MS } = require("./browser-waits");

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

/** geometry.ts as a function body returning GameMath: it imports nothing, so dropping `export` is enough. */
const GEOMETRY_BODY = `${stripTypeScriptTypes(
  fs.readFileSync(path.join(__dirname, "..", "src", "domain", "geometry.ts"), "utf8"),
).replace(/^export /gmu, "")}
return GameMath;`;

/**
 * An FNV-1a digest of every result's 64 bits, per function, for GameMath and for the engine's own Math, over
 * fixed inputs. Runs as is in Node and in a page, so it may use nothing from this file.
 */
function mathDigests(body) {
  const GameMath = new Function(body)();
  let seed = 20_261_203;
  const random = () => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return seed / 4_294_967_296;
  };
  const signed = (scale) => (random() * 2 - 1) * scale;
  // Inputs from exact arithmetic only: `**` itself rounds differently in Firefox, which would change the inputs.
  const SCALES = [1e-5, 1e-4, 1e-3, 0.01, 0.1, 1, 10, 100, 1e3, 1e4, 1e5];
  const spread = () => signed(SCALES[Math.floor(random() * SCALES.length)]) * (0.5 + random());
  const words = new DataView(new ArrayBuffer(8));
  const digest = (values) => {
    let hash = 0x81_1c_9d_c5;
    for (const value of values) {
      words.setFloat64(0, value);
      for (let index = 0; index < 8; index += 1) hash = Math.imul(hash ^ words.getUint8(index), 0x01_00_01_93) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  };
  const angles = Array.from({ length: 40_000 }, (_, index) => (index % 2 === 0 ? signed(7) : spread()));
  const pairs = Array.from({ length: 40_000 }, () => [spread(), spread()]);
  const powers = Array.from({ length: 2_000 }, (_, index) => [0.9 + random() * 0.2, index % 40]);
  const both = (inputs, call) => ({
    game: digest(inputs.map((input) => call(GameMath, input))),
    native: digest(inputs.map((input) => call(Math, input))),
  });
  return {
    sin: both(angles, (math, x) => math.sin(x)),
    cos: both(angles, (math, x) => math.cos(x)),
    atan2: both(pairs, (math, [y, x]) => math.atan2(y, x)),
    exp: both(angles, (math, x) => math.exp(x * 100)),
    hypot: both(pairs, (math, [x, y]) => math.hypot(x, y)),
    powInt: {
      game: digest(powers.map(([base, level]) => GameMath.powInt(base, level))),
      native: digest(powers.map(([base, level]) => base ** level)),
    },
  };
}

const NODE_DIGESTS = mathDigests(GEOMETRY_BODY);

/** GameMath in this engine equals Node's bit for bit; the engine's own Math is reported against Node's. */
async function checkMath(engine, journey) {
  // The blank fixture page has no content security policy, which refuses building a function from text.
  await journey.page.goto(`${journey.baseUrl}/__tear_browser_blank_fixture__.html`, { timeout: STATE_WAIT_MS });
  const digests = await journey.page.evaluate(({ source, body }) => new Function(`return (${source})`)()(body), {
    source: mathDigests.toString(),
    body: GEOMETRY_BODY,
  });
  const nativeDiffers = Object.keys(digests).filter((name) => digests[name].native !== NODE_DIGESTS[name].native);
  console.log(
    `${engine} math: GameMath digests ${JSON.stringify(
      Object.fromEntries(Object.entries(digests).map(([name, value]) => [name, value.game])),
    )}; own Math differs from Node's in ${nativeDiffers.join(", ") || "none"}`,
  );
  for (const name of Object.keys(NODE_DIGESTS))
    assert.equal(digests[name]?.game, NODE_DIGESTS[name].game, `${engine}: GameMath.${name} differs from Node's`);
}

async function recordInChromium() {
  const records = [];
  await withJourney(
    { ...JOURNEY, viewport: RECORDING_VIEWPORT, name: "Cross-engine replay: record in Chromium" },
    async (journey) => {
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
      await checkMath("chromium", journey);
    },
  );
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
    await checkMath(engine, journey);
  });
}

async function main() {
  const records = await recordInChromium();
  for (const engine of OTHER_ENGINES) await verifyIn(engine, records);
  console.log(
    `cross-engine replay: ${String(records.length)} records verified in chromium, ${OTHER_ENGINES.join(", ")}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
