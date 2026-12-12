import {
  createRunSession,
  type CreateRunSessionOptions,
  type RunDifficulty,
  type RunMode,
  type RunSession,
} from "./session";
import type { RunStartChoices } from "./run-start-choices";

export type RunSessionBlueprint = Omit<CreateRunSessionOptions, "mode" | "difficulty" | "runSeed" | "voidSeed">;

export interface LiveRunStartPort {
  readonly replaceActiveRun: () => void;
  /**
   * The run's start choices, resolved once after the previous run is replaced: the live game reads its
   * session, profile and META; a replay reads its record. Every world step below reads only these.
   */
  readonly resolveStart: (mode: RunMode, difficulty: RunDifficulty) => RunStartChoices;
  /**
   * The resolved start, before any world step: a replay record opens here, so it sees the events the
   * world emits while it initializes (the tick-0 stage and wave marks) as a replay of it does.
   */
  readonly openReplayRecord: (start: RunStartChoices) => void;
  readonly initializeWorld: (start: RunStartChoices) => RunSessionBlueprint;
  readonly resetAuthoritativeClocks: () => void;
  readonly finishWorldReset: () => void;
  readonly resetRunRandom: (runSeed: number) => void;
  readonly installSession: (session: RunSession) => void;
  readonly startLifecycle: (sessionId: string) => void;
  readonly exposeDebugState: () => void;
  readonly updateProgressionTracking: (mode: RunMode) => void;
  readonly startRecording: () => void;
  readonly publishRunStarted: (session: RunSession, runId: string) => void;
  readonly configureMode: (start: RunStartChoices) => void;
  readonly applyMetaProgression: (start: RunStartChoices) => void;
  readonly activateOpeningContent: (mode: RunMode) => void;
  readonly enterPlayingState: (sessionId: string) => void;
  readonly beginMusic: (runId: string, runSeed: number) => void;
  readonly requestPointerLock: () => void;
}

export function deriveVoidSeed(runSeed: number): number {
  const derived = (Math.imul(runSeed ^ 0x7f4a7c15, 1664525) + 1013904223) >>> 0;
  return derived || 1;
}

export class LiveRunStartController {
  readonly #port: LiveRunStartPort;

  constructor(port: LiveRunStartPort) {
    this.#port = port;
  }

  resolveStart(mode: RunMode, difficulty: RunDifficulty): RunStartChoices {
    return this.#port.resolveStart(mode, difficulty);
  }

  start(mode: RunMode, difficulty: RunDifficulty, agreed?: RunStartChoices): RunSession {
    this.#port.replaceActiveRun();
    const start = agreed ?? this.resolveStart(mode, difficulty);
    this.#port.openReplayRecord(start);
    const blueprint = this.#port.initializeWorld(start);
    this.#port.resetAuthoritativeClocks();
    const { runSeed } = start;
    const voidSeed = deriveVoidSeed(runSeed);
    this.#port.resetRunRandom(runSeed);
    const session = createRunSession({
      ...blueprint,
      mode,
      difficulty,
      runSeed,
      voidSeed,
    });
    this.#port.installSession(session);
    this.#port.finishWorldReset();
    const sessionId = `run-${runSeed.toString(36)}`;
    this.#port.startLifecycle(sessionId);
    this.#port.exposeDebugState();
    this.#port.updateProgressionTracking(mode);
    this.#port.configureMode(start);
    this.#port.applyMetaProgression(start);
    this.#port.activateOpeningContent(mode);
    // A replay record needs one durable capture boundary that describes
    // the world it will actually replay. Opening campaign content installs its
    // chapter binding synchronously, so start recording only once that
    // initialization transaction has settled. No simulation frame can run in
    // between these calls, and input still begins before `playing` is exposed.
    this.#port.startRecording();
    this.#port.publishRunStarted(session, sessionId);
    this.#port.enterPlayingState(sessionId);
    this.#port.beginMusic(sessionId, runSeed);
    this.#port.requestPointerLock();
    return session;
  }
}
