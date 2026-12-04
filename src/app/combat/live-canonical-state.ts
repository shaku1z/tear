import type { EnvironmentRuntime } from "../../gameplay/environment/environment-runtime";
import type { AuthoritativeInputs } from "../../gameplay/runtime/authoritative-input";
import {
  canonicalOtherPlayers,
  captureCanonicalGameplayState,
  type projectCanonicalGameplayState,
} from "../../gameplay/runtime/canonical-state";
import type { GameBlade, GameEnemy, GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { LiveTrainingHost } from "../training/training-host";
import { projectLiveCanonicalEnemy } from "../world/canonical-enemy-projection";
import type { LiveCombatHostRuntimeApi } from "./combat-host-factory";

/** The canonical gameplay state the live fixed-step host hashes and seals. */
export type LiveCanonicalCombatState = ReturnType<typeof projectCanonicalGameplayState>;
export type LiveCanonicalCombatHost = LiveCombatHostRuntimeApi<LiveCanonicalCombatState>;

export interface LiveCanonicalStateSources {
  readonly run: () => GameRun;
  /** The first player. */
  readonly player: () => GamePlayer;
  readonly blade: () => GameBlade;
  readonly players: () => readonly GamePlayer[];
  readonly blades: () => readonly GameBlade[];
  readonly enemies: () => GameEnemy[];
  readonly environment: Pick<EnvironmentRuntime, "snapshot">;
  readonly tutorial: Pick<LiveTrainingHost["tutorial"], "captureSession">;
}

/** Captures the live world's canonical gameplay state at a tick with every player's authoritative input. */
export function createLiveCanonicalStateCapture(sources: LiveCanonicalStateSources) {
  return (tick: number, inputs: AuthoritativeInputs) =>
    captureCanonicalGameplayState(
      tick,
      inputs.first.snapshot(),
      sources.run(),
      sources.player(),
      sources.blade(),
      sources.enemies().map(projectLiveCanonicalEnemy),
      sources.environment.snapshot(),
      sources.tutorial.captureSession(),
      canonicalOtherPlayers(sources.players(), sources.blades(), inputs),
    );
}

export type LiveCanonicalStateCapture = ReturnType<typeof createLiveCanonicalStateCapture>;
