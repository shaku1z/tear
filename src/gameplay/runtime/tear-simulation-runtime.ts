import type { CommandEnvelope } from "../../domain/envelopes";
import type { GameAction } from "../../input/game-action";
import { FixedStepScheduler, type FrameAdvance } from "../../simulation/fixed-step";
import { TearGameplayEventBus, type TearGameplayEventPort } from "./gameplay-events";
import { AuthoritativeInputs, type AuthoritativeInputState } from "./authoritative-input";
import {
  AuthoritativeStepController,
  type AuthoritativeStepResult,
  type DeferredCanonicalState,
} from "./authoritative-step";
import type { EnvironmentClearReason } from "../environment/environment-contracts";
import type { EnvironmentStepPort } from "../environment/environment-runtime";

/**
 * Inward-facing action bridge. Browser, replay, and headless adapters can
 * implement this without exposing their world representation to callers.
 */
export interface TearSimulationActionPort {
  apply(inputs: AuthoritativeInputs, tick: number, actions: readonly CommandEnvelope<GameAction>[]): void;
}

export interface TearSimulationRuntimeOptions<State> {
  readonly actionPort: TearSimulationActionPort;
  /** The actual gameplay tick; it must not depend on DOM, presentation, or storage. */
  step(seconds: number): void;
  /** Host work between the completed world step and its canonical capture, in that order on every tick. */
  afterWorldStep?(tick: number, input: AuthoritativeInputState): void;
  /** The canonical state at the end of a tick, from the world and every player's input. */
  snapshot(tick: number, inputs: AuthoritativeInputs): State | DeferredCanonicalState<State>;
  readonly events?: TearGameplayEventPort;
  readonly ticksPerSecond?: number;
  readonly maxCatchUpSteps?: number;
  /** Optional world-owned environment phase owner. */
  readonly environment?: EnvironmentStepPort;
}

export type TearSimulationActionsForTick = (tick: number) => readonly CommandEnvelope<GameAction>[];

/**
 * Host-only lifecycle hooks around a canonical tick.  They deliberately
 * surround the one shared authoritative step rather than exposing a second
 * browser-only stepping route.  Replay/headless callers can omit them.
 */
export interface TearSimulationAdvanceLifecycle {
  /** Returning false consumes the scheduler tick without mutating simulation state. */
  shouldStep?(tick: number): boolean;
  /** After shouldStep refused: true when the tick only waits for input still on its way, so its time is kept. */
  waitsForInput?(tick: number): boolean;
  /** Runs immediately before command capture/application for an executed tick. */
  beforeStep?(tick: number): void;
  /** Immutable copies of the actual canonical command batch, before one-shot inputs are consumed. */
  captureCommands?(tick: number, actions: readonly CommandEnvelope<GameAction>[]): void;
  /** Runs only after the authoritative step completed for an executed tick. */
  afterStep?(tick: number): void;
  /** Runs after every attempted executed tick, including an exceptional one. */
  cleanupStep?(tick: number): void;
}

export interface TearSimulationExactAdvance<State> {
  readonly tick: number;
  readonly steps: 0 | 1;
  readonly result: AuthoritativeStepResult<State> | null;
}

/**
 * Reusable deterministic fixed-step composition. It owns canonical action
 * application, authoritative snapshot hashing, the tick clock, and the typed
 * gameplay-event capability. The live browser host is one adapter around this
 * core; replay and headless hosts can use the same class without DOM APIs.
 */
export class TearSimulationRuntime<State> {
  readonly #scheduler: FixedStepScheduler;
  readonly #inputs = new AuthoritativeInputs();
  readonly #events: TearGameplayEventPort;
  readonly #authoritativeStep: AuthoritativeStepController<State>;
  readonly #environment: EnvironmentStepPort | undefined;

  constructor(options: TearSimulationRuntimeOptions<State>) {
    this.#environment = options.environment;
    this.#scheduler = new FixedStepScheduler({
      ticksPerSecond: options.ticksPerSecond ?? 120,
      maxCatchUpSteps: options.maxCatchUpSteps ?? 12,
    });
    this.#events = options.events ?? new TearGameplayEventBus(() => this.#scheduler.tick);
    this.#authoritativeStep = new AuthoritativeStepController<State>({
      applyActions: (tick, actions) => {
        options.actionPort.apply(this.#inputs, tick, actions);
      },
      step: (seconds) => {
        options.step(seconds);
      },
      ...(options.afterWorldStep === undefined
        ? {}
        : {
            afterWorldStep: (tick: number) => {
              options.afterWorldStep?.(tick, this.#inputs.first);
            },
          }),
      snapshot: (tick) => options.snapshot(tick, this.#inputs),
      ...(options.environment === undefined ? {} : { environment: options.environment }),
    });
  }

  get scheduler(): FixedStepScheduler {
    return this.#scheduler;
  }
  /** The first player's input. */
  get input(): AuthoritativeInputState {
    return this.#inputs.first;
  }
  get inputs(): AuthoritativeInputs {
    return this.#inputs;
  }
  get events(): TearGameplayEventPort {
    return this.#events;
  }
  get authoritativeStep(): AuthoritativeStepController<State> {
    return this.#authoritativeStep;
  }
  get lastResult(): AuthoritativeStepResult<State> | null {
    return this.#authoritativeStep.lastResult;
  }
  get stepSeconds(): number {
    return this.#scheduler.stepMilliseconds / 1_000;
  }

  #executeTick(
    tick: number,
    seconds: number,
    actionsForTick: TearSimulationActionsForTick,
    lifecycle: TearSimulationAdvanceLifecycle,
    checked = false,
  ): AuthoritativeStepResult<State> | null {
    if (!checked && lifecycle.shouldStep?.(tick) === false) return null;
    try {
      lifecycle.beforeStep?.(tick);
      const actions = actionsForTick(tick);
      lifecycle.captureCommands?.(
        tick,
        Object.freeze(
          actions.map((action) => Object.freeze({ ...action, command: Object.freeze({ ...action.command }) })),
        ),
      );
      const result = this.#authoritativeStep.execute(tick, seconds, actions);
      lifecycle.afterStep?.(tick);
      return result;
    } finally {
      lifecycle.cleanupStep?.(tick);
    }
  }

  /** Advances one or more deterministic ticks at a render-independent elapsed time. */
  advance(
    elapsedMilliseconds: number,
    actionsForTick: TearSimulationActionsForTick,
    lifecycle: TearSimulationAdvanceLifecycle = {},
  ): FrameAdvance {
    // A tick the host cannot step is not taken, so the clock counts only simulated ticks.
    return this.#scheduler.advance(
      elapsedMilliseconds,
      (seconds, tick) => {
        this.#executeTick(tick, seconds, actionsForTick, lifecycle, true);
      },
      (tick) => lifecycle.shouldStep?.(tick) !== false,
      (tick) => lifecycle.waitsForInput?.(tick) === true,
    );
  }

  /**
   * Executes one scheduler-owned tick with the same lifecycle/action path as
   * render-driven live simulation, while intentionally bypassing render-time
   * hit-stop and time scaling for deterministic tooling.
   */
  advanceExact(
    actionsForTick: TearSimulationActionsForTick,
    lifecycle: TearSimulationAdvanceLifecycle = {},
  ): TearSimulationExactAdvance<State> {
    const tick = this.#scheduler.tick + 1;
    // FixedStepScheduler owns the visible clock. Set it before simulation so
    // events emitted from gameplay receive the same authoritative tick.
    this.#scheduler.reset(tick);
    const result = this.#executeTick(tick, this.stepSeconds, actionsForTick, lifecycle);
    return Object.freeze({ tick, steps: result === null ? 0 : 1, result });
  }

  /** Executes exactly one canonical tick for replay, tests, and headless hosts. */
  advanceOne(actions: readonly CommandEnvelope<GameAction>[]): AuthoritativeStepResult<State> {
    const result = this.advanceExact(() => actions).result;
    if (result === null) throw new Error("unconditional exact simulation tick was unexpectedly skipped");
    return result;
  }

  reset(tick = 0, environmentReason?: EnvironmentClearReason): void {
    this.#scheduler.reset(tick);
    this.#inputs.reset();
    this.#authoritativeStep.reset();
    if (environmentReason !== undefined) this.#environment?.clear(environmentReason);
  }
}
