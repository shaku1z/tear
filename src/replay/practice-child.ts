import type { TearSnapshotV1 } from "../gameplay/snapshot/snapshot-contract";

export type ReplayPracticeMode = "exact-practice" | "repetition-drill" | "counterfactual-sandbox" | "race-practice";

/** A practice run forked from a kept replay at one of its checkpoints. Never ranked, never on a leaderboard. */
export interface ReplayPracticeChild {
  readonly id: string;
  readonly sourceReplayId: string;
  readonly sourceRootHash: string;
  readonly forkTick: number;
  readonly mode: ReplayPracticeMode;
  readonly snapshot: TearSnapshotV1;
  readonly inputLatchPolicy: "release-all" | "preserve-held";
  readonly rankedEligible: false;
  readonly leaderboardEligible: false;
  readonly lineage: Readonly<{
    relation: "forked-at";
    parentId: string;
    parentRootHash: string;
    forkTick: number;
  }>;
}
