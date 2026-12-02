import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { GhostLocalVault, createMemoryGhostVaultBackend } from "../../src/ghost/capsule-vault";
import { GhostCapsuleReader } from "../../src/ghost/capsule-reader";
import {
  verifyGhostCapsuleOpeningContinuation,
  verifyGhostCapsuleProductionReplay,
} from "../../src/ghost/production-replay-verification";
import {
  createGhostApplicationClockEvent,
  readGhostApplicationClockSchedule,
  type GhostApplicationFrameCursor,
} from "../../src/ghost/application-frame-events";
import { createGhostAuthoritativeReceipt } from "../../src/ghost/authoritative-receipt";
import {
  captureProductionReplayCheckpoint,
  createProductionGhostReplayComposition,
} from "../../src/app/world/detached/replay-composition";
import { GhostProductionReplayWorld } from "../../src/ghost/replay-world";
import { createGhostV3, type GhostReplayTrident } from "../../src/ghost/truth-kernel";
import type { GhostReadCapsule } from "../../src/ghost/capsule-reader";
import type { TearSnapshotV1 } from "../../src/gameplay/snapshot/snapshot-contract";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

const trident: GhostReplayTrident = {
  command: {
    kind: "command",
    status: "verified",
    available: true,
    resumable: true,
    seekable: false,
    reason: "fixture",
  },
  state: { kind: "state", status: "verified", available: true, resumable: true, seekable: true, reason: "fixture" },
  visual: { kind: "visual", status: "absent", available: false, resumable: false, seekable: false, reason: "fixture" },
};
const binding = { version: 1 as const, runId: "clock-run", sessionId: "clock-session" };
const confirm = { key: false, touch: false, pad: false, click: false };
const begin = (sequence: number, ordinal: number, tick: number) =>
  createGhostApplicationClockEvent(sequence, tick, {
    ...binding,
    format: "tearghost-application-frame",
    kind: "begin",
    ordinal,
    beforeTick: tick,
    seconds: 0.1,
    confirm,
  });
const end = (sequence: number, ordinal: number, beginSequence: number, beforeTick: number, afterTick: number) =>
  createGhostApplicationClockEvent(sequence, afterTick, {
    ...binding,
    format: "tearghost-application-frame",
    kind: "end",
    ordinal,
    beginSequence,
    beforeTick,
    afterTick,
    steps: afterTick - beforeTick,
    introActive: true,
  });

function fixture() {
  const composition = createProductionGhostReplayComposition({
    runSeed: scenarioRunSeed("clock-fixture"),
    mode: "bossonly",
  });
  const source = composition.create(undefined),
    world = source.replay.world;
  const boss = world.entities.createEnemy("rootbound", 800, 520, world.state.run() as never);
  boss.introT = 1;
  world.state.setEnemies([boss]);
  world.state.setBossIntro({ boss, t: 0, dur: 1, delay: 0 });
  const origin = captureProductionReplayCheckpoint(source.replay, source.combat, source.waveReward, "clock-origin");
  source.advanceApplicationFrame(0.1);
  source.simulation.advanceOne([]);
  source.simulation.advanceOne([]);
  const middle = captureProductionReplayCheckpoint(source.replay, source.combat, source.waveReward, "clock-middle");
  const events = [
    begin(1, 1, 0),
    end(2, 1, 1, 0, 2),
    begin(3, 2, 2),
    end(4, 2, 3, 2, 2),
    begin(5, 3, 2),
    end(6, 3, 5, 2, 2),
    begin(7, 4, 2),
    end(8, 4, 7, 2, 3),
  ];
  const receipts = [origin, middle].map((capture, index) => ({
    kind: "results" as const,
    tick: capture.snapshot.tick,
    value: createGhostAuthoritativeReceipt(capture.snapshot.tick, capture.semanticHash, capture.input, {
      version: 1,
      cursor:
        index === 0
          ? { version: 1, ordinal: 0, sequence: 0 }
          : {
              version: 1,
              ordinal: 1,
              sequence: 1,
              open: { ordinal: 1, beginSequence: 1, preludeApplied: true },
            },
      keyframe: { id: capture.snapshot.id, exactHash: capture.snapshot.hashes.exact },
    }),
  }));
  const capsule = {
    manifest: { id: binding.sessionId },
    maxTick: 3,
    tracks: {
      commands: [],
      rng: [],
      presentation: [],
      events: events.map((event) => ({ kind: "events", tick: event.tick, value: event })),
      keyframes: [origin, middle].map(({ snapshot }) => ({ kind: "keyframes", tick: snapshot.tick, value: snapshot })),
      results: receipts,
    },
  } as unknown as GhostReadCapsule;
  return { composition, capsule, origin: origin.snapshot, middle: middle.snapshot };
}

describe("Ghost application-frame evidence", () => {
  it.skipIf(process.env.TEAR_R07_ORIGINAL_ARCHIVE === undefined)(
    "continues an original normal downloaded intro archive",
    async () => {
      const path = process.env.TEAR_R07_ORIGINAL_ARCHIVE;
      if (path === undefined) throw new Error("original archive path missing");
      const encoded = readFileSync(path, "utf8"),
        vault = new GhostLocalVault(createMemoryGhostVaultBackend());
      const manifest = await vault.importCapsule(encoded),
        capsule = await new GhostCapsuleReader(vault).read(manifest.id);
      const continued = verifyGhostCapsuleOpeningContinuation(capsule),
        verification = verifyGhostCapsuleProductionReplay(capsule);
      console.info(JSON.stringify({ continued, verification }));
      expect(verification.status, JSON.stringify(verification)).toBe("verified");
      expect(continued.status, JSON.stringify(continued)).toBe("verified");
      expect(await vault.exportCapsule(manifest.id)).toBe(encoded);
    },
  );
  it("replays ordered zero-tick frames and skips the prelude already reflected in a mid-frame keyframe", () => {
    const value = fixture(),
      schedule = readGhostApplicationClockSchedule(value.capsule, binding.runId, true);
    if (schedule === undefined) throw new Error("clock schedule missing");
    for (const snapshots of [[value.origin], [value.origin, value.middle]]) {
      const composition = createProductionGhostReplayComposition({
        runSeed: scenarioRunSeed("clock-fixture"),
        mode: "bossonly",
        applicationClock: schedule,
      });
      let current: ReturnType<typeof composition.create> | undefined;
      const replay = new GhostProductionReplayWorld(
        createGhostV3({
          id: "clock-fixture",
          rulesetVersion: "test",
          sourceClassification: "native-v3",
          trident,
          actions: [],
          snapshots,
          events: [],
        }),
        {
          create(snapshot: TearSnapshotV1 | undefined) {
            current = composition.create(snapshot);
            return current;
          },
        },
      );
      replay.seek(3);
      // The arrival advances on the simulation tick, at full speed; the frames do not advance it.
      expect(current?.replay.world.state.bossIntro()?.t).toBeCloseTo(3 / 120, 12);
      expect(current?.simulation.scheduler.tick).toBe(3);
      expect(current?.replay.world.context.services.clock.seconds()).toBeCloseTo(3 / 120, 12);
    }
  });

  it("refuses incomplete, mismatched and substituted frame provenance without changing original capsule bytes", () => {
    const { capsule } = fixture(),
      bytes = JSON.stringify(capsule);
    const replace = (
      events = capsule.tracks.events,
      results = capsule.tracks.results,
      keyframes = capsule.tracks.keyframes,
    ) => ({
      ...capsule,
      tracks: { ...capsule.tracks, events, results, keyframes },
    });
    expect(() =>
      readGhostApplicationClockSchedule(replace(capsule.tracks.events.slice(0, -1)), binding.runId, true),
    ).toThrow(/incomplete/);
    expect(() => readGhostApplicationClockSchedule(capsule, "other-run", true)).toThrow(/run\/session/);
    expect(() => readGhostApplicationClockSchedule(capsule, binding.runId, false)).toThrow(/declaration/);
    const middle = capsule.tracks.results[1];
    if (middle === undefined) throw new Error("middle receipt missing");
    const firstReceipt = capsule.tracks.results[0],
      firstKeyframe = capsule.tracks.keyframes[0];
    if (firstReceipt === undefined || firstKeyframe === undefined) throw new Error("origin fixture missing");
    const raw = middle.value as { applicationFrames: { cursor: GhostApplicationFrameCursor } };
    const changed = {
      ...middle,
      value: {
        ...(middle.value as object),
        applicationFrames: { ...raw.applicationFrames, cursor: { ...raw.applicationFrames.cursor, sequence: 0 } },
      },
    };
    expect(() =>
      readGhostApplicationClockSchedule(replace(undefined, [firstReceipt, changed]), binding.runId, true),
    ).toThrow(/cursor|frontier/);
    const keyframe = capsule.tracks.keyframes[1];
    if (keyframe === undefined) throw new Error("middle keyframe missing");
    expect(() =>
      readGhostApplicationClockSchedule(
        replace(undefined, undefined, [
          firstKeyframe,
          { ...keyframe, value: { ...(keyframe.value as object), id: "substituted" } },
        ]),
        binding.runId,
        true,
      ),
    ).toThrow(/unique exact/);
    expect(JSON.stringify(capsule)).toBe(bytes);
  });
});
