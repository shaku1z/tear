import type { TearCodecValue } from "../../src/gameplay/snapshot/state-codec";
import { createLiveEconomyRuntime } from "../../src/gameplay/scoring/live-economy-runtime";
import { LiveRecordingController } from "../../src/gameplay/run/live-recording-controller";
import { describe, expect, it, vi } from "vitest";
import { RewardSelectionController } from "../../src/gameplay/run/reward-selection";
import { rollSeedLockedDraft, seedRaceCatalogHash } from "../../src/gameplay/run/seed-locked-draft";
import { UPGRADES } from "../../src/gameplay/upgrades";
import { captureLiveRewardSelection } from "../../src/app/engineering/state-setup-adapter";
import { hydrateRewardCodecPayload } from "../../src/app/world/detached/reward-hydrator";
import {
  createProductionReplayComposition,
  captureProductionReplayCheckpoint,
  restoreProductionReplaySnapshot,
} from "../../src/app/world/detached/replay-composition";
import { declareSeedRace, readSeedRaceRun, seedRaceInitialBuildHash } from "../../src/gameplay/run/seed-race-contract";
import { stableVerificationHash } from "../../src/domain/hash";
import { legalSeedRaceUpgrade, type SeedRaceRun } from "../../src/gameplay/run/seed-locked-draft";
import { createRewardRuntime } from "../../src/gameplay/run/reward-runtime";
import { scenarioRunSeed } from "../../src/gameplay/run/run-start-choices";

const spec = { policy: "seed-locked-common-offers.v1" as const, seed: 117, catalogHash: seedRaceCatalogHash() };
const roller = () => {
  throw new Error("Race must not consume the ordinary draft stream");
};
describe("Seed-Locked Race", () => {
  it("keeps an identical personal carried definition when the shared slot is selected", () => {
    const common = rollSeedLockedDraft(spec, 1, 0, 3).choices;
    const carried = common.find((choice) => !choice.unique);
    if (!carried) throw new Error("fixture requires a stackable common card");
    const controller = new RewardSelectionController<(typeof UPGRADES)[number]>({
      mode: "endless",
      seedLocked: spec,
      reservePick: true,
      reservedChoice: carried,
    });
    controller.openDraft(1, roller);
    controller.selectDraft(common.indexOf(carried), () => true);
    expect(controller.snapshot().reservedChoice).toBe(carried);
    controller.selectReserve(-2);
    expect(controller.snapshot().reservedChoice).toBe(carried);
  });
  it("refuses a reserve snapshot with an out-of-coordinate card before hydration", () => {
    const controller = new RewardSelectionController<(typeof UPGRADES)[number]>({
      mode: "endless",
      seedLocked: spec,
      reservePick: true,
    });
    controller.openDraft(1, roller);
    controller.selectDraft(0, () => true);
    const captured = captureLiveRewardSelection({ ...controller.snapshot(), decisionSequence: 4 }, new Map());
    const outsider = UPGRADES.find((choice) => !controller.snapshot().choices.includes(choice));
    if (!outsider) throw new Error("fixture requires an out-of-offer card");
    const forged = { ...(captured as Readonly<Record<string, TearCodecValue>>), reserveChoices: [{ id: outsider.id }] };
    expect(() => hydrateRewardCodecPayload(UPGRADES, { selection: forged })).toThrow(/common|coordinate|reserve/iu);
  });
  it("refuses a race coordinate or decision frontier on a selection that declares no shared draft", () => {
    const controller = new RewardSelectionController<(typeof UPGRADES)[number]>({ mode: "endless", seedLocked: spec });
    controller.openDraft(1, roller);
    const captured = captureLiveRewardSelection({ ...controller.snapshot(), decisionSequence: 0 }, new Map());
    const raceOnly = new Set(["seedLocked", "rerollOrdinal", "decisionSequence"]);
    const ordinary = Object.fromEntries(
      Object.entries(captured as Readonly<Record<string, TearCodecValue>>).filter(([key]) => !raceOnly.has(key)),
    );
    expect(hydrateRewardCodecPayload(UPGRADES, { selection: ordinary })).not.toBeNull();
    expect(() => hydrateRewardCodecPayload(UPGRADES, { selection: { ...ordinary, rerollOrdinal: 0 } })).toThrow(
      /reroll coordinate requires a shared draft/u,
    );
    expect(() => hydrateRewardCodecPayload(UPGRADES, { selection: { ...ordinary, decisionSequence: 0 } })).toThrow(
      /decision frontier requires a shared draft/u,
    );
  });
  it("keeps coordinate offers independent of private picks, rerolls and game entropy", () => {
    const a = new RewardSelectionController<(typeof UPGRADES)[number]>({
      mode: "endless",
      seedLocked: spec,
      rerolls: 3,
      expandedDraft: true,
    });
    const b = new RewardSelectionController<(typeof UPGRADES)[number]>({
      mode: "endless",
      seedLocked: spec,
      rerolls: 3,
      expandedDraft: true,
    });
    let specials = 0;
    for (let wave = 1; wave <= 10; wave++) {
      a.openDraft(wave, roller);
      b.openDraft(wave, roller);
      expect(a.snapshot().choices).toEqual(b.snapshot().choices);
      specials += a.snapshot().choices.filter((c) => c.tiers).length;
      if (wave <= 3) {
        const previous = a.snapshot().choices.map((c) => c.id);
        a.reroll(roller);
        expect(a.snapshot().choices.every((c) => !previous.includes(c.id))).toBe(true);
        expect(a.snapshot().choices).toEqual(rollSeedLockedDraft(spec, wave, 1, 4).choices);
      }
      a.selectDraft(0, () => true);
      b.selectDraft(1, () => true);
    }
    expect(specials).toBeGreaterThanOrEqual(2);
  });
  it("enforces unique/max-stack legality, consumes only the carried slot and allows an all-illegal pass", () => {
    expect(legalSeedRaceUpgrade({ id: "unique", unique: true }, { unique: 1 })).toBe(false);
    expect(legalSeedRaceUpgrade({ id: "stack", maxStacks: 2 }, { stack: 2 })).toBe(false);
    const carried = UPGRADES[0];
    if (!carried) throw new Error("catalog empty");
    const controller = new RewardSelectionController<(typeof UPGRADES)[number]>({
      mode: "endless",
      seedLocked: spec,
      reservedChoice: carried,
    });
    controller.openDraft(1, roller);
    expect(controller.selectDraft(0, () => false).intents).toEqual([]);
    expect(controller.selectDraft(-1, () => false).intents.some((i) => i.type === "apply-upgrade")).toBe(false);
    expect(controller.snapshot().phase).toBe("complete");
    controller.openDraft(2, roller);
    const result = controller.selectDraft(controller.snapshot().choices.length, () => true);
    expect(result.intents.filter((i) => i.type === "apply-upgrade")).toHaveLength(1);
    expect(controller.snapshot().reservedChoice).toBeNull();
  });
  it("captures a real production mid-draft and preserves subsequent common offers, personal reserve and RNG", () => {
    const composition = createProductionReplayComposition({
      runSeed: scenarioRunSeed("race-portable"),
      mode: "endless",
    });
    const source = composition.create(undefined),
      run = requireRaceValue(source.replay.world.state.run());
    Object.assign(requireRaceValue(source.replay.world.state.player()).mods, {
      expandedDraft: true,
      reservePick: true,
      draftRerolls: 3,
    });
    const initial = captureProductionReplayCheckpoint(
      source.replay,
      source.combat,
      source.waveReward,
      "race-initial",
    ).snapshot;
    run.seedRace = declareSeedRace({
      format: "tear-seed-race",
      version: 1,
      mode: "endless",
      difficulty: run.diff,
      weapon: run.weaponId,
      boss: "shuffle",
      seed: run.runSeed,
      metaRanks: { expanded: 1, reserve: 1, reroll: 3 },
      variantDiscovery: run.variantDiscovery ?? [],
      headstartId: null,
      baselineHash: "1111111111111111",
      initialBuildHash: seedRaceInitialBuildHash(initial.state),
      build: initial.provenance.build,
      draft: { ...spec, seed: run.runSeed },
    });
    source.waveReward.reward.reset();
    source.simulation.advanceOne([]);
    const clear = (host: typeof source) => {
      Object.assign(requireRaceValue(host.replay.world.state.run()), { spawnQueue: [] });
      host.replay.world.state.setEnemies([]);
      host.waveReward.update(1.5);
    };
    clear(source);
    const beforeReroll = source.replay.world.context.services.random.snapshot();
    source.waveReward.reward.reroll();
    expect(source.replay.world.context.services.random.snapshot()).toEqual(beforeReroll);
    const captured = captureProductionReplayCheckpoint(source.replay, source.combat, source.waveReward, "race-draft");
    const restored = composition.create(JSON.parse(JSON.stringify(captured.snapshot)) as typeof captured.snapshot);
    expect(restored.waveReward.reward.snapshot()).toEqual(source.waveReward.reward.snapshot());
    source.waveReward.reward.decide({ kind: "draft", index: 0 }, 100);
    source.waveReward.reward.decide({ kind: "reserve", index: 0 }, 110);
    source.simulation.advanceOne([]);
    restored.waveReward.reward.selectDraft(1);
    restored.waveReward.reward.selectReserve(1);
    restored.simulation.advanceOne([]);
    clear(source);
    clear(restored);
    expect(restored.waveReward.reward.snapshot()?.choices.map((c) => c.id)).toEqual(
      source.waveReward.reward.snapshot()?.choices.map((c) => c.id),
    );
    expect(restored.replay.world.context.services.random.snapshot()).toEqual(
      source.replay.world.context.services.random.snapshot(),
    );
    const bad = structuredClone(captured.snapshot);
    const badRun = bad.state["tear.run.v1"] as { seedRace: SeedRaceRun };
    const shared = { ...badRun.seedRace.shared, metaRanks: { unknown: 1 } };
    badRun.seedRace = { ...badRun.seedRace, shared, sharedHash: stableVerificationHash(shared) };
    const owners = [
      restored.replay.world.state.run(),
      restored.replay.world.state.player(),
      restored.replay.world.state.blade(),
    ];
    const rng = restored.replay.world.context.services.random.snapshot();
    expect(() => restoreProductionReplaySnapshot(restored.replay, bad)).toThrow(/race/iu);
    expect([
      restored.replay.world.state.run(),
      restored.replay.world.state.player(),
      restored.replay.world.state.blade(),
    ]).toEqual(owners);
    expect(restored.replay.world.context.services.random.snapshot()).toEqual(rng);
  });
  it("shows the replay tap each decision before it applies, in order", () => {
    const run = {
      seedRace: { shared: { draft: spec } } as SeedRaceRun,
      mode: "endless" as const,
      wave: 1,
      specialBlock: -1,
      specialsOffered: 0,
      reservedUpgrade: null,
    };
    const mods = { draftRerolls: 1, tier: {}, owned: {}, reservePick: false };
    const applied: string[] = [];
    const seen: { kind: string; appliedBefore: number }[] = [];
    const runtime = createRewardRuntime({
      run: () => run,
      playerMods: () => mods,
      roll: roller,
      // The live replay tap's hook (session-services-composition.ts): it must see the state before the pick.
      observeDecision: (decision, before) => {
        expect(runtime.snapshot()).toBe(before);
        seen.push({ kind: decision.kind, appliedBefore: applied.length });
      },
      transitionPorts: {
        applyUpgrade: (choice) => applied.push(choice.id),
        tierUp: () => undefined,
        emitLoadout: () => undefined,
        rewardEffect: () => undefined,
        consumeInput: () => undefined,
        resetUi: () => undefined,
        setScreen: () => undefined,
        startNextWave: () => undefined,
        requestPointer: () => undefined,
      },
    });
    runtime.openDraft();
    runtime.reroll();
    runtime.selectDraft(0);
    expect(seen).toEqual([
      { kind: "reroll", appliedBefore: 0 },
      { kind: "draft", appliedBefore: 0 },
    ]);
    expect(applied).toHaveLength(1);
  });
  it("preserves absence and refuses unknown ranks, weapons, bosses and accessor declarations", () => {
    expect(readSeedRaceRun(undefined)).toBeUndefined();
    let reads = 0;
    expect(() =>
      readSeedRaceRun({
        get role() {
          reads++;
          return "reference";
        },
      }),
    ).toThrow();
    expect(reads).toBe(0);
  });
});

describe("Race source category", () => {
  it.each(["reference", "challenger"] as const)(
    "retains %s recordings without economy, ordinary publication or ordinary-best eligibility",
    (role) => {
      const reference = declareSeedRace({
        format: "tear-seed-race",
        version: 1,
        mode: "endless",
        difficulty: "normal",
        weapon: "sword",
        boss: "shuffle",
        seed: 117,
        metaRanks: {},
        variantDiscovery: [],
        headstartId: null,
        initialBuildHash: "1".repeat(16),
        baselineHash: "2".repeat(16),
        build: { version: "1", revision: "r", target: "test", rulesetVersion: "v", contentHash: "c", configHash: "f" },
        draft: spec,
      });
      const race =
        role === "reference"
          ? reference
          : requireRaceValue(
              readSeedRaceRun({
                ...reference,
                role,
                source: { id: "source", root: "3".repeat(16), manifestHash: "4".repeat(16) },
              }),
            );
      const run = {
        seedRace: race,
        mode: "endless" as const,
        diff: "normal" as const,
        coinMod: 1,
        wave: 3,
        score: 1200,
        runTime: 20,
        waveTime: 2,
        waveKills: 3,
        wavePeak: 1,
        waveLog: [],
        weaponId: "sword",
        damagedThisRun: false,
      };
      const addCoins = vi.fn(),
        addProfileStat = vi.fn();
      const economy = createLiveEconomyRuntime({
        run: () => run,
        playerMods: () => ({ owned: {} }),
        remoteCoinMultiplier: () => 1,
        meta: { coins: () => 55, level: () => 0, addCoins },
        shop: [],
        shopId: () => "",
        achievementTracking: () => true,
        addProfileStat,
      });
      expect(economy.awardCoins(1200)).toBe(0);
      expect(addCoins).not.toHaveBeenCalled();
      expect(addProfileStat).not.toHaveBeenCalled();
      const submitScore = vi.fn(),
        publishReplay = vi.fn(),
        endRecord = vi.fn(() => Promise.resolve(null));
      void new LiveRecordingController({
        snapshot: () => run,
        endRecord,
        recordEnded: () => undefined,
        submitScore,
        publishReplay,
        linkReplay: vi.fn(),
        markShared: vi.fn(),
      }).finish(false);
      // A race run's record is kept on this device like any run; it is never entered or published.
      expect(endRecord).toHaveBeenCalledWith(false);
      expect(submitScore).not.toHaveBeenCalled();
      expect(publishReplay).not.toHaveBeenCalled();
    },
  );
});

function requireRaceValue<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Race fixture value unavailable");
  return value;
}
