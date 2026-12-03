/**
 * The one way to reach the headless production replay engine.
 *
 * Re-running a record (WATCH, verify, race, an imported file) needs the production world, combat
 * phases and codecs, about a fifth of the game's startup code. Nothing on the way to the first frame
 * uses it, so the application composition installs a loader that fetches it on first use (the table in
 * `src/app/shell/deferred-modules.ts`).
 *
 * Release code awaits `replayEngine.ensure()` before it re-runs anything; the lint rule
 * `tear/replay-engine-loaded` keeps the synchronous `replayEngine.loaded()` out of it, because that
 * call would throw if it ran before the engine had loaded. A failed fetch (offline) is reported once,
 * as `LazyModuleUnavailable`, and the next call tries again.
 */
import { lazySlot } from "../domain/lazy-module";

/**
 * What the engine offers. The members are declared in `src/app/replay/replay-engine-shape.ts`
 * (module augmentation), because their types belong to the layer that holds the engine and the
 * replay layer may not import that layer.
 */
export interface ReplayEngine {
  readonly membersDeclaredByApplication?: never;
}

export const replayEngine = lazySlot<ReplayEngine>(
  "Replay needs one online visit to download its code. Check the connection and try again.",
);
