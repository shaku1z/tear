import { SeededRandom, type RandomSnapshot, type RandomSource } from "../domain/random";

export const RUN_RANDOM_STREAM_NAMES = Object.freeze([
  "legacy",
  "combat",
  "enemy-ai",
  "spawn",
  "draft",
  "draft-player-2",
  "boss",
  "world",
  "cosmetic",
] as const);
export type RunRandomStreamName = (typeof RUN_RANDOM_STREAM_NAMES)[number];

/**
 * The stream a player's wave rewards roll from: each player their own, so one player's picks and rerolls never
 * change what the other is offered, in whichever order two devices apply them. The first player's is the run's
 * `draft` stream, so one player's run is as it was.
 */
export function draftStreamOf(slot: number): RunRandomStreamName {
  if (slot === 0) return "draft";
  if (slot === 1) return "draft-player-2";
  throw new RangeError(`no draft stream for player slot ${String(slot)}`);
}
/**
 * Every stream's state. The second player's draft stream is left out until it is first drawn from, so a run that
 * never uses it (one player's) keeps the snapshot it had before the stream existed, and such a snapshot restores
 * the stream to its start.
 */
export type RunRandomStreamsSnapshot = Readonly<
  Record<Exclude<RunRandomStreamName, "draft-player-2">, RandomSnapshot> & { "draft-player-2"?: RandomSnapshot }
>;

/**
 * Owns independent deterministic streams. New systems should request the
 * narrowest stream instead of consuming the legacy compatibility stream.
 */
export class RunRandomStreams {
  #seed: number | string = 1;
  #streams = this.#createStreams(this.#seed);

  reset(seed: number | string): void {
    this.#seed = seed;
    this.#streams.legacy.reseed(seed);
    this.#streams.combat.reseed(`${String(seed)}::combat`);
    this.#streams["enemy-ai"].reseed(`${String(seed)}::enemy-ai`);
    this.#streams.spawn.reseed(`${String(seed)}::spawn`);
    this.#streams.draft.reseed(`${String(seed)}::draft`);
    this.#reseedSecondDraft();
    this.#streams.boss.reseed(`${String(seed)}::boss`);
    this.#streams.world.reseed(`${String(seed)}::world`);
    this.#streams.cosmetic.reseed(`${String(seed)}::cosmetic`);
  }

  stream(name: RunRandomStreamName): RandomSource {
    return this.#streams[name];
  }

  snapshot(): RunRandomStreamsSnapshot {
    const entries = RUN_RANDOM_STREAM_NAMES.map((name) => [name, this.#streams[name].snapshot()] as const);
    return Object.freeze(
      Object.fromEntries(
        entries.filter(([name, state]) => name !== "draft-player-2" || (state.cursor ?? 0) > 0),
      ) as RunRandomStreamsSnapshot,
    );
  }

  restore(snapshot: RunRandomStreamsSnapshot): void {
    for (const name of RUN_RANDOM_STREAM_NAMES) {
      const state = snapshot[name];
      if (state) this.#streams[name].restore(state);
    }
    if (!snapshot["draft-player-2"]) this.#reseedSecondDraft();
  }

  /** The second player's draft stream starts from the first's seed, which every snapshot holds. */
  #reseedSecondDraft(): void {
    this.#streams["draft-player-2"].reseed(`${String(this.#streams.draft.snapshot().seed)}::player-2`);
  }

  #createStreams(seed: number | string): Record<RunRandomStreamName, SeededRandom> {
    return {
      // Preserve the historical sequence for systems not yet stream-injected.
      legacy: new SeededRandom(seed),
      combat: new SeededRandom(`${String(seed)}::combat`),
      "enemy-ai": new SeededRandom(`${String(seed)}::enemy-ai`),
      spawn: new SeededRandom(`${String(seed)}::spawn`),
      draft: new SeededRandom(`${String(seed)}::draft`),
      "draft-player-2": new SeededRandom(
        `${String(new SeededRandom(`${String(seed)}::draft`).snapshot().seed)}::player-2`,
      ),
      boss: new SeededRandom(`${String(seed)}::boss`),
      world: new SeededRandom(`${String(seed)}::world`),
      cosmetic: new SeededRandom(`${String(seed)}::cosmetic`),
    };
  }
}

/**
 * Phase-5 compatibility service for legacy systems not yet constructor-injected.
 * The composition root resets it exactly once per run; extracted systems receive
 * the RandomSource interface directly.
 */
class RunRandomService implements RandomSource {
  readonly #streams: RunRandomStreams;

  constructor(streams: RunRandomStreams) {
    this.#streams = streams;
  }

  reset(seed: number | string): void {
    this.#streams.reset(seed);
  }

  next(): number {
    return this.#streams.stream("legacy").next();
  }

  snapshot(): RandomSnapshot {
    return this.#streams.snapshot().legacy;
  }
}

export type { RunRandomService };

/** One world's named random streams plus its legacy single-stream view. */
export interface RunRandom {
  readonly streams: RunRandomStreams;
  readonly service: RunRandomService;
}

/**
 * Creates one world's random state. There is deliberately no module-level
 * instance: a second world must not inherit the live world's stream cursors.
 */
export function createRunRandom(): RunRandom {
  const streams = new RunRandomStreams();
  return Object.freeze({ streams, service: new RunRandomService(streams) });
}
