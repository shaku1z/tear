import { SeededRandom } from "../../domain/random";
import { stableVerificationHash } from "../../domain/hash";
import { META_RANK_LIMITS } from "../../gameplay/progression/meta";
import { seedRaceCatalogHash, type SeedRaceShared } from "../../gameplay/run/seed-locked-draft";
import { declareSeedRace, seedRaceInitialBuildHash } from "../../gameplay/run/seed-race-contract";
import { injectedBuildIdentity } from "../../gameplay/snapshot/live-capture";
import { REPLAY_CONTENT_HASH } from "../../gameplay/snapshot/codec-ids";
import { CURRENT_RULESET_VERSION } from "../../gameplay/run/ruleset-version";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { GameRun, GamePlayer, GameBlade } from "../../gameplay/runtime/game-runtime-state";

/**
 * A scoped native-start input. It never owns profile persistence or a second simulation. A race starts as the
 * reference run on a fresh seed (engineering only, `feature:seed-race`); racing a recorded run comes with replay
 * PR 9.
 */
export function createLiveSeedRace(
  options: Readonly<{
    dependencies: GameRuntimeDependencies;
    run(): GameRun | null;
    player(): GamePlayer;
    blade(): GameBlade;
    baseline(): unknown;
    capture(): ReadonlyMap<string, unknown>;
    resetRewards(): void;
    setup(): Pick<SeedRaceShared, "mode" | "difficulty" | "weapon" | "boss">;
  }>,
) {
  const d = options.dependencies;
  const activeRun = () => {
    const run = options.run();
    if (!run) throw new Error("Race requires a live run");
    return run;
  };
  let prepared: { ranks: Readonly<Record<string, number>>; headstartId: string | null } | undefined;
  let pending: { seed: number; ranks: Readonly<Record<string, number>> } | undefined;
  const baselineHash = () =>
    stableVerificationHash({
      configuration: options.baseline(),
      scaling: {
        coin: d.REMOTE.coinMult,
        score: d.REMOTE.scoreMult,
        hp: d.REMOTE.enemyHpMult,
        count: d.REMOTE.enemyDensityMult,
      },
    });
  const scoped = (value: NonNullable<typeof pending>, start: () => void) => {
    if (pending) throw new Error("A race start is already in progress");
    pending = value;
    try {
      start();
    } finally {
      pending = undefined;
      prepared = undefined;
    }
  };
  return Object.freeze({
    active: () => pending !== undefined || options.run()?.seedRace !== undefined,
    seed: () => pending?.seed,
    reference(start: () => void): void {
      const setup = options.setup();
      if (!["endless", "campaign", "gauntlet", "bossonly"].includes(setup.mode))
        throw new Error("This mode does not support Seed-Locked Race");
      const ranks = Object.fromEntries(
        Object.entries(META_RANK_LIMITS)
          .filter(([id]) => id !== "greed")
          .map(([id, max]) => {
            const rank = d.META.level(id);
            if (!Number.isSafeInteger(rank) || rank < 0 || rank > max)
              throw new Error("Race META entitlement is invalid");
            return [id, rank];
          }),
      );
      if (!injectedBuildIdentity("standalone", REPLAY_CONTENT_HASH))
        throw new Error("Race requires an identified game build");
      scoped({ seed: d.createRunSeed(), ranks }, start);
    },
    apply(): boolean {
      if (!pending) return false;
      const run = activeRun(),
        context = {
          config: d.CONFIG,
          tuning: options.player().tuning,
          player: options.player(),
          blade: options.blade(),
          mods: run.mods,
        };
      const { ranks } = pending;
      for (const item of d.SHOP)
        if (item.id !== "headstart" && (ranks[item.id] ?? 0) > 0) item.apply(ranks[item.id] ?? 0, context);
      let headstartId: string | null = null;
      if ((ranks.headstart ?? 0) > 0) {
        const pool = d.UPGRADES.filter((upgrade) => !upgrade.unique);
        headstartId =
          pool[Math.floor(new SeededRandom(`seed-race-headstart.v1:${String(pending.seed)}`).next() * pool.length)]
            ?.id ?? null;
        const upgrade = d.UPGRADES.find((u) => u.id === headstartId);
        if (!upgrade) throw new Error("Race headstart unavailable");
        d.applyUpgrade(upgrade, context);
      }
      // The shared data is finalized at the settled opening, after native content initialization.
      prepared = { ranks, headstartId };
      return true;
    },
    finalize(): void {
      if (!pending || !prepared) return;
      const state = Object.fromEntries(options.capture()),
        configHash = stableVerificationHash(state["tear.configuration.v1"]);
      const build = injectedBuildIdentity("standalone", REPLAY_CONTENT_HASH);
      if (!build) throw new Error("Race requires an identified game build");
      const shared = {
        format: "tear-seed-race",
        version: 1,
        ...options.setup(),
        seed: pending.seed,
        metaRanks: prepared.ranks,
        variantDiscovery: [...(activeRun().variantDiscovery ?? [])],
        headstartId: prepared.headstartId,
        initialBuildHash: seedRaceInitialBuildHash(state),
        baselineHash: baselineHash(),
        build: {
          ...build,
          rulesetVersion: CURRENT_RULESET_VERSION,
          contentHash: REPLAY_CONTENT_HASH,
          configHash,
        },
        draft: { policy: "seed-locked-common-offers.v1", seed: pending.seed, catalogHash: seedRaceCatalogHash() },
      } satisfies SeedRaceShared;
      activeRun().seedRace = declareSeedRace(shared);
      prepared = undefined;
      options.resetRewards();
    },
  });
}
