/**
 * The one replay record: what a replay contains, its format id and version, and the check that turns
 * untrusted data into a record. Every other module (recorder, verify, store, share, watch, race, the
 * cloud summary and the list rows) takes the types from here. A unit test fails when another `src`
 * module declares a replay format id or version (tests/unit/replay-record.test.ts).
 *
 * A record is a seed, the run's start choices and its semantic actions at ticks, with a state hash
 * every REPLAY_CHECKPOINT_TICKS and at the end. It holds no keyframes or random tracks: the detached
 * world re-simulates the run, and keyframes for seeking are a cache kept beside a record. It holds one
 * frame clock, as a named exception: `frames` (see ReplayFrame).
 *
 * Live play and the detached world start a run the same way: one run start (src/app/run/run-start-world.ts)
 * from the same start choices, the record's `seed` and `start`. Reward picks and rerolls are actions
 * (`rewardDecisionAction` in src/app/world/detached/action-routing.ts), and a held screen holds both.
 *
 * Tutorial and Playground runs are never recorded (they earn nothing and are practice), so a record of
 * one is refused.
 */
import { isRecord } from "../domain/records";
import { hasMonotonicEnvelopes, type CommandEnvelope } from "../domain/envelopes";
import { isBossDefinitionId, isEngineeringOnlyBoss } from "../gameplay/run/boss-definitions";
import { DIFFICULTY_IDS, type DifficultyId } from "../gameplay/run/difficulty-catalog";
import { MODE_IDS } from "../gameplay/run/mode-catalog";
import { rulesetRefusal } from "../gameplay/run/ruleset-version";
import type { RunMode } from "../gameplay/run/session";
import type { SceneConfirm } from "../gameplay/runtime/cinematic-director";
import type { TearGameplayEvent } from "../gameplay/runtime/gameplay-events";
import { isWeaponId, type WeaponId } from "../gameplay/weapon-selection";
import { normalizeGameAction, type GameAction } from "../input/game-action";
import {
  MAX_RUN_PLAYERS,
  isRunSeed,
  type OtherRunPlayer,
  type RunStartChoices,
} from "../gameplay/run/run-start-choices";
import cosmeticSlots from "../gameplay/progression/cosmetics/slots.json";

export const REPLAY_FORMAT = "tear-replay";
/**
 * Version 2 was the earlier replay packet. A record starts at 3, so a version 2 file or upload is read as a
 * replay from an earlier version. Version 4 lets an action name its player (`player`, written only for a
 * player after the first), so a build that would play every action as player 0 refuses a co-op record. A
 * version 3 record has only player 0's actions, so this build reads it unchanged.
 */
export const REPLAY_VERSION = 4;
/** The earlier record version this build still reads: every action in it is player 0's. */
const READABLE_EARLIER_VERSIONS: readonly number[] = [3];
export const REPLAY_TICKS_PER_SECOND = 120;
/** One state hash per second of simulation. */
export const REPLAY_CHECKPOINT_TICKS = REPLAY_TICKS_PER_SECOND;

/** A semantic action at the tick it was applied, numbered in the order it was applied. */
export type ReplayAction = CommandEnvelope<GameAction>;

export interface ReplayBuild {
  readonly version: string;
  readonly revision: string;
  readonly target: string;
}

/**
 * The run's start choices besides its seed: the player's picks, and the saved progress and settings the
 * start read (see RunStartChoices).
 */
export interface ReplayStart extends Omit<RunStartChoices, "runSeed" | "boss" | "mode" | "difficulty" | "weapon"> {
  readonly mode: RunMode;
  readonly difficulty: DifficultyId;
  readonly weapon: WeaponId;
  /** The boss a boss-only run fights; absent when the mode chooses. */
  readonly boss?: string;
}

/** Modes whose runs are recorded: every mode but the practice ones. */
export const RECORDED_MODE_IDS = Object.freeze(MODE_IDS.filter((mode) => mode !== "tutorial" && mode !== "playground"));

/** The start choices a record's run starts from. */
export function replayStartChoices(run: Pick<ReplayRun, "seed" | "start">): RunStartChoices {
  const { boss, ...start } = run.start;
  return Object.freeze({ ...start, boss: boss ?? "shuffle", runSeed: run.seed });
}

/** The record seed and start of a run started with these choices; null for a run that is never recorded. */
export function replayStartOf(choices: RunStartChoices): Pick<ReplayRun, "seed" | "start"> | null {
  const { runSeed, boss, mode, difficulty, weapon, ...rest } = choices;
  if (
    !RECORDED_MODE_IDS.some((id) => id === mode) ||
    !DIFFICULTY_IDS.some((id) => id === difficulty) ||
    !isWeaponId(weapon) ||
    (boss !== "shuffle" && bossRefusal(boss) !== null)
  )
    return null;
  const start: ReplayStart = {
    ...rest,
    mode,
    difficulty,
    weapon,
    ...(boss === "shuffle" ? {} : { boss }),
  };
  return Object.freeze({ seed: runSeed, start: Object.freeze(start) });
}

export interface ReplayCheckpoint {
  readonly tick: number;
  readonly hash: string;
}

export type ReplayOutcome = "victory" | "defeat" | "quit";

export interface ReplayResult {
  readonly tick: number;
  readonly hash: string;
  readonly outcome: ReplayOutcome;
}

/** The confirm presses a live frame sampled while a scene played. */
export type ReplayFrameConfirm = SceneConfirm;

/** The frame driver's cap on one application frame (RuntimeFrameDriver). */
export const REPLAY_FRAME_MAX_SECONDS = 0.1;

/**
 * The record's one frame clock, a named exception: an application frame that started while a scene (a
 * cinematic, a chapter page or a boss ritual) was active. A scene plays on frame seconds and confirm
 * presses, not on ticks, and it holds the fight, so the tick it ends on is gameplay. `tick` is the last
 * simulated tick before the frame (0 before the first); verify plays a tick's frames, in order, before
 * the tick after it. The exception ends with cinematics PR 8, when no scene holds the fight.
 */
export interface ReplayFrame {
  readonly tick: number;
  readonly seconds: number;
  readonly confirm: ReplayFrameConfirm;
}

/** What the simulation needs. Verify and the world builder read only this part. */
export interface ReplayRun {
  readonly ruleset: string;
  readonly build: ReplayBuild;
  /** The run seed: a non-zero unsigned 32-bit integer. */
  readonly seed: number;
  readonly start: ReplayStart;
  readonly actions: readonly ReplayAction[];
  readonly frames: readonly ReplayFrame[];
  readonly checkpoints: readonly ReplayCheckpoint[];
  readonly result: ReplayResult;
}

export type ReplayMarkKind = "stage" | "wave" | "boss";

/** A moment the seek bar names: a stage entered, a wave started or a boss wave started. */
export interface ReplayMark {
  readonly tick: number;
  readonly kind: ReplayMarkKind;
  readonly value: number;
}

/** What a list row and the seek bar show without re-simulating. Verify re-derives it and compares. */
export interface ReplaySummary {
  readonly score: number;
  readonly wave: number;
  /** Run time in seconds to the millisecond (`replaySummaryTime` in src/gameplay/runtime/canonical-state.ts). */
  readonly time: number;
  readonly kills: number;
  readonly marks: readonly ReplayMark[];
}

/** Presentation only: never read by the simulation and never part of a hash. */
export interface ReplayLook {
  readonly playerName: string;
  /** Shards slot id to cosmetic id; an unknown id draws the default. */
  readonly cosmetics: Readonly<Record<string, string>>;
  /** Each player after the first, in player order, with what they wear. Absent in solo and local co-op. */
  readonly otherPlayers?: readonly Readonly<{ playerName: string; cosmetics: Readonly<Record<string, string>> }>[];
  readonly music: string | null;
  /** Wall-clock date of the recording, for display only. */
  readonly recordedAt: string;
}

export interface ReplayRecord {
  readonly format: typeof REPLAY_FORMAT;
  readonly version: typeof REPLAY_VERSION;
  readonly run: ReplayRun;
  readonly summary: ReplaySummary;
  readonly look: ReplayLook;
}

export type ReplayReadResult =
  | Readonly<{ ok: true; record: ReplayRecord }>
  | Readonly<{ ok: false; reason: "earlier-version" | "malformed"; message: string; detail: string }>;

/** Shown for a replay file or upload from before this record existed. */
export const EARLIER_VERSION_MESSAGE = "This replay is from an earlier version of Tear.";
/** Shown for data that is not a replay or is damaged. */
export const MALFORMED_MESSAGE = "This replay is damaged or is not a Tear replay.";

/** Earlier recorder files and archives; this build reads them only to say they are from an earlier version. */
const EARLIER_FORMATS: readonly string[] = Object.freeze(["tearghost-capsule", "tearghost-linked-archive"]);

class RecordIssue extends Error {}

function fail(path: string, message: string): never {
  throw new RecordIssue(`${path} ${message}`);
}

function text(value: unknown, path: string, maximum = 200): string {
  if (typeof value !== "string" || value.length === 0 || value.length > maximum) fail(path, "must be a short string");
  return value;
}

function count(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) fail(path, "must be a whole number");
  return value;
}

function amount(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) fail(path, "must be a number");
  return value;
}

function stateHash(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^[0-9a-f]{16}$/u.test(value)) fail(path, "must be a 16-digit hex hash");
  return value;
}

function object(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (!isRecord(value)) fail(path, "must be an object");
  return value;
}

function list(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) fail(path, "must be a list");
  return value;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (typeof value !== "string" || !options.includes(value as T)) fail(path, `must be one of ${options.join(", ")}`);
  return value as T;
}

function runSeed(value: unknown, path: string): number {
  if (!isRunSeed(value)) fail(path, "must be a non-zero 32-bit whole number");
  return value;
}

function texts(value: unknown, path: string): readonly string[] {
  return Object.freeze(list(value, path).map((entry, index) => text(entry, `${path}[${String(index)}]`)));
}

function readRanks(value: unknown, path: string): Readonly<Record<string, number>> {
  const ranks: Record<string, number> = {};
  for (const [id, rank] of Object.entries(object(value, path))) ranks[text(id, path)] = count(rank, `${path}.${id}`);
  return Object.freeze(ranks);
}

/**
 * Why a start's boss cannot be in a record, or null when it can: the one rule the writer
 * (`replayStartOf`) and the reader (`readReplayStart`) share. Engineering-only bosses stay outside replay
 * identity (ENGINEERING_ONLY_BOSS_IDS).
 */
function bossRefusal(boss: string): string | null {
  if (!isBossDefinitionId(boss)) return "is not a boss";
  if (isEngineeringOnlyBoss(boss)) return "is an engineering-only boss";
  return null;
}

/**
 * A start written before the chapter card (cinematics PR 7) also states `cinematics` and `playedChapters`. They
 * no longer decide anything, so the reader ignores them and the writer leaves them out.
 */
export function readReplayStart(value: unknown): ReplayStart {
  const start = object(value, "run.start");
  const weapon = text(start.weapon, "run.start.weapon");
  if (!isWeaponId(weapon)) fail("run.start.weapon", "is not a weapon");
  const boss = start.boss === undefined ? undefined : text(start.boss, "run.start.boss");
  const refusal = boss === undefined ? null : bossRefusal(boss);
  if (refusal !== null) fail("run.start.boss", refusal);
  if (typeof start.restoredTrail !== "boolean") fail("run.start.restoredTrail", "must be true or false");
  return Object.freeze({
    mode: oneOf(start.mode, RECORDED_MODE_IDS, "run.start.mode"),
    difficulty: oneOf(start.difficulty, DIFFICULTY_IDS, "run.start.difficulty"),
    weapon,
    ...(boss === undefined ? {} : { boss }),
    metaRanks: readRanks(start.metaRanks, "run.start.metaRanks"),
    variantDiscovery: texts(start.variantDiscovery, "run.start.variantDiscovery"),
    achievementSnapshot: texts(start.achievementSnapshot, "run.start.achievementSnapshot"),
    restoredTrail: start.restoredTrail,
    ...(start.otherPlayers === undefined ? {} : { otherPlayers: readOtherPlayers(start.otherPlayers) }),
  });
}

/** The players after the first: absent in solo, so a solo record has one spelling. */
function readOtherPlayers(value: unknown): NonNullable<ReplayStart["otherPlayers"]> {
  const players = list(value, "run.start.otherPlayers");
  if (players.length === 0) fail("run.start.otherPlayers", "is left out in solo");
  return Object.freeze(
    players.map((entry, index) => readOtherPlayer(entry, `run.start.otherPlayers[${String(index)}]`)),
  );
}

/** One player after the first, as a record or an online teammate states them. Throws on anything else. */
export function readOtherPlayer(value: unknown, path: string): OtherRunPlayer {
  const player = object(value, path);
  const weapon = text(player.weapon, `${path}.weapon`);
  if (!isWeaponId(weapon)) fail(`${path}.weapon`, "is not a weapon");
  if (player.restoredTrail !== undefined && typeof player.restoredTrail !== "boolean")
    fail(`${path}.restoredTrail`, "must be true or false");
  return Object.freeze({
    weapon,
    ...(player.metaRanks === undefined ? {} : { metaRanks: readRanks(player.metaRanks, `${path}.metaRanks`) }),
    ...(player.restoredTrail === true ? { restoredTrail: true } : {}),
  });
}

/** `players` counts the players after the first that the run started with. */
function readActions(value: unknown, resultTick: number, players: number): readonly ReplayAction[] {
  const actions = list(value, "run.actions").map((entry, index): ReplayAction => {
    const path = `run.actions[${String(index)}]`;
    const action = object(entry, path);
    if (action.kind !== "command") fail(`${path}.kind`, "must be command");
    const normalized = normalizeGameAction(action.command);
    if (!normalized.ok) fail(`${path}.command`, normalized.reason);
    const tick = count(action.tick, `${path}.tick`);
    if (tick < 1 || tick > resultTick) fail(`${path}.tick`, "is outside the run");
    const id = count(action.id, `${path}.id`);
    if (action.player === undefined) return Object.freeze({ kind: "command", id, tick, command: normalized.action });
    // Player 0 is written by leaving `player` out, so a solo record has one spelling.
    const player = count(action.player, `${path}.player`);
    if (player < 1) fail(`${path}.player`, "is left out for player 0");
    if (player > players) fail(`${path}.player`, "names a player the run did not start with");
    return Object.freeze({ kind: "command", id, tick, player, command: normalized.action });
  });
  if (!hasMonotonicEnvelopes(actions)) fail("run.actions", "must be in tick and number order");
  return Object.freeze(actions);
}

const CONFIRM_SOURCES = Object.freeze(["key", "touch", "pad", "click"] as const);

function readFrames(value: unknown, resultTick: number): readonly ReplayFrame[] {
  const frames = list(value, "run.frames").map((entry, index): ReplayFrame => {
    const path = `run.frames[${String(index)}]`;
    const frame = object(entry, path);
    const tick = count(frame.tick, `${path}.tick`);
    if (tick >= resultTick) fail(`${path}.tick`, "must come before the last tick of the run");
    const seconds = amount(frame.seconds, `${path}.seconds`);
    if (seconds > REPLAY_FRAME_MAX_SECONDS) fail(`${path}.seconds`, "is longer than one application frame");
    const confirm = object(frame.confirm, `${path}.confirm`);
    if (
      Object.keys(confirm).length !== CONFIRM_SOURCES.length ||
      CONFIRM_SOURCES.some((source) => typeof confirm[source] !== "boolean")
    )
      fail(`${path}.confirm`, "must hold key, touch, pad and click as true or false");
    const pressed = (source: (typeof CONFIRM_SOURCES)[number]): boolean => confirm[source] === true;
    return Object.freeze({
      tick,
      seconds,
      confirm: Object.freeze({
        key: pressed("key"),
        touch: pressed("touch"),
        pad: pressed("pad"),
        click: pressed("click"),
      }),
    });
  });
  if (frames.some((frame, index) => index > 0 && frame.tick < (frames[index - 1]?.tick ?? 0)))
    fail("run.frames", "must be in tick order");
  return Object.freeze(frames);
}

function readCheckpoints(value: unknown, resultTick: number): readonly ReplayCheckpoint[] {
  const checkpoints = list(value, "run.checkpoints").map((entry, index) => {
    const path = `run.checkpoints[${String(index)}]`;
    const checkpoint = object(entry, path);
    const expected = (index + 1) * REPLAY_CHECKPOINT_TICKS;
    if (checkpoint.tick !== expected) fail(`${path}.tick`, `must be ${String(expected)}`);
    return Object.freeze({ tick: expected, hash: stateHash(checkpoint.hash, `${path}.hash`) });
  });
  if (checkpoints.length !== Math.floor(resultTick / REPLAY_CHECKPOINT_TICKS))
    fail("run.checkpoints", "must hold one hash per checkpoint tick of the run");
  return Object.freeze(checkpoints);
}

function readRun(value: unknown): ReplayRun {
  const run = object(value, "run");
  const build = object(run.build, "run.build");
  const result = object(run.result, "run.result");
  const resultTick = count(result.tick, "run.result.tick");
  if (resultTick < 1) fail("run.result.tick", "must be at least 1");
  const start = readReplayStart(run.start);
  return Object.freeze({
    ruleset: text(run.ruleset, "run.ruleset"),
    build: Object.freeze({
      version: text(build.version, "run.build.version"),
      revision: text(build.revision, "run.build.revision"),
      target: text(build.target, "run.build.target"),
    }),
    seed: runSeed(run.seed, "run.seed"),
    start,
    actions: readActions(run.actions, resultTick, start.otherPlayers?.length ?? 0),
    frames: readFrames(run.frames, resultTick),
    checkpoints: readCheckpoints(run.checkpoints, resultTick),
    result: Object.freeze({
      tick: resultTick,
      hash: stateHash(result.hash, "run.result.hash"),
      outcome: oneOf(result.outcome, ["victory", "defeat", "quit"] as const, "run.result.outcome"),
    }),
  });
}

function readSummary(value: unknown, resultTick: number): ReplaySummary {
  const summary = object(value, "summary");
  const marks = list(summary.marks, "summary.marks").map((entry, index) => {
    const path = `summary.marks[${String(index)}]`;
    const mark = object(entry, path);
    const tick = count(mark.tick, `${path}.tick`);
    if (tick > resultTick) fail(`${path}.tick`, "is outside the run");
    return Object.freeze({
      tick,
      kind: oneOf(mark.kind, ["stage", "wave", "boss"] as const, `${path}.kind`),
      value: count(mark.value, `${path}.value`),
    });
  });
  return Object.freeze({
    score: amount(summary.score, "summary.score"),
    wave: count(summary.wave, "summary.wave"),
    time: amount(summary.time, "summary.time"),
    kills: count(summary.kills, "summary.kills"),
    marks: Object.freeze(marks),
  });
}

/** What one player wears: Shards slot id to cosmetic id. Throws on anything else. */
export function readCosmetics(value: unknown, path: string): Readonly<Record<string, string>> {
  const worn = Object.entries(object(value, path));
  // One cosmetic per Shards slot at most, so a record cannot carry an unbounded look.
  if (worn.length > cosmeticSlots.length)
    fail(path, `has more than ${String(cosmeticSlots.length)} entries, one per cosmetic slot`);
  const cosmetics = worn.map(([slot, id]) => [text(slot, path, 64), text(id, `${path}.${slot}`, 64)]);
  return Object.freeze(Object.fromEntries(cosmetics) as Record<string, string>);
}

function readLook(value: unknown): ReplayLook {
  const look = object(value, "look");
  const others =
    look.otherPlayers === undefined
      ? undefined
      : list(look.otherPlayers, "look.otherPlayers").map((entry, index) => {
          const path = `look.otherPlayers[${String(index)}]`;
          const other = object(entry, path);
          return Object.freeze({
            playerName: text(other.playerName, `${path}.playerName`, 64),
            cosmetics: readCosmetics(other.cosmetics, `${path}.cosmetics`),
          });
        });
  if (others !== undefined && others.length >= MAX_RUN_PLAYERS)
    fail("look.otherPlayers", `has more than ${String(MAX_RUN_PLAYERS - 1)} entries`);
  return Object.freeze({
    playerName: text(look.playerName, "look.playerName", 64),
    cosmetics: readCosmetics(look.cosmetics, "look.cosmetics"),
    ...(others === undefined ? {} : { otherPlayers: Object.freeze(others) }),
    music: look.music === null ? null : text(look.music, "look.music"),
    recordedAt: text(look.recordedAt, "look.recordedAt", 40),
  });
}

function earlierVersion(detail: string): ReplayReadResult {
  return Object.freeze({ ok: false, reason: "earlier-version", message: EARLIER_VERSION_MESSAGE, detail });
}

/** Turns untrusted data (a parsed file, a cloud document, a store entry) into a record, or says why not. */
export function readReplayRecord(value: unknown): ReplayReadResult {
  if (isRecord(value) && typeof value.format === "string" && EARLIER_FORMATS.includes(value.format))
    return earlierVersion(`format ${value.format}`);
  if (
    isRecord(value) &&
    value.format === REPLAY_FORMAT &&
    value.version !== REPLAY_VERSION &&
    !READABLE_EARLIER_VERSIONS.includes(value.version as number)
  )
    return earlierVersion(`version ${JSON.stringify(value.version ?? value.schemaVersion ?? null)}`);
  try {
    const data = object(value, "record");
    if (data.format !== REPLAY_FORMAT) fail("format", `must be ${REPLAY_FORMAT}`);
    const run = readRun(data.run);
    return Object.freeze({
      ok: true,
      record: Object.freeze({
        format: REPLAY_FORMAT,
        version: REPLAY_VERSION,
        run,
        summary: readSummary(data.summary, run.result.tick),
        look: readLook(data.look),
      }),
    });
  } catch (error) {
    if (!(error instanceof RecordIssue)) throw error;
    return Object.freeze({ ok: false, reason: "malformed", message: MALFORMED_MESSAGE, detail: error.message });
  }
}

/** The most players a world holds in this build; one until the players list arrives (MULTIPLAYER_PLAN.md). */

/** Why this build cannot play a record, or null when it can. A retired record is still listed and kept. */
export function replayPlaybackRefusal(
  run: Pick<ReplayRun, "ruleset"> & Readonly<{ start: Pick<ReplayStart, "otherPlayers"> }>,
): string | null {
  const reason = rulesetRefusal(run.ruleset);
  if (reason !== null) return `This replay was ${reason}.`;
  // A record's actions name only the players its run started with (readActions), so the start says it all.
  return 1 + (run.start.otherPlayers?.length ?? 0) > MAX_RUN_PLAYERS
    ? "This replay has more players than this version of Tear plays."
    : null;
}

/**
 * Keeps the summary and outcome while a run plays. The recorder and verify both feed it the run's
 * gameplay events, so the summary a record carries is the one a re-simulation derives.
 */
export interface ReplaySummaryCounter {
  readonly observe: (event: TearGameplayEvent) => void;
  readonly outcome: () => ReplayOutcome;
  readonly summary: (run: Readonly<{ score: number; wave: number; time: number }>) => ReplaySummary;
}

export function createReplaySummaryCounter(): ReplaySummaryCounter {
  const marks: ReplayMark[] = [];
  let kills = 0;
  let outcome: ReplayOutcome = "quit";
  const mark = (tick: number, kind: ReplayMarkKind, value: number): void => {
    marks.push(Object.freeze({ tick, kind, value }));
  };
  return Object.freeze<ReplaySummaryCounter>({
    observe(event: TearGameplayEvent): void {
      if (event.kind === "death") kills += 1;
      else if (event.kind === "stage" && event.transition !== "exited") mark(event.tick, "stage", event.stage);
      else if (event.kind === "wave" && event.event === "start") mark(event.tick, "wave", event.wave);
      else if (event.kind === "wave" && event.event === "boss") mark(event.tick, "boss", event.wave);
      else if (event.kind === "run" && event.transition === "completed") outcome = "victory";
      else if (event.kind === "run" && event.transition === "defeated") outcome = "defeat";
    },
    outcome: () => outcome,
    summary: (run) => Object.freeze({ ...run, kills, marks: Object.freeze([...marks]) }),
  });
}
