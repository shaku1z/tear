import { describe, expect, it, vi } from "vitest";
import { completeEnemySpawn, constructLiveEnemy, type LiveSpawnEnemy } from "../../src/gameplay/run/live-enemy-spawn";

function enemy(overrides: Partial<LiveSpawnEnemy> = {}): LiveSpawnEnemy {
  return {
    kind: "charger",
    x: 0,
    y: 0,
    hp: 100,
    maxHp: 100,
    hh: 20,
    radius: 12,
    color: "#f00",
    contactDmg: 10,
    ...overrides,
  };
}

function port(overrides: Record<string, unknown> = {}) {
  const installed: LiveSpawnEnemy[] = [];
  const recorded: unknown[] = [];
  const base = {
    random: { next: vi.fn().mockReturnValueOnce(0.5).mockReturnValueOnce(0.75) },
    run: () => ({ mode: "endless" as const, wave: 4, bossesBeaten: 0, diffHp: 1.5, waveKinds: ["ranged"] }),
    campaignStage: () => 0,
    contentWave: () => 4,
    groundSpawn: () => ({ x: 120, y: 500 }),
    applyPreset: vi.fn(),
    rollVariant: vi.fn(() => ({
      id: "swift",
      name: "Swift",
      weight: 1,
      apply: () => undefined,
    })),
    applyVariant: vi.fn(),
    rollAffixes: vi.fn(),
    arrivalEffect: vi.fn(),
    recordSpawn: vi.fn((...args: unknown[]) => {
      recorded.push(args);
    }),
    install: vi.fn((value: LiveSpawnEnemy) => {
      installed.push(value);
    }),
    ...overrides,
  };
  return { base, installed, recorded };
}

describe("live enemy spawn", () => {
  it("constructs authored ground, air, support, boss and miniboss families", () => {
    const create = (kind: string): LiveSpawnEnemy => enemy({ kind });
    const beginBossPresentation = vi.fn();
    const construction = {
      sideSpawn: () => 42,
      createGround: vi.fn((kind: string) => create(kind)),
      createAir: vi.fn((kind: string, x: number, y: number) => enemy({ kind, x, y })),
      createSupport: vi.fn((kind: string) => create(kind)),
      createBoss: vi.fn((id?: string) =>
        enemy({
          kind: "boss",
          isBoss: true,
          isMirrorBoss: true,
          ...(id === undefined ? {} : { bossId: id }),
          bossName: "Echo",
        }),
      ),
      beginBossPresentation,
    };

    expect(constructLiveEnemy({ type: "charger" }, construction).kind).toBe("charger");
    expect(constructLiveEnemy({ type: "flyer" }, construction)).toMatchObject({ kind: "flyer", x: 42, y: 200 });
    expect(constructLiveEnemy({ type: "wraith" }, construction)).toMatchObject({ kind: "wraith", x: 42, y: 220 });
    expect(constructLiveEnemy({ type: "mender" }, construction).kind).toBe("mender");
    expect(constructLiveEnemy({ type: "rootbinder" }, construction).kind).toBe("rootbinder");
    expect(constructLiveEnemy({ type: "rimehound" }, construction).kind).toBe("rimehound");
    const boss = constructLiveEnemy({ type: "boss" }, construction);
    expect(boss._live).toBe(true);
    expect(beginBossPresentation).toHaveBeenCalledWith(boss);
    const mini = constructLiveEnemy({ type: "miniboss", bossId: "echo" }, construction);
    expect(mini).toMatchObject({ hp: 40, maxHp: 40, isMiniBoss: true, bossName: "◇ Echo", _live: true });
    expect(beginBossPresentation).toHaveBeenCalledTimes(1);
  });

  it("applies regular scaling, authored variation, navigation and replay invariants once", () => {
    const target = enemy({ variantName: "Swift" });
    const { base, installed } = port();
    completeEnemySpawn(target, { type: "charger", hpScale: 2, dmgScale: 1.5 }, base);

    expect(target).toMatchObject({
      hp: 200,
      maxHp: 200,
      hpDisplay: 200,
      contactDmg: 15,
      dmgScale: 1.5,
      x: 120,
      y: 500,
      canClimb: true,
      climber: true,
      climbApt: 0.75,
      spawnT: 0.35,
    });
    expect(base.applyVariant).toHaveBeenCalledWith(target, expect.objectContaining({ id: "swift" }));
    expect(base.rollAffixes).toHaveBeenCalledWith(target, 4);
    expect(base.recordSpawn).toHaveBeenCalledWith(target, "charger", { vn: "Swift", b: "" });
    expect(installed).toEqual([target]);
  });

  it("gives a plain spawn its scaling and its variant and no affixes", () => {
    const { base } = port();
    const target = enemy();
    completeEnemySpawn(target, { type: "charger", hpScale: 2, plain: true }, base);
    expect(target.maxHp).toBe(200);
    expect(base.applyVariant).toHaveBeenCalledTimes(1);
    expect(base.rollAffixes).not.toHaveBeenCalled();
    expect(base.applyPreset).not.toHaveBeenCalled();
  });

  it("applies structural and difficulty boss scaling without regular affixes", () => {
    const target = enemy({ kind: "boss", hp: 1000, maxHp: 1000, isBoss: true, bossId: "warden", bossName: "Warden" });
    const { base } = port({ run: () => ({ mode: "gauntlet" as const, wave: 9, bossesBeaten: 2, diffHp: 1.5 }) });
    completeEnemySpawn(target, { type: "boss" }, base);

    // Third trial's boss: HP ×(1 + 0.12 × 2) × difficulty 1.5, contact ×(1 + 0.05 × 2).
    expect(target.hp).toBeCloseTo(1860);
    expect(target.contactDmg).toBeCloseTo(11);
    expect(base.applyVariant).not.toHaveBeenCalled();
    expect(base.rollAffixes).not.toHaveBeenCalled();
    expect(base.recordSpawn).toHaveBeenCalledWith(target, "boss", { vn: "", b: "warden" });
  });

  it("gives a boss its team's health on top of its scaling (wave-planner `bossTeamScale`)", () => {
    const target = enemy({ kind: "boss", hp: 1000, maxHp: 1000, isBoss: true, bossId: "warden", bossName: "Warden" });
    const { base } = port({ run: () => ({ mode: "gauntlet" as const, wave: 9, bossesBeaten: 2, diffHp: 1.5 }) });
    completeEnemySpawn(target, { type: "boss", hpScale: 1.7 }, base);

    expect(target.hp).toBeCloseTo(1860 * 1.7);
    expect(target.maxHp).toBeCloseTo(1860 * 1.7);
    expect(target.contactDmg).toBeCloseTo(11);
  });

  it("passes authored stage context and restores a selected identity without rerolling", () => {
    const target = enemy();
    const { base } = port({
      run: () => ({ mode: "campaign" as const, wave: 6, stageId: "verdant-sanctum" as const }),
      contentWave: () => 6,
      rollVariant: vi.fn(() => null),
    });
    completeEnemySpawn(target, { type: "charger" }, base);
    expect(base.rollVariant).toHaveBeenCalledWith(
      "charger",
      6,
      expect.objectContaining({
        stageId: "verdant-sanctum",
        localWave: 6,
        globalWave: 6,
        mode: "campaign",
      }),
    );

    const restored = enemy();
    completeEnemySpawn(restored, { type: "charger", variantId: "briar-stalker" }, base);
    expect(base.rollVariant).toHaveBeenCalledTimes(1);
    expect(base.applyVariant).toHaveBeenLastCalledWith(restored, expect.objectContaining({ id: "briar-stalker" }));
  });

  it("rejects an unknown serialized identity before installing the enemy", () => {
    const target = enemy();
    const { base, installed } = port();
    expect(() => completeEnemySpawn(target, { type: "charger", variantId: "seedcaster" }, base)).toThrow(
      /unknown variant/u,
    );
    expect(installed).toHaveLength(0);
  });

  it("passes persisted discovery authority through the production spawn context", () => {
    const target = enemy();
    const { base } = port({
      run: () => ({
        mode: "endless" as const,
        wave: 20,
        stageId: "grounds" as const,
        variantDiscovery: ["briar-stalker"],
      }),
      rollVariant: vi.fn(() => null),
    });
    completeEnemySpawn(target, { type: "charger" }, base);
    expect(base.rollVariant).toHaveBeenCalledWith(
      "charger",
      4,
      expect.objectContaining({
        discoveredVariantIds: ["briar-stalker"],
      }),
    );
  });
});
