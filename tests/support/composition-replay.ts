import { stableVerificationHash } from "../../src/domain/hash";
import type { ReplayActionEnvelope } from "../../src/replay/envelope";
import type { createProductionGhostReplayComposition } from "../../src/app/world/detached/replay-composition";

type CompositionSession = ReturnType<ReturnType<typeof createProductionGhostReplayComposition>["create"]>;

/**
 * Re-runs recorded actions through one production composition session, tick by tick, as the detached
 * replay world does: every action of a tick is applied in authored order before that tick's step.
 */
export function advanceCompositionSession(
  session: CompositionSession,
  actions: readonly ReplayActionEnvelope[],
  toTick: number,
): Readonly<{ tick: number; semanticHash: string }> {
  for (let tick = session.simulation.scheduler.tick + 1; tick <= toTick; tick += 1) {
    const atTick = actions.filter((action) => action.tick === tick);
    session.simulation.advanceExact(() => atTick, session.replayLifecycle);
  }
  return Object.freeze({ tick: toTick, semanticHash: stableVerificationHash(session.semanticProjection()) });
}
