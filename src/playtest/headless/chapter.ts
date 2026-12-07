import type { ProductionHeadlessEnvironment } from "./production-headless-environment";

/** The run's lifecycle phase while the Adventure's closing scene plays, after its last boss falls. */
export const FINALE_PHASE = "finale";

/** How the closing scene is skipped. The player is set down before the run is won. */
export const FINALE_SKIP = Object.freeze({
  frameSeconds: 1 / 60,
  /** Confirm is released for this many frames first, which arms the hold. */
  releaseFrames: 12,
  /** Simulation ticks in one application frame, as the game runs: 120 ticks and 60 frames a second. */
  ticksPerFrame: 2,
  /** A closing scene that has not ended the run after this many frames (30 s) is not going to. */
  limitFrames: 1800,
});

/** True while the Adventure's closing scene holds the run. */
export function finaleHolds(environment: Pick<ProductionHeadlessEnvironment, "policyObservation">): boolean {
  return environment.policyObservation().diagnostics?.lifecyclePhase === FINALE_PHASE;
}

/**
 * Skips the Adventure's closing scene, as a player does, by holding confirm. The scene waits on
 * the simulation too (the player is set down and has to land), so each application frame is followed by its
 * simulation ticks, as the game runs them. Returns whether the run ended.
 */
export function skipFinale(
  environment: Pick<ProductionHeadlessEnvironment, "advanceApplicationFrame" | "step">,
): boolean {
  const { frameSeconds, releaseFrames } = FINALE_SKIP;
  for (let frame = 0; frame < FINALE_SKIP.limitFrames; frame += 1) {
    environment.advanceApplicationFrame(frameSeconds, { key: frame >= releaseFrames });
    for (let tick = 0; tick < FINALE_SKIP.ticksPerFrame; tick += 1) if (environment.step([]).terminated) return true;
  }
  return false;
}
