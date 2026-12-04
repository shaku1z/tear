import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import {
  EARLIER_VERSION_MESSAGE,
  MALFORMED_MESSAGE,
  REPLAY_CHECKPOINT_TICKS,
  REPLAY_FORMAT,
  REPLAY_VERSION,
  readReplayRecord,
  replayPlaybackRefusal,
} from "../../src/replay/record";
import { commandPlayer } from "../../src/domain/envelopes";
import { CURRENT_RULESET_VERSION } from "../../src/gameplay/run/ruleset-version";
import { createReplayRecorder } from "../../src/replay/recorder";
import cosmeticSlots from "../../src/gameplay/progression/cosmetics/slots.json";

const HASH = "0123456789abcdef";
/** A new player's saved progress and settings. */
const NEW_PLAYER = Object.freeze({
  metaRanks: {},
  variantDiscovery: [],
  achievementSnapshot: [],
  restoredTrail: false,
  cinematics: "full" as const,
  playedChapters: [],
});

/** A look with `count` cosmetics, one per made-up slot. */
const lookWith = (count: number): Record<string, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`slot_${String(index)}`, `item_${String(index)}`]));

function validRecord() {
  const recorder = createReplayRecorder({
    ruleset: "rules",
    build: { version: "0.1.0", revision: "abc", target: "test" },
    seed: 12345,
    start: { mode: "endless", difficulty: "easy", weapon: "sword", ...NEW_PLAYER },
    look: { playerName: "Player", cosmetics: {}, music: null, recordedAt: "2026-11-21" },
  });
  // Scene frames: one before the first tick, and one after tick 10 with confirm held.
  recorder.frame(0, 1 / 60, { key: false, touch: false, pad: false, click: false });
  for (let tick = 1; tick <= REPLAY_CHECKPOINT_TICKS * 2 + 5; tick += 1) {
    recorder.step(
      tick,
      tick === 3 ? [{ kind: "command", id: 1, tick, command: { type: "jump", phase: "pressed" } }] : [],
      () => HASH,
    );
    if (tick === 10) recorder.frame(10, 1 / 60, { key: true, touch: false, pad: false, click: false });
  }
  recorder.observe({ kind: "death", tick: 40, actorId: "e1", cause: "combat" });
  recorder.observe({ kind: "wave", tick: 2, wave: 1, event: "start" });
  return recorder.finish({ tick: REPLAY_CHECKPOINT_TICKS * 2 + 5, hash: HASH, run: { score: 10, wave: 1, time: 2 } });
}

describe("the replay record", () => {
  it("round-trips a recorded run through JSON unchanged", () => {
    const record = validRecord();
    expect(record).toMatchObject({ format: REPLAY_FORMAT, version: REPLAY_VERSION });
    expect(record.run.checkpoints.map((checkpoint) => checkpoint.tick)).toEqual([120, 240]);
    expect(record.run.frames.map((frame) => [frame.tick, frame.confirm.key])).toEqual([
      [0, false],
      [10, true],
    ]);
    expect(record.summary).toEqual({
      score: 10,
      wave: 1,
      time: 2,
      kills: 1,
      marks: [{ tick: 2, kind: "wave", value: 1 }],
    });
    expect(readReplayRecord(JSON.parse(JSON.stringify(record)))).toEqual({ ok: true, record });
  });

  it("reads a version 3 record as player 0's actions, and a version 4 action names a player the run started with", () => {
    const record = validRecord();
    const earlier: unknown = { ...(JSON.parse(JSON.stringify(record)) as object), version: 3 };
    expect(readReplayRecord(earlier)).toEqual({ ok: true, record });
    const [first] = record.run.actions;
    if (first === undefined) throw new Error("fixture needs an action");
    const second = { ...first, id: 2, player: 1 };
    const start = { ...record.run.start, otherPlayers: [{ weapon: "sword" }] };
    const coop = {
      ...record,
      run: { ...record.run, ruleset: CURRENT_RULESET_VERSION, start, actions: [first, second] },
    };
    const read = readReplayRecord(JSON.parse(JSON.stringify(coop)));
    expect(read.ok && read.record.run.actions.map(commandPlayer)).toEqual([0, 1]);
    expect(read.ok && read.record.run.start.otherPlayers).toEqual([{ weapon: "sword" }]);
    const refused = (run: object, path: string): void => {
      expect(readReplayRecord(JSON.parse(JSON.stringify({ ...coop, run: { ...coop.run, ...run } })))).toMatchObject({
        ok: false,
        detail: expect.stringContaining(path) as unknown,
      });
    };
    // An action names only a player the run started with; solo leaves the list out rather than empty.
    refused({ start: record.run.start }, "run.actions[1].player");
    refused({ start: { ...start, otherPlayers: [] } }, "run.start.otherPlayers");
    refused({ start: { ...start, otherPlayers: [{ weapon: "spoon" }] } }, "run.start.otherPlayers[0].weapon");
    // This build plays two players; it reads a record with more but refuses to play it.
    expect(read.ok && replayPlaybackRefusal(read.record.run)).toBeNull();
    const crowd = {
      ...coop.run,
      start: { ...start, otherPlayers: [{ weapon: "sword" as const }, { weapon: "hammer" as const }] },
    };
    expect(replayPlaybackRefusal(crowd)).toBe("This replay has more players than this version of Tear plays.");
    expect(replayPlaybackRefusal({ ...record.run, ruleset: CURRENT_RULESET_VERSION })).toBeNull();
    // Player 0 has one spelling: no `player` at all.
    const spelled = { ...record, run: { ...record.run, actions: [{ ...first, player: 0 }] } };
    expect(readReplayRecord(JSON.parse(JSON.stringify(spelled)))).toMatchObject({
      ok: false,
      detail: expect.stringContaining("run.actions[0].player") as unknown,
    });
  });

  it("refuses earlier formats as an earlier version, without throwing", () => {
    for (const old of [
      { format: "tearghost-capsule", schemaVersion: 2 },
      { format: "tearghost-linked-archive" },
      { format: REPLAY_FORMAT, schemaVersion: 2, run: {} },
      { format: REPLAY_FORMAT, version: 2 },
    ])
      expect(readReplayRecord(old)).toMatchObject({
        ok: false,
        reason: "earlier-version",
        message: EARLIER_VERSION_MESSAGE,
      });
  });

  it("refuses damaged data with one plain message, without throwing", () => {
    const record = validRecord();
    const damaged: unknown[] = [
      null,
      "tear-replay",
      [],
      {},
      { ...record, run: undefined },
      { ...record, run: { ...record.run, seed: "" } },
      { ...record, run: { ...record.run, seed: "12345" } },
      { ...record, run: { ...record.run, seed: 0 } },
      { ...record, run: { ...record.run, seed: 2 ** 32 } },
      { ...record, run: { ...record.run, seed: 1.5 } },
      { ...record, run: { ...record.run, start: { ...record.run.start, mode: "tutorial" } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, mode: "playground" } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, metaRanks: { tough: -1 } } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, variantDiscovery: [1] } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, restoredTrail: "yes" } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, cinematics: "loud" } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, playedChapters: [2, 1] } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, achievementSnapshot: undefined } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, weapon: "spoon" } } },
      { ...record, run: { ...record.run, start: { ...record.run.start, mode: "waves" } } },
      { ...record, run: { ...record.run, checkpoints: record.run.checkpoints.slice(1) } },
      { ...record, run: { ...record.run, result: { ...record.run.result, hash: "not-a-hash" } } },
      { ...record, run: { ...record.run, result: { ...record.run.result, outcome: "draw" } } },
      {
        ...record,
        run: {
          ...record.run,
          actions: [{ kind: "command", id: 1, tick: 9_999, command: { type: "jump", phase: "pressed" } }],
        },
      },
      {
        ...record,
        run: { ...record.run, actions: [{ kind: "command", id: 1, tick: 3, command: { type: "teleport" } }] },
      },
      {
        ...record,
        run: {
          ...record.run,
          actions: [
            { kind: "command", id: 2, tick: 3, command: { type: "jump", phase: "pressed" } },
            { kind: "command", id: 1, tick: 4, command: { type: "jump", phase: "released" } },
          ],
        },
      },
      { ...record, run: { ...record.run, frames: undefined } },
      {
        ...record,
        run: {
          ...record.run,
          frames: [{ tick: 10, seconds: 0.5, confirm: { key: false, touch: false, pad: false, click: false } }],
        },
      },
      {
        ...record,
        run: {
          ...record.run,
          frames: [{ tick: 10, seconds: -1, confirm: { key: false, touch: false, pad: false, click: false } }],
        },
      },
      {
        ...record,
        run: {
          ...record.run,
          frames: [{ tick: 245, seconds: 0.01, confirm: { key: false, touch: false, pad: false, click: false } }],
        },
      },
      { ...record, run: { ...record.run, frames: [{ tick: 10, seconds: 0.01, confirm: { key: true } }] } },
      {
        ...record,
        run: {
          ...record.run,
          frames: [
            {
              tick: 10,
              seconds: 0.01,
              confirm: { ...{ key: false, touch: false, pad: false, click: false }, mouse: true },
            },
          ],
        },
      },
      { ...record, run: { ...record.run, frames: [...record.run.frames].reverse() } },
      { ...record, summary: { ...record.summary, kills: -1 } },
      { ...record, look: { ...record.look, playerName: "x".repeat(65) } },
      // More cosmetics than there are Shards slots.
      { ...record, look: { ...record.look, cosmetics: lookWith(cosmeticSlots.length + 1) } },
    ];
    for (const [index, value] of damaged.entries())
      expect(readReplayRecord(value), `damaged case ${String(index)}`).toMatchObject({
        ok: false,
        reason: "malformed",
        message: MALFORMED_MESSAGE,
      });
  });

  it("admits one cosmetic per Shards slot in the look, ids it does not know included", () => {
    const record = validRecord();
    const full = { ...record, look: { ...record.look, cosmetics: lookWith(cosmeticSlots.length) } };
    expect(readReplayRecord(full)).toMatchObject({ ok: true, record: { look: { cosmetics: full.look.cosmetics } } });
  });

  it("admits a Boss Test run on a released boss and refuses one on an engineering-only boss", () => {
    const record = validRecord();
    const onBoss = (boss: string) => ({
      ...record,
      run: { ...record.run, start: { ...record.run.start, mode: "bossonly", boss } },
    });
    expect(readReplayRecord(onBoss("warden"))).toMatchObject({ ok: true });
    expect(readReplayRecord(onBoss("rootbound-rebuild"))).toMatchObject({
      ok: false,
      reason: "malformed",
      message: MALFORMED_MESSAGE,
    });
  });

  it("refuses to record actions out of tick or number order", () => {
    const recorder = createReplayRecorder({
      ruleset: "rules",
      build: { version: "0.1.0", revision: "abc", target: "test" },
      seed: 12345,
      start: { mode: "endless", difficulty: "easy", weapon: "sword", ...NEW_PLAYER },
      look: { playerName: "Player", cosmetics: {}, music: null, recordedAt: "2026-11-21" },
    });
    expect(() => {
      recorder.step(2, [], () => HASH);
    }).toThrow(RangeError);
    recorder.step(1, [{ kind: "command", id: 4, tick: 1, command: { type: "jump", phase: "pressed" } }], () => HASH);
    expect(() => {
      recorder.step(2, [{ kind: "command", id: 4, tick: 2, command: { type: "jump", phase: "released" } }], () => HASH);
    }).toThrow(RangeError);
    // A scene frame belongs after the last stepped tick.
    expect(() => {
      recorder.frame(0, 1 / 60, { key: false, touch: false, pad: false, click: false });
    }).toThrow(RangeError);
  });
});

/** One record format: only src/replay/record.ts names the `tear-replay` format. A new file that names a replay format fails here. */
describe("one replay format", () => {
  /** The tracked src TypeScript files other than record.ts that hold `pattern`, by one native git grep. */
  const naming = (pattern: string): string[] => {
    try {
      return execFileSync("git", ["grep", "-l", "-E", pattern, "--", ":(glob)src/**/*.ts"], { encoding: "utf8" })
        .split("\n")
        .filter((path) => path !== "" && path !== "src/replay/record.ts");
    } catch (error) {
      // git grep exits 1 when nothing matches; anything else is a real failure.
      if ((error as { status?: number }).status === 1) return [];
      throw error;
    }
  };

  it("is named only by src/replay/record.ts", () => {
    expect(naming("[\"'`]tear-replay[\"'`]")).toEqual([]);
  });

  it("leaves no Ghost V3 format name in the source", () => {
    expect(naming("[\"'`]tearghost-[a-z-]+[\"'`]")).toEqual([]);
  });
});
