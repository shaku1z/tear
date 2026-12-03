// Gives `ReplayEngine` (src/replay/replay-engine.ts) its members: the engine module's own exports.
import type * as Engine from "../world/detached/replay-composition";

declare module "../../replay/replay-engine" {
  interface ReplayEngine {
    readonly createProductionGhostReplayComposition: typeof Engine.createProductionGhostReplayComposition;
    readonly captureProductionReplayCheckpoint: typeof Engine.captureProductionReplayCheckpoint;
    readonly projectProductionReplayCanonicalState: typeof Engine.projectProductionReplayCanonicalState;
    readonly stepDetachedWorld: typeof Engine.stepDetachedWorld;
  }
}
