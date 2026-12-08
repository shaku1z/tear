import type { RunRace } from "../gameplay/run/session";
import type { ReplayRecord } from "./record";
import { createWatch, type WatchCheckpoint, type WatchWorld } from "./watch";

/**
 * A recorded run raced alongside a live one (replay PR 9, on the record's own seed only). The live run starts
 * from the record's seed and start choices, so both runs begin in the same world. Watch re-simulates the
 * raced run beside it, one tick for each tick the live run has simulated, and its frame is the figure the
 * live world draws: what the raced run's player was doing at that tick. Nothing of the raced run reaches the
 * live world, and the live run never waits for it.
 */
export interface Race<Figure> {
  /** The raced run's totals, for the results line. */
  readonly against: RunRace;
  /**
   * The raced run's figure at the live run's tick, or undefined once the raced run has ended (or its world
   * failed; the race then goes on without it). A tick before the last one asked for shows the last figure.
   */
  readonly figureAt: (tick: number) => Figure | undefined;
  readonly dispose: () => void;
}

/** Why a record cannot be raced, or null. A co-op race waits for multiplayer, so only a solo run is raced. */
export function raceRefusal(record: Pick<ReplayRecord, "run">): string | null {
  return record.run.start.otherPlayers === undefined || record.run.start.otherPlayers.length === 0
    ? null
    : "A co-op replay cannot be raced yet.";
}

/** Races `record`: `start` builds the raced run's world from its seed, and the world's frame is its figure. */
export function createRace<Figure>(
  record: Pick<ReplayRecord, "run" | "summary">,
  start: () => WatchWorld<WatchCheckpoint, Figure>,
  failed: (error: unknown) => void = () => undefined,
): Race<Figure> {
  const refusal = raceRefusal(record);
  if (refusal !== null) throw new RangeError(refusal);
  const watch = createWatch<WatchCheckpoint, WatchWorld<WatchCheckpoint, Figure>>({
    run: record.run,
    chapters: [],
    // The race only steps forward, a tick at a time, so a seek cache would only cost time in play.
    cache: null,
    start: () => start(),
  });
  let ended = false;
  const end = (): void => {
    ended = true;
    watch.dispose();
  };
  const { score, wave, time } = record.summary;
  return Object.freeze<Race<Figure>>({
    against: Object.freeze({ score, wave, time }),
    figureAt: (tick) => {
      if (ended) return undefined;
      if (tick > watch.lastTick) {
        end();
        return undefined;
      }
      try {
        if (tick > watch.state().tick) watch.seek(tick);
        return watch.world().frame();
      } catch (error) {
        failed(error);
        end();
        return undefined;
      }
    },
    dispose: () => {
      if (!ended) end();
    },
  });
}
