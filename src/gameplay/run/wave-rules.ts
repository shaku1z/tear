import { gauntletBossScale, gauntletLabel, gauntletWave } from "./gauntlet-trials";
import type { RunMode } from "./session";

export interface WaveDescription {
  readonly wave: number;
  readonly bossWave: boolean;
  readonly campaignStage: number | null;
  readonly endlessBiome: number | null;
  readonly miniBossWave: boolean;
  readonly hordeWave: boolean;
  /** Gauntlet only: the trial index (from 0) this wave belongs to. */
  readonly gauntletTrial: number | null;
}

export interface DescribeWaveOptions {
  readonly mode: RunMode;
  readonly wave: number;
  readonly configuredWaves?: number;
  readonly bossOnly?: boolean;
}

export function describeWave(options: DescribeWaveOptions): WaveDescription {
  const { mode, wave } = options;
  if (!Number.isSafeInteger(wave) || wave < 1) throw new RangeError("wave must be a positive integer");
  const configuredWaves = options.configuredWaves ?? 0;
  let bossWave =
    mode === "campaign"
      ? wave % 10 === 0
      : Boolean(options.bossOnly) || (configuredWaves > 0 && wave > configuredWaves);
  const trial = mode === "gauntlet" ? gauntletWave(wave) : null;
  if (trial !== null) bossWave = trial.boss;
  const endless = mode === "endless";
  const miniBossWave = endless && wave > 1 && wave % 10 === 0;
  const hordeWave = endless && !bossWave && !miniBossWave && wave > 3 && wave % 5 === 0;
  return Object.freeze({
    wave,
    bossWave,
    campaignStage: mode === "campaign" ? Math.floor((wave - 1) / 10) : null,
    endlessBiome: endless ? Math.floor((wave - 1) / 5) : null,
    miniBossWave,
    hordeWave,
    gauntletTrial: trial?.trial ?? null,
  });
}

/**
 * How a fight grows with each player after the first (MULTIPLAYER_PLAN.md step 2, PR 5c): enemy count first,
 * then a little health. A boss or mini-boss, which cannot come in greater numbers, takes `bossHealth` instead.
 */
export const TEAM_SCALING = Object.freeze({ enemyCount: 0.6, enemyHealth: 0.15, bossHealth: 0.7 });

/** The multiplier `perPlayer` gives a team of `players`: 1 for one player. */
export function teamScale(players: number, perPlayer: number): number {
  return 1 + Math.max(0, players - 1) * perPlayer;
}

export interface BossScalingOptions {
  readonly mode: RunMode;
  readonly wave: number;
  readonly bossesBeaten: number;
  readonly campaignStage: number;
  readonly placeholderBoss: boolean;
  readonly difficultyHp: number;
}

export interface BossScaling {
  readonly health: number;
  readonly contactDamage: number;
}

export function bossScaling(options: BossScalingOptions): BossScaling {
  let structuralHealth = 1;
  let contactDamage = 1;
  if (options.mode === "campaign" && options.campaignStage > 0 && options.placeholderBoss) {
    structuralHealth = 1 + options.campaignStage * 0.6;
  } else if (options.mode === "gauntlet") {
    const scale = gauntletBossScale(gauntletWave(options.wave).trial);
    structuralHealth = scale.health;
    contactDamage = scale.damage;
  } else if (options.mode === "bossonly") {
    structuralHealth = 1 + options.wave * 0.12 + options.bossesBeaten * 0.06;
    contactDamage = 1 + options.wave * 0.05;
  }
  return Object.freeze({ health: structuralHealth * options.difficultyHp, contactDamage });
}

/**
 * The name of the wave in play, as the HUD and the wave banner show it: "WAVE 7", "BOSS",
 * or in the Gauntlet "TRIAL 2/6 · ROUND 1/2" and "TRIAL 2/6 · BOSS".
 */
export function waveTitle(mode: string, wave: number, bossWave: boolean, trialCount = 0): string {
  if (mode === "gauntlet" && trialCount > 0 && wave >= 1) return gauntletLabel(wave, trialCount);
  return bossWave ? "BOSS" : `WAVE ${String(wave)}`;
}

/**
 * The opening grace: how long, from the moment a wave goes live, the enemies it spawns close in without
 * attacking. It opens a run's first wave and any wave that follows a story, in every mode. A boss wave has
 * none: the boss's entrance is its opening.
 */
export const OPENING_GRACE_SECONDS = 3;

/** The grace a wave opens with, in seconds; zero for a wave that has none. */
export function openingGrace(wave: Readonly<{ wave: number; followsStory: boolean; bossWave: boolean }>): number {
  return !wave.bossWave && (wave.wave === 1 || wave.followsStory) ? OPENING_GRACE_SECONDS : 0;
}

/** What is left of the live wave's opening grace, in seconds. A run that never recorded one has none. */
export function openingGraceRemaining(run: Readonly<{ waveGrace?: number; waveTime?: number }>): number {
  return Math.max(0, (run.waveGrace ?? 0) - (run.waveTime ?? 0));
}
