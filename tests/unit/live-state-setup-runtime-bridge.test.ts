import { describe, expect, it, vi } from "vitest";

import type { GameEnemy, GamePlayer, GameRun } from "../../src/gameplay/runtime/game-runtime-state";
import { createLiveStateSetupRuntimeBridge } from "../../src/app/engineering/state-setup-runtime-bridge";
import type { BossIntroState } from "../../src/app/world/game-host-state";
import { advanceBossIntro } from "../../src/gameplay/run/boss-encounter";
import { decodeTearCodecValue } from "../../src/app/world/detached/world-hydrator";
import { INACTIVE_CINEMATIC_DIRECTOR_STATE_V1 } from "../../src/gameplay/runtime/cinematic-director";
import { initialRunLifecycleSnapshot } from "../../src/gameplay/run/lifecycle";
import { arrivalBanner, stepStageBeat, type StageBeat } from "../../src/gameplay/stage-beat";

function campaignRun(): GameRun {
  return {
    mode: "campaign",
    wave: 1,
    _biomeIdx: 0,
    isBossWave: false,
  } as unknown as GameRun;
}

/** The staged player the candidate run belongs to; these checks read only its upgrades. */
function candidatePlayer(): GamePlayer {
  return { mods: { owned: {}, tier: {} } } as unknown as GamePlayer;
}

const transient = Object.freeze({
  hitStop: 0,
  shake: 0,
  timeScale: 1,
  slowmo: 0,
  zoom: 1,
  flash: 0,
  bannerT: 0,
  dashGhostT: 0,
  landingV: 0,
  wasDashing: false,
  wasSwinging: false,
  wasOnGround: true,
  worldZoom: 1,
  worldZoomTarget: 1,
  throwCd: 0,
  rankPopT: 0,
  rankPopText: "",
});

describe("live State Setup runtime bridge", () => {
  it("restores hydrated boss intro ownership and completes on the simulation clock", () => {
    const bossData = { isBoss: true, introT: 1, hp: 100, maxHp: 100, dead: false, dying: false };
    const oldBoss = { ...bossData } as GameEnemy;
    const restoredBoss = { ...bossData } as GameEnemy;
    const intro = { boss: oldBoss, delay: 0, t: 0, dur: 1 };
    const restoreBossIntro = vi.fn<(value: BossIntroState | null) => void>();
    const beat = stepStageBeat(arrivalBanner({ bossName: "ALDRIC", epithet: "THE BERSERKER KING", color: "#c33" }));
    const restoreStageBeat = vi.fn<(value: StageBeat | null) => void>();
    const options = {
      captureTransient: () => transient,
      restoreTransient: vi.fn(),
      captureLifecycle: initialRunLifecycleSnapshot,
      restoreLifecycle: vi.fn(),
      captureCinemaProtection: () => ({ active: false, lastMode: null }),
      restoreCinemaProtection: vi.fn(),
      captureStageBanner: () => ({ name: "", seconds: 0 }),
      restoreStageBanner: vi.fn(),
      captureBossIntro: () => intro,
      restoreBossIntro,
      captureStageBeat: () => beat,
      restoreStageBeat,
      cinema: {
        captureState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        validateState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        restoreState: vi.fn(),
      },
    };
    const bridge = createLiveStateSetupRuntimeBridge(options);
    expect(bridge.capture().bossIntro).toEqual(intro);
    expect(bridge.capture().stageBeat).toEqual(beat);
    const hydratedIntro = decodeTearCodecValue(
      { delay: 0, t: 0, dur: 1, boss: { $ref: "boss-1" } },
      new Map([["boss-1", restoredBoss]]),
    ) as BossIntroState;
    const snapshot = { ...bridge.capture(), bossIntro: hydratedIntro, cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1 };
    expect(() => {
      bridge.validate(snapshot, campaignRun(), candidatePlayer(), [restoredBoss]);
    }).not.toThrow();
    expect(() => {
      bridge.validate(snapshot, campaignRun(), candidatePlayer(), [oldBoss]);
    }).toThrow(/not owned/);
    expect(() => {
      bridge.validate({ ...snapshot, bossIntro: null }, campaignRun(), candidatePlayer(), [restoredBoss]);
    }).toThrow(/missing its intro binding/);
    expect(() => {
      bridge.validate({ ...snapshot, bossIntroVersion: 3 }, campaignRun(), candidatePlayer(), [restoredBoss]);
    }).toThrow(/unsupported/);
    // A version 1 clock counted the slowed arrival; it is refused by name.
    expect(() => {
      bridge.validate({ ...snapshot, bossIntroVersion: 1 }, campaignRun(), candidatePlayer(), [restoredBoss]);
    }).toThrow(/slowed arrival before ruleset v24/);
    expect(() => {
      bridge.validate({ ...snapshot, stageBeat: { ...beat, age: 138 } }, campaignRun(), candidatePlayer(), [
        restoredBoss,
      ]);
    }).toThrow(/Invalid stage beat/);
    expect(() => {
      bridge.validate(
        { ...snapshot, bossIntro: { ...hydratedIntro, t: Number.NaN } },
        campaignRun(),
        candidatePlayer(),
        [restoredBoss],
      );
    }).toThrow(/invalid timers/);
    expect(restoreBossIntro).not.toHaveBeenCalled();
    bridge.restore(snapshot);
    expect(restoreBossIntro).toHaveBeenCalledWith(hydratedIntro);
    expect(restoreBossIntro.mock.calls[0]?.[0]?.boss).toBe(restoredBoss);
    expect(restoreBossIntro.mock.calls[0]?.[0]?.boss).not.toBe(oldBoss);
    expect(restoreStageBeat).toHaveBeenCalledWith(beat);
    let liveIntro = restoreBossIntro.mock.calls[0]?.[0] ?? null;
    // The restored arrival runs on the restored boss: 120 ticks at 1/120 s, at full speed.
    let ticks = 0;
    while (liveIntro !== null && ticks < 240) {
      ticks++;
      if (!advanceBossIntro(liveIntro, 1 / 120)) liveIntro = null;
    }
    expect(ticks).toBe(120);
    expect(liveIntro).toBeNull();
    expect(restoredBoss.introT).toBe(0);
    expect(oldBoss.introT).toBe(1);
    bridge.restore({ ...bridge.capture(), bossIntro: null, cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1 });
    expect(restoreBossIntro).toHaveBeenLastCalledWith(null);
  });

  it("migrates absent banner/protection fields to canonical values during restore", () => {
    const restoreStageBanner = vi.fn();
    const restoreCinemaProtection = vi.fn();
    const clearEnvironmentRestore = vi.fn();
    const bridge = createLiveStateSetupRuntimeBridge({
      captureBossIntro: () => null,
      restoreBossIntro: vi.fn(),
      captureStageBeat: () => null,
      restoreStageBeat: vi.fn(),
      captureTransient: () => ({}),
      restoreTransient: vi.fn(),
      captureLifecycle: initialRunLifecycleSnapshot,
      restoreLifecycle: vi.fn(),
      captureCinemaProtection: () => ({ active: false, lastMode: null }),
      restoreCinemaProtection,
      captureStageBanner: () => ({ name: "", seconds: 0 }),
      restoreStageBanner,
      clearEnvironmentRestore,
      cinema: {
        captureState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        validateState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        restoreState: vi.fn(),
      },
    });
    bridge.restore({ lifecycle: initialRunLifecycleSnapshot(), cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1 });
    expect(restoreStageBanner).toHaveBeenCalledWith("", 0);
    expect(restoreCinemaProtection).toHaveBeenCalledWith({ active: false, lastMode: null });
    expect(clearEnvironmentRestore).not.toHaveBeenCalled();
  });

  it("rejects non-finite transient runtime data before commit", () => {
    const bridge = createLiveStateSetupRuntimeBridge({
      captureBossIntro: () => null,
      restoreBossIntro: vi.fn(),
      captureStageBeat: () => null,
      restoreStageBeat: vi.fn(),
      captureTransient: () => transient,
      restoreTransient: vi.fn(),
      captureLifecycle: initialRunLifecycleSnapshot,
      restoreLifecycle: vi.fn(),
      captureCinemaProtection: () => ({ active: false, lastMode: null }),
      restoreCinemaProtection: vi.fn(),
      captureStageBanner: () => ({ name: "", seconds: 0 }),
      restoreStageBanner: vi.fn(),
      cinema: {
        captureState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        validateState: () => INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
        restoreState: vi.fn(),
      },
    });
    expect(() => {
      bridge.validate(
        { ...transient, hitStop: "not-a-number", cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1 },
        campaignRun(),
        candidatePlayer(),
      );
    }).toThrow(/hitStop must be finite/);
    expect(() => {
      bridge.validate(
        {
          ...transient,
          cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
          lifecycle: {
            ...initialRunLifecycleSnapshot(),
            phase: "wave-prepared",
            sessionId: null,
            wave: 1,
            activationDeferred: true,
          },
        },
        campaignRun(),
        candidatePlayer(),
      );
    }).toThrow(/inconsistent with its phase/);
    const legacy = {
      hitStop: 0,
      shake: 0,
      timeScale: 1,
      slowmo: 0,
      zoom: 1,
      flash: 0,
      bannerT: 0,
      dashGhostT: 0,
      worldZoom: 1,
      worldZoomTarget: 1,
      throwCd: 0,
      rankPopT: 0,
      rankPopText: "",
      lifecycle: initialRunLifecycleSnapshot(),
      cinema: INACTIVE_CINEMATIC_DIRECTOR_STATE_V1,
    };
    expect(() => {
      bridge.validate(legacy, campaignRun(), candidatePlayer());
    }).not.toThrow();
  });
});
