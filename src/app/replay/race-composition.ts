import { replayStartChoices, type ReplayRecord } from "../../replay/record";
import type { Race } from "../../replay/race";
import type { RunStartChoices } from "../../gameplay/run/run-start-choices";
import type { RunRace } from "../../gameplay/run/session";
import { raceRecord, type RaceFigure, type RecordWorldEngine, type RecordWorldPresentation } from "./record-world";

/** The run a race marks: the live run's `race` field. */
interface RaceRun {
  race?: RunRace;
}

/**
 * RACE on the replay screen (replay PR 9). A race is a live run started from a kept record's own seed and
 * start choices, with the record's run re-simulated beside it and drawn as a figure. The run is unranked: its
 * `race` field holds the raced run's totals, and every rule that ranks, pays or saves progress skips a run
 * that has one (coins, achievements, leaderboards, best scores, practice encounters, first-run music).
 */
export interface LiveRace {
  /** Starts a live run that races `record`: `start` starts the run, which reads `start()` below. */
  readonly begin: (record: ReplayRecord, engine: RecordWorldEngine, start: () => void) => void;
  /** Starts a run again (RETRY): a race against the same record when `run` is a race, else an ordinary run. */
  readonly restart: (run: RaceRun, start: () => void) => void;
  /** The start choices of a race starting now: the raced record's. Undefined for any other start. */
  readonly start: () => RunStartChoices | undefined;
  /** A run has started: a race starting now marks it and gets its figure; any other run ends the last race. */
  readonly started: (run: RaceRun) => void;
  /** Whether a race is starting or the run in play is one. */
  readonly active: () => boolean;
  /** The raced run's figure at the live run's tick, while the run in play is a race. */
  readonly figure: (tick: number) => RaceFigure | undefined;
}

interface Raced {
  readonly record: ReplayRecord;
  readonly engine: RecordWorldEngine;
}

/** `presentation` gives the raced world the game's entity renderers (createFigurePresentation). */
export function createLiveRace(
  run: () => RaceRun | null,
  presentation: Omit<RecordWorldPresentation, "renderView">,
): LiveRace {
  /** The record a start in progress races; set only while `begin` runs its start. */
  let starting: Raced | undefined;
  /** The race the run in play runs, with its raced run's world. */
  let current: (Raced & { readonly race: Race<RaceFigure> }) | undefined;
  const begin = (record: ReplayRecord, engine: RecordWorldEngine, start: () => void): void => {
    if (starting !== undefined) throw new Error("A race start is already in progress");
    starting = Object.freeze({ record, engine });
    try {
      start();
    } finally {
      starting = undefined;
    }
  };
  return Object.freeze<LiveRace>({
    begin,
    restart: (raced, start) => {
      if (raced.race !== undefined && current !== undefined) begin(current.record, current.engine, start);
      else start();
    },
    start: () => (starting === undefined ? undefined : replayStartChoices(starting.record.run)),
    started: (started) => {
      current?.race.dispose();
      current = undefined;
      if (starting === undefined) return;
      const race = raceRecord(starting.record, starting.engine, presentation, (error) => {
        console.warn(`race: the raced run stopped: ${error instanceof Error ? error.message : String(error)}`);
      });
      current = Object.freeze({ ...starting, race });
      started.race = race.against;
    },
    active: () => starting !== undefined || run()?.race !== undefined,
    figure: (tick) => (run()?.race === undefined ? undefined : current?.race.figureAt(tick)),
  });
}
