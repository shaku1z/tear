/**
 * RACE (replay PR 9): a kept record re-simulated beside a live run. The figure at a live tick is the raced
 * run's player and blade at that tick; it leaves when the raced run ends or its world fails; a race starts from
 * the record's own choices and marks its run unranked with the record's totals; RETRY races the same record.
 */
import { describe, expect, it, vi } from "vitest";

import * as engineModule from "../../src/app/world/detached/replay-composition";
import { raceRecord, startRecordWorld } from "../../src/app/replay/record-world";
import { createLiveRace } from "../../src/app/replay/race-composition";
import { createRace, raceRefusal } from "../../src/replay/race";
import { replayStartChoices } from "../../src/replay/record";
import { createReplayInputCursor } from "../../src/replay/verify";
import type { RunRace } from "../../src/gameplay/run/session";
import { SPECS } from "../support/hash-stream-corpus";
import { recordCorpusStream } from "../support/replay-corpus-record";

const spec = SPECS[0];
if (spec === undefined) throw new Error("no corpus stream");
const record = recordCorpusStream(spec);

/** The raced run's player where a world stepped on its own puts it after `ticks` ticks. */
function playerAfter(ticks: number): Readonly<{ x: number; y: number }> {
  const world = startRecordWorld(engineModule, record.run, () => undefined);
  const next = createReplayInputCursor(record.run);
  for (let tick = 1; tick <= ticks; tick += 1) {
    const { actions, frames } = next();
    world.step(actions, frames);
  }
  const figure = world.figure();
  world.dispose();
  if (figure === undefined) throw new Error("the world holds no player");
  return { x: figure.player.x, y: figure.player.y };
}

describe("the raced run's figure", () => {
  it("is the raced run's player at the live run's tick, and leaves after its last tick", () => {
    const race = raceRecord(record, engineModule, {});
    const at = Math.min(240, record.run.result.tick);
    // A live run's ticks arrive a few at a time, as frames draw.
    for (let tick = 0; tick < at; tick += 3) race.figureAt(tick);
    const figure = race.figureAt(at);
    expect(figure).toBeDefined();
    expect({ x: figure?.player.x, y: figure?.player.y }).toEqual(playerAfter(at));
    expect(figure?.blade).toBeDefined();
    // A tick before the last one asked for shows the figure where it is; the race never goes back.
    expect(race.figureAt(at - 10)?.player.x).toBe(figure?.player.x);
    expect(race.figureAt(record.run.result.tick + 1)).toBeUndefined();
    expect(race.figureAt(at)).toBeUndefined();
    expect(race.against).toEqual({
      score: record.summary.score,
      wave: record.summary.wave,
      time: record.summary.time,
    });
  });

  it("leaves, and the live run goes on, when the raced world fails", () => {
    const failed = vi.fn();
    const race = createRace(
      record,
      () => ({
        step: () => {
          throw new Error("raced world broke");
        },
        checkpoint: () => ({ tick: 0, semanticHash: "" }),
        frame: () => "figure",
        dispose: () => undefined,
      }),
      failed,
    );
    expect(race.figureAt(0)).toBe("figure");
    expect(race.figureAt(1)).toBeUndefined();
    expect(failed).toHaveBeenCalledOnce();
    expect(race.figureAt(2)).toBeUndefined();
  });

  it("is refused for a co-op record", () => {
    const coop = {
      run: { ...record.run, start: { ...record.run.start, otherPlayers: [{ weapon: "sword" as const }] } },
    };
    expect(raceRefusal(record)).toBeNull();
    expect(raceRefusal(coop)).toBe("A co-op replay cannot be raced yet.");
    expect(() => createRace({ ...coop, summary: record.summary }, () => never())).toThrow(/co-op/u);
  });
});

describe("a live race", () => {
  it("starts from the record's choices, marks its run with the record's totals, and RETRY races again", () => {
    let run = null as { race?: RunRace } | null;
    const race = createLiveRace(() => run, {});
    expect(race.active()).toBe(false);
    expect(race.start()).toBeUndefined();
    const seen: unknown[] = [];
    race.begin(record, engineModule, () => {
      expect(race.active()).toBe(true);
      seen.push(race.start());
      run = {};
      race.started(run);
    });
    expect(seen).toEqual([replayStartChoices(record.run)]);
    // Only the start in progress reads the record's choices.
    expect(race.start()).toBeUndefined();
    expect(run).toEqual({
      race: { score: record.summary.score, wave: record.summary.wave, time: record.summary.time },
    });
    expect(race.active()).toBe(true);
    expect(race.figure(1)).toBeDefined();

    // RETRY of a race is the same race again.
    const raced = run ?? {};
    race.restart(raced, () => {
      expect(race.start()).toEqual(replayStartChoices(record.run));
      run = {};
      race.started(run);
    });
    expect(run).toHaveProperty("race");

    // Any other start ends the race: no figure, no mark.
    race.restart({}, () => {
      expect(race.start()).toBeUndefined();
      run = {};
      race.started(run);
    });
    expect(run).toEqual({});
    expect(race.active()).toBe(false);
    expect(race.figure(1)).toBeUndefined();
  });
});

function never(): never {
  throw new Error("a co-op record never starts a world");
}
