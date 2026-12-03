import type { ReplayPracticeChild } from "../../replay/practice-child";
import { createLiveStateSetupRestoreFactory } from "../../gameplay/snapshot/live-capture";
import { restoreSnapshotIntoLiveWorld, type TearLiveWorldAdapter } from "../../gameplay/snapshot/live-restore";
import type { TearStateCodecRegistry } from "../../gameplay/snapshot/state-codec";
import type { LiveReplayPracticeSessionState } from "./practice-session";

export interface ReplayPracticeLaunchPort {
  readonly registry: TearStateCodecRegistry;
  readonly stateSetup: TearLiveWorldAdapter<unknown>;
  readonly hasLiveWorld: () => boolean;
  readonly practice: LiveReplayPracticeSessionState;
  /** Stops input recording once the snapshot is restored: a practice run is never recorded. */
  readonly stopRecording: () => void;
  readonly setPlaying: () => void;
  readonly requestPointer: () => void;
}

export type ReplayPracticeLaunchResult =
  | Readonly<{ ok: true; child: ReplayPracticeChild; semanticHash: string }>
  | Readonly<{ ok: false; message: string; completion?: Promise<ReplayPracticeLaunchResult> }>;

function validPracticeChild(child: ReplayPracticeChild): boolean {
  const raw = child as unknown as Readonly<Record<string, unknown>>;
  const lineage = child.lineage as unknown as Readonly<Record<string, unknown>>;
  return (
    raw.rankedEligible === false &&
    raw.leaderboardEligible === false &&
    child.inputLatchPolicy === "release-all" &&
    child.snapshot.tick === child.forkTick &&
    lineage.relation === "forked-at" &&
    lineage.parentId === child.sourceReplayId &&
    lineage.parentRootHash === child.sourceRootHash &&
    lineage.forkTick === child.forkTick
  );
}

/**
 * Moves a verified immutable practice child into the real live world. The
 * State Setup transaction preserves rollback, then the application installs
 * an outward-effect policy before exposing ordinary player controls.
 */
export function launchReplayPracticeChild(
  child: ReplayPracticeChild,
  port: ReplayPracticeLaunchPort,
): ReplayPracticeLaunchResult {
  if (!validPracticeChild(child))
    return Object.freeze({ ok: false, message: "Practice child failed custody validation." });
  const stateSetup: TearLiveWorldAdapter<unknown> = {
    capture: () => port.stateSetup.capture(),
    stage: (world, context) => port.stateSetup.stage(world, context),
    validate: (candidate) => port.stateSetup.validate(candidate),
    commit(candidate) {
      port.stateSetup.commit(candidate);
      port.stopRecording();
    },
  };
  port.practice.activate(child);
  const restored = restoreSnapshotIntoLiveWorld(
    child.snapshot,
    port.registry,
    createLiveStateSetupRestoreFactory(port.registry),
    stateSetup,
    { capturePrevious: port.hasLiveWorld() },
  );
  if (!restored.ok) {
    port.practice.clear();
    return Object.freeze({
      ok: false,
      message: `Practice restore failed during ${restored.phase}: ${restored.issues.map((issue) => issue.message).join("; ")}`,
    });
  }
  port.setPlaying();
  port.requestPointer();
  return Object.freeze({ ok: true, child, semanticHash: restored.semanticHash });
}
