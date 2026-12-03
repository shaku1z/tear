import { describe, expect, it, vi } from "vitest";
import type { ReplayPracticeChild } from "../../src/replay/practice-child";
import { createLiveReplayPracticeSessionState } from "../../src/app/replay/practice-session";

const captured = vi.hoisted(() => ({ restore: vi.fn() }));

vi.mock("../../src/tearbench/live-runtime-snapshots", () => ({
  createLiveStateSetupRestoreFactory: vi.fn(() => ({})),
}));
vi.mock("../../src/gameplay/snapshot/live-restore", () => ({
  restoreSnapshotIntoLiveWorld: captured.restore,
}));

import { launchReplayPracticeChild } from "../../src/app/replay/practice-launch";

function child(): ReplayPracticeChild {
  return Object.freeze({
    id: "source:practice:120:exact-practice",
    sourceReplayId: "source",
    sourceRootHash: "root",
    forkTick: 120,
    mode: "exact-practice",
    snapshot: { tick: 120 } as ReplayPracticeChild["snapshot"],
    inputLatchPolicy: "release-all",
    rankedEligible: false,
    leaderboardEligible: false,
    lineage: Object.freeze({ relation: "forked-at", parentId: "source", parentRootHash: "root", forkTick: 120 }),
  });
}

describe("practice launch from a replay", () => {
  it("restores the child transactionally, clears inherited recording, and activates only the unranked disposition", () => {
    const committed = vi.fn();
    captured.restore.mockImplementation(
      (
        _snapshot: unknown,
        _registry: unknown,
        _factory: unknown,
        stateSetup: Readonly<{ commit: (candidate: unknown) => void }>,
      ) => {
        stateSetup.commit({ candidate: true });
        return Object.freeze({ ok: true, exactHash: "exact", semanticHash: "semantic" });
      },
    );
    const practice = createLiveReplayPracticeSessionState();
    const stopRecording = vi.fn();
    const setPlaying = vi.fn();
    const requestPointer = vi.fn();
    const source = child();
    const before = JSON.stringify(source);

    const result = launchReplayPracticeChild(source, {
      registry: {} as never,
      stateSetup: { capture: vi.fn(), stage: vi.fn(), validate: vi.fn(() => []), commit: committed },
      hasLiveWorld: () => false,
      practice,
      stopRecording,
      setPlaying,
      requestPointer,
    });

    expect(result).toEqual({ ok: true, child: source, semanticHash: "semantic" });
    expect(committed).toHaveBeenCalledWith({ candidate: true });
    expect(stopRecording).toHaveBeenCalledOnce();
    expect(practice.active()).toBe(source);
    expect(setPlaying).toHaveBeenCalledOnce();
    expect(requestPointer).toHaveBeenCalledOnce();
    expect(JSON.stringify(source)).toBe(before);
  });

  it("rejects a child whose custody or unranked boundary was altered before restoring anything", () => {
    const restore = captured.restore.mockClear();
    const practice = createLiveReplayPracticeSessionState();
    const result = launchReplayPracticeChild({ ...child(), rankedEligible: true } as never, {
      registry: {} as never,
      stateSetup: {} as never,
      hasLiveWorld: () => false,
      practice,
      stopRecording: vi.fn(),
      setPlaying: vi.fn(),
      requestPointer: vi.fn(),
    });

    expect(result).toEqual({ ok: false, message: "Practice child failed custody validation." });
    expect(restore).not.toHaveBeenCalled();
    expect(practice.active()).toBeNull();
  });
});
