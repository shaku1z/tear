/**
 * Two players in one world (MULTIPLAYER_PLAN.md step 2, PR 3b): a scripted two-player Endless run in the
 * detached production world, recorded, written as JSON, read back and verified from its seed. Each player's
 * actions reach that player only: the same run with the second player's actions taken away, or given to
 * the first player, no longer verifies.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import * as engineModule from "../../src/app/world/detached/replay-composition";
import { createDetachedReplayWorld } from "../../src/app/replay/detached-replay-world";
import { watchRecord } from "../../src/app/replay/record-world";
import { CONFIG } from "../../src/config/game-config";
import { INPUT_AXIS_SCALE } from "../../src/domain/input-scales";
import { CURRENT_RULESET_VERSION } from "../../src/gameplay/run/ruleset-version";
import { MAX_RUN_PLAYERS, scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";
import { WEAPON_IDS } from "../../src/gameplay/weapon-selection";
import { normalizeGameAction, type GameAction } from "../../src/input/game-action";
import {
  REPLAY_CHECKPOINT_TICKS,
  readReplayRecord,
  type ReplayAction,
  type ReplayRecord,
  type ReplayStart,
} from "../../src/replay/record";
import { createReplayRecorder } from "../../src/replay/recorder";
import { verifyReplay } from "../../src/replay/verify";

const TICKS = REPLAY_CHECKPOINT_TICKS * 3 + 17;
const SEED = scenarioRunSeed("coop-endless-replay");
const START: ReplayStart = {
  mode: "endless",
  difficulty: "easy",
  weapon: "sword",
  metaRanks: {},
  variantDiscovery: [],
  achievementSnapshot: [],
  restoredTrail: false,
  otherPlayers: [{ weapon: "hammer" }],
};
const BUILD = Object.freeze({ version: "0.1.0", revision: "coop", target: "test" });
const LOOK = Object.freeze({ playerName: "Player", cosmetics: {}, music: null, recordedAt: "2026-12-04T00:00:00Z" });

/** Player 0 runs right and swings in long holds; player 1 runs left, jumps and swings on its own beat. */
function script(tick: number): readonly Readonly<{ player: number; action: GameAction }>[] {
  const actions: { player: number; action: GameAction }[] = [];
  if (tick === 1) {
    actions.push({ player: 0, action: { type: "move", x: INPUT_AXIS_SCALE, y: 0 } });
    actions.push({ player: 1, action: { type: "move", x: -INPUT_AXIS_SCALE, y: 0 } });
  }
  if (tick % 60 === 1) actions.push({ player: 0, action: { type: "weapon", intent: "primary", phase: "pressed" } });
  if (tick % 60 === 31) actions.push({ player: 0, action: { type: "weapon", intent: "primary", phase: "released" } });
  if (tick % 45 === 10) actions.push({ player: 1, action: { type: "jump", phase: "pressed" } });
  if (tick % 45 === 14) actions.push({ player: 1, action: { type: "jump", phase: "released" } });
  if (tick % 50 === 20) actions.push({ player: 1, action: { type: "weapon", intent: "primary", phase: "pressed" } });
  if (tick % 50 === 40) actions.push({ player: 1, action: { type: "weapon", intent: "primary", phase: "released" } });
  return actions;
}

function recordCoopRun(start = START, departed?: number): ReplayRecord {
  const world = createDetachedReplayWorld();
  const recorder = createReplayRecorder({
    ruleset: CURRENT_RULESET_VERSION,
    build: BUILD,
    seed: SEED,
    start,
    look: LOOK,
  });
  const run = world.start({ seed: SEED, start }, recorder.observe);
  let id = 0;
  let hash = (): string => "";
  try {
    for (let tick = 1; tick <= TICKS; tick += 1) {
      const source =
        departed !== undefined && tick === 61
          ? [{ player: departed, action: { type: "player-left" } } satisfies { player: number; action: GameAction }]
          : script(tick).filter(({ player }) => tick <= 61 || player !== departed);
      const actions = source.map(({ player, action }): ReplayAction => {
        const normalized = normalizeGameAction(action);
        if (!normalized.ok) throw new TypeError(normalized.reason);
        id += 1;
        return Object.freeze({
          kind: "command",
          id,
          tick,
          command: normalized.action,
          ...(player === 0 ? {} : { player }),
        });
      });
      const stepped = run.step(actions, []);
      expect(stepped.terminated).toBe(false);
      hash = stepped.hash;
      recorder.step(tick, actions, stepped.hash);
    }
    return recorder.finish({ tick: TICKS, hash: hash(), run: run.run() });
  } finally {
    run.dispose();
  }
}

function readBack(record: ReplayRecord): ReplayRecord {
  const read = readReplayRecord(JSON.parse(JSON.stringify(record)));
  if (!read.ok) throw new Error(`${read.reason}: ${read.detail}`);
  return read.record;
}

const withActions = (record: ReplayRecord, actions: readonly ReplayAction[]): ReplayRecord => ({
  ...record,
  run: { ...record.run, actions },
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a two-player Endless run", () => {
  it.each(WEAPON_IDS.flatMap((first) => WEAPON_IDS.map((second) => ({ first, second }))))(
    "replays $first and $second exactly from the record",
    ({ first, second }) => {
      expect(CONFIG.players).toHaveLength(MAX_RUN_PLAYERS);
      const record = readBack(recordCoopRun({ ...START, weapon: first, otherPlayers: [{ weapon: second }] }));
      expect(record.run.start.weapon).toBe(first);
      expect(record.run.start.otherPlayers).toEqual([{ weapon: second }]);
      expect(record.run.checkpoints).toHaveLength(3);
      expect(record.run.actions.some((action) => action.player === 1)).toBe(true);
      expect(verifyReplay(record, createDetachedReplayWorld())).toEqual({ status: "verified", tick: TICKS });
    },
  );

  it.each([0, 1])("replays the survivor after seat %i leaves", (departed) => {
    const record = readBack(recordCoopRun(START, departed));
    expect(record.run.actions.some(({ command }) => command.type === "player-left")).toBe(true);
    expect(verifyReplay(record, createDetachedReplayWorld())).toEqual({ status: "verified", tick: TICKS });
  });

  it("starts each player with their own shop ranks, and the record keeps them", () => {
    const start: ReplayStart = {
      ...START,
      metaRanks: { tough: 1 },
      otherPlayers: [{ weapon: "hammer", metaRanks: { tough: 3 }, restoredTrail: true }],
    };
    const record = readBack(recordCoopRun(start));
    expect(record.run.start.otherPlayers).toEqual(start.otherPlayers);
    const world = createDetachedReplayWorld();
    expect(verifyReplay(record, world)).toEqual({ status: "verified", tick: TICKS });
    const restarted = (metaRanks: ReplayStart["metaRanks"], other: NonNullable<ReplayStart["otherPlayers"]>[number]) =>
      verifyReplay({ ...record, run: { ...record.run, start: { ...start, metaRanks, otherPlayers: [other] } } }, world);
    // The teammate's ranks reach the teammate: left out (a local second player's baseline), or traded with the
    // first player's, the run is another run.
    expect(restarted({ tough: 1 }, { weapon: "hammer" })).toMatchObject({ status: "differs" });
    expect(restarted({ tough: 3 }, { weapon: "hammer", metaRanks: { tough: 1 } })).toMatchObject({ status: "differs" });
  });

  it("gives each player's actions to that player only", () => {
    const record = recordCoopRun();
    const world = createDetachedReplayWorld();
    const first = record.run.actions.filter((action) => action.player === undefined);
    // Taken away, the second player stands still.
    expect(verifyReplay(withActions(record, first), world)).toMatchObject({ status: "differs" });
    // Given to the first player, both of the second player's moves land on the first.
    const moved = record.run.actions.map(({ kind, id, tick, command }) => ({ kind, id, tick, command }));
    expect(verifyReplay(withActions(record, moved), world)).toMatchObject({ status: "differs" });
  });

  it("watches from its seed: a world of two players keeps no checkpoint", () => {
    const record = recordCoopRun();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const watch = watchRecord(record, engineModule, {}, { every: REPLAY_CHECKPOINT_TICKS, limit: 64 });
    expect(watch.seek(record.run.result.tick).hash).toBe(record.run.result.hash);
    expect(watch.cached().ticks).toEqual([]);
    expect(warn).toHaveBeenCalledWith("replay seek cache off: no checkpoint: this world holds more than one player");
  });
});
