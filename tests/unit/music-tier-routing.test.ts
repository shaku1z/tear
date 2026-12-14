import { describe, expect, it } from "vitest";
import { MUSIC_CONTEXT_SCHEMA_VERSION, type MusicContextSnapshot } from "../../src/audio/music-contracts";
import { CombatTiers, tierFromSnapshot } from "../../src/audio/stems/tier-from-snapshot";

function snapshot(scene: MusicContextSnapshot["scene"], biomeId: string): MusicContextSnapshot {
  return {
    schemaVersion: MUSIC_CONTEXT_SCHEMA_VERSION,
    sequence: 1,
    timeMs: 0,
    scene,
    modeId: "endless",
    difficultyId: "normal",
    biomeId,
    stageId: "0",
    wave: 1,
    totalWaves: 5,
    bossActive: false,
    bossId: null,
    bossPhase: null,
    playerHealthRatio: 1,
    comboRankId: "",
    playerMoving: false,
  };
}

describe("music tier routing", () => {
  it("plays the full arrangement only in the real shell", () => {
    expect(tierFromSnapshot(snapshot("main-menu", "menu"))).toBe(4);
    expect(tierFromSnapshot(snapshot("main-menu", "ruins"))).toBe(0);
  });

  it("holds a dip for one second of run time but releases immediately between waves", () => {
    const tiers = new CombatTiers();
    const quiet = { ...snapshot("combat", "ruins"), waveActive: true };
    const peak = { ...quiet, comboRankId: "TEARING!" };
    expect(tiers.read(peak)).toBe(4);
    expect(tiers.read({ ...quiet, timeMs: 100 })).toBe(4);
    expect(tiers.read({ ...peak, timeMs: 700 })).toBe(4);
    expect(tiers.read({ ...quiet, timeMs: 800 })).toBe(4);
    expect(tiers.read({ ...quiet, timeMs: 1100 })).toBe(4);
    expect(tiers.read({ ...quiet, timeMs: 1800 })).toBe(0);
    expect(tiers.read({ ...peak, timeMs: 1900 })).toBe(4);
    expect(tiers.read({ ...peak, timeMs: 2000, waveActive: false, runPhase: "reward-pending" })).toBe(0);
  });
});
