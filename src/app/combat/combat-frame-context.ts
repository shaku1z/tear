import type { AuthoritativeInputState } from "../../gameplay/runtime/authoritative-input";
import type { AuthoritativeStepController } from "../../gameplay/runtime/authoritative-step";
import type { TearSimulationRuntime } from "../../gameplay/runtime/tear-simulation-runtime";
import type { LiveCombatRuntime } from "../../gameplay/combat/live-combat-runtime";
import type { FixedStepScheduler } from "../../simulation/fixed-step";
import type { LiveFrameRuntime, LiveFrameRuntimeOptions, LiveMusicSyncInput } from "../shell/frame-runtime";
import type { RuntimeFrameCoordinatorOptions } from "../shell/runtime-frame-coordinator";
import type { CommandEnvelope } from "../../domain/envelopes";
import type { GameAction } from "../../input/game-action";

export interface LiveCombatFrameApi<State> {
  readonly simulationRuntime: TearSimulationRuntime<State>;
  readonly simulation: FixedStepScheduler;
  readonly authoritativeInput: AuthoritativeInputState;
  readonly authoritativeStep: AuthoritativeStepController<State>;
  readonly combatRuntime: LiveCombatRuntime;
}

type FrameBase = Omit<LiveFrameRuntimeOptions, "fixedSimulationInput" | "musicInput">;
export interface LiveCombatFrameContext extends FrameBase {
  readonly state: () => string;
  readonly canStep?: (tick: number) => boolean;
  readonly drainActions: (tick: number) => readonly CommandEnvelope<GameAction>[];
  readonly recordSealedActions?: (tick: number, actions: readonly CommandEnvelope<GameAction>[]) => void;
  readonly beforeSimulationStep?: (tick: number) => void;
  readonly afterSimulationStep?: (tick: number) => void;
  readonly clearSimulationInput: () => void;
  readonly gauge: (name: "simulationTick" | "simulationSteps" | "simulationDroppedMs", value: number) => void;
  readonly musicObservation: () => LiveMusicSyncInput;
}

type CoordinatorApiFields = "advancePlayingPrelude" | "advancePlayingSimulation" | "resetSimulation" | "syncMusic";
export type LiveCombatCoordinatorContext = Omit<RuntimeFrameCoordinatorOptions, CoordinatorApiFields>;

export function createLiveCombatFrameOptions<State>(
  context: LiveCombatFrameContext,
  api: LiveCombatFrameApi<State>,
): LiveFrameRuntimeOptions {
  return {
    ...context,
    fixedSimulationInput: () => ({
      state: context.state,
      simulation: api.simulationRuntime,
      drainActions: context.drainActions,
      ...(context.canStep ? { canStep: context.canStep } : {}),
      ...(context.recordSealedActions ? { recordSealedActions: context.recordSealedActions } : {}),
      ...(context.beforeSimulationStep ? { beforeStep: context.beforeSimulationStep } : {}),
      ...(context.afterSimulationStep ? { afterStep: context.afterSimulationStep } : {}),
      clearSimulationInput: context.clearSimulationInput,
      gauge: context.gauge,
    }),
    musicInput: context.musicObservation,
  };
}

export function createLiveCombatCoordinatorOptions(
  context: LiveCombatCoordinatorContext,
  simulation: FixedStepScheduler,
  frameRuntime: LiveFrameRuntime,
): RuntimeFrameCoordinatorOptions {
  return {
    ...context,
    advancePlayingPrelude: (seconds) => {
      frameRuntime.advancePrelude(seconds);
    },
    advancePlayingSimulation: (seconds) => frameRuntime.advanceSimulation(seconds),
    resetSimulation: () => {
      simulation.reset(simulation.tick);
    },
    syncMusic: () => {
      frameRuntime.syncMusic();
    },
  };
}
