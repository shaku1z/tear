import type {
  CardView,
  DraftCardView,
  GameoverScreenView,
  PausedScreenView,
  ProgressView,
  ResultLogView,
  WinScreenView,
} from "./screens/contracts";

export interface UpgradePresentationSource {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly cat: string;
  readonly unique?: boolean;
  readonly tiers?: readonly Readonly<{ desc: string }>[];
}
export interface UpgradeCategoryPresentation {
  readonly name: string;
  readonly color: string;
}
export interface UpgradePresentationState {
  readonly owned: Readonly<Record<string, number>>;
  readonly tier: Readonly<Record<string, number>>;
}
export interface ResultLogSource {
  readonly wave: string | number;
  readonly time?: number;
  readonly kills?: number;
  readonly peak?: number;
  readonly died?: boolean;
}

/** A Gauntlet run's result, in display units: the result screens word it. */
export interface GauntletResultSource {
  readonly trialsCleared: number;
  readonly trialCount: number;
  /** The boss of the trial the run reached. */
  readonly bossName: string;
  readonly seconds: number;
  readonly hits: number;
  readonly best: Readonly<{ seconds: number; hits: number }> | null;
  readonly newBest: boolean;
}

const hitsLabel = (hits: number): string => `${String(hits)} ${hits === 1 ? "hit" : "hits"}`;

function gauntletBestLine(result: GauntletResultSource, formatTime: (seconds: number) => string): string | undefined {
  if (result.newBest) return "★ NEW BEST";
  return result.best === null ? undefined : `best: ${formatTime(result.best.seconds)} · ${hitsLabel(result.best.hits)}`;
}

export function fortuneDraftDescription(owned: number): string {
  const next = Math.min(5, owned + 1);
  const multiplier = 1 + 0.12 * next + (next >= 3 ? 0.25 : 0) + (next >= 5 ? 0.35 : 0);
  if (next < 3) return "+12% final coins. PROSPERITY unlocks at 3 stacks (×1.61).";
  if (next === 3) return `+12% final coins and unlock PROSPERITY: ×${multiplier.toFixed(2)} total coins.`;
  if (next < 5) return "+12% final coins. JACKPOT unlocks at 5 stacks (×2.20).";
  return `+12% final coins and unlock JACKPOT: ×${multiplier.toFixed(2)} total coins.`;
}

export function buildDraftCard(
  upgrade: UpgradePresentationSource,
  state: UpgradePresentationState,
  categories: Readonly<Record<string, UpgradeCategoryPresentation>>,
  fallback: UpgradeCategoryPresentation,
  badge: string | Readonly<{ label: string; color: string }>,
  specialColor: string,
): DraftCardView {
  const category = categories[upgrade.cat] ?? fallback;
  const owned = state.owned[upgrade.id] ?? 0;
  const badgeLabel = typeof badge === "string" ? badge : badge.label;
  return Object.freeze({
    id: upgrade.id,
    label: upgrade.name,
    description: upgrade.id === "fortune" ? fortuneDraftDescription(owned) : upgrade.desc,
    owned,
    badge: badgeLabel,
    category: category.name,
    accent: upgrade.tiers === undefined ? category.color : specialColor,
    ...(typeof badge === "string" ? {} : { badgeColor: badge.color }),
  });
}

export function buildAbilityCards(
  upgrades: readonly UpgradePresentationSource[],
  state: UpgradePresentationState,
  categories: Readonly<Record<string, UpgradeCategoryPresentation>>,
  fallback: UpgradeCategoryPresentation,
  categoryOrder: readonly string[],
  specialColor: string,
): readonly CardView[] {
  return upgrades
    .filter((upgrade) => (state.owned[upgrade.id] ?? 0) > 0)
    .sort(
      (left, right) =>
        Number(right.tiers !== undefined) - Number(left.tiers !== undefined) ||
        categoryOrder.indexOf(left.cat) - categoryOrder.indexOf(right.cat),
    )
    .map((upgrade) => {
      const category = categories[upgrade.cat] ?? fallback;
      const tiers = upgrade.tiers;
      const special = tiers !== undefined,
        tier = state.tier[upgrade.id] ?? 1;
      const owned = state.owned[upgrade.id] ?? 1;
      const base = {
        id: upgrade.id,
        label: upgrade.name,
        description: tiers !== undefined && tier > 1 ? (tiers[tier - 2]?.desc ?? upgrade.desc) : upgrade.desc,
        accent: special ? specialColor : category.color,
      };
      return special
        ? Object.freeze({ ...base, tier, footer: "TIER " + String(tier) + " / " + String(tiers.length + 1) })
        : Object.freeze({ ...base, owned, footer: upgrade.unique ? "UNIQUE" : "\u00d7" + String(owned) });
    });
}

export function buildResultLog(
  log: readonly ResultLogSource[],
  peakColor?: (peak: number) => string,
): readonly ResultLogView[] {
  return log.map((entry) =>
    Object.freeze({
      wave: String(entry.wave),
      time: (entry.time ?? 0).toFixed(1) + "s",
      kills: entry.kills ?? 0,
      peak: "\u00d7" + String(entry.peak ?? 1),
      died: entry.died === true,
      ...(peakColor === undefined ? {} : { peakColor: peakColor(entry.peak ?? 1) }),
    }),
  );
}

export function buildTierCards(
  upgrades: readonly UpgradePresentationSource[],
  state: UpgradePresentationState,
  categories: Readonly<Record<string, UpgradeCategoryPresentation>>,
  fallback: UpgradeCategoryPresentation,
  nextDescription: (upgrade: UpgradePresentationSource) => string,
): readonly DraftCardView[] {
  return upgrades.map((upgrade) => {
    const category = categories[upgrade.cat] ?? fallback,
      next = (state.tier[upgrade.id] ?? 1) + 1;
    return Object.freeze({
      id: upgrade.id,
      label: upgrade.name,
      description: nextDescription(upgrade),
      category: category.name,
      accent: category.color,
      tier: next - 1,
      nextTier: next,
    });
  });
}

export interface ProgressSource {
  readonly label: string;
  readonly current: number;
  readonly goal: number;
  readonly done: boolean;
  readonly reward?: string;
  readonly detail?: string;
  readonly kind?: "daily" | "achievement";
  readonly barColor?: string;
  readonly labelColor?: string;
}
export function buildRunProgressRows(
  dailies: readonly ProgressSource[],
  earned: readonly ProgressSource[],
  locked: readonly ProgressSource[],
): readonly ProgressView[] {
  const tagged = [
    ...dailies.map((row) => ({ ...row, kind: row.kind ?? ("daily" as const) })),
    ...[...earned, ...locked].map((row) => ({ ...row, kind: row.kind ?? ("achievement" as const) })),
  ];
  return tagged.slice(0, dailies.length + 5).map((row) =>
    Object.freeze({
      label: row.label,
      current: row.current,
      goal: row.goal,
      done: row.done,
      kind: row.kind,
      ...(row.detail === undefined ? {} : { detail: row.detail }),
      ...(row.barColor === undefined ? {} : { barColor: row.barColor }),
      ...(row.labelColor === undefined ? {} : { labelColor: row.labelColor }),
    }),
  );
}

export interface AchievementProgressSource {
  readonly id: string;
  readonly name: string;
}
export function buildRunProgressSnapshot(input: {
  readonly dailies: readonly ProgressSource[];
  readonly achievementIds: readonly string[];
  readonly runAchievementIds: readonly string[];
  readonly achievements: readonly AchievementProgressSource[];
  readonly byId: (id: string) => AchievementProgressSource | undefined;
  readonly unlocked: (id: string) => boolean;
  readonly progress: (achievement: AchievementProgressSource) => number;
  readonly progressText: (achievement: AchievementProgressSource) => string;
  readonly shardsFor: (achievement: AchievementProgressSource) => number;
  readonly coinsFor: (achievement: AchievementProgressSource) => number;
  readonly rarityColor?: (achievement: AchievementProgressSource) => string;
}): readonly ProgressView[] {
  const earned = input.achievementIds
    .filter((id) => !input.runAchievementIds.includes(id))
    .flatMap((id) => {
      const achievement = input.byId(id);
      return achievement === undefined ? [] : [achievement];
    });
  const locked = input.achievements
    .filter((achievement) => !input.unlocked(achievement.id))
    .sort((left, right) => input.progress(right) - input.progress(left));
  // source drawRunProgressPanel colors: earned rows take the rarity color, locked rows
  // keep the teal bar over ink labels; daily rows flip to green once done.
  const project = (achievement: AchievementProgressSource, isEarned: boolean): ProgressSource => ({
    label: (isEarned ? "✓ " : "") + achievement.name,
    current: input.progress(achievement),
    goal: 1,
    done: isEarned,
    detail: isEarned
      ? `◆ +${String(input.shardsFor(achievement))}  +${String(input.coinsFor(achievement))}c`
      : input.progressText(achievement),
    barColor: isEarned ? (input.rarityColor?.(achievement) ?? "#0f9fb0") : "#0f9fb0",
    ...(isEarned && input.rarityColor !== undefined ? { labelColor: input.rarityColor(achievement) } : {}),
  });
  const dailies = input.dailies.map((row) => ({
    ...row,
    ...(row.barColor === undefined && row.done ? { barColor: "#2f9e6b", labelColor: "#2f9e6b" } : {}),
  }));
  return buildRunProgressRows(
    dailies,
    earned.map((entry) => project(entry, true)),
    locked.map((entry) => project(entry, false)),
  );
}

export function buildPausedSnapshot(input: {
  readonly summary?: string;
  readonly online?: PausedScreenView["online"];
  readonly abilities: readonly CardView[];
  readonly progress: readonly ProgressView[];
}): PausedScreenView {
  return Object.freeze({
    id: "paused",
    ...(input.summary === undefined ? {} : { runSummary: input.summary }),
    ...(input.online === undefined ? {} : { online: input.online }),
    abilities: input.abilities,
    progress: input.progress,
  });
}

/** The raced run's totals beside the racer's (replay PR 9). */
export interface RaceResultSource {
  readonly score: number;
  readonly wave: number;
}

/** The results line of a race: the racer's score and wave beside the raced replay's. */
export function raceResultLine(you: RaceResultSource, replay: RaceResultSource): string {
  const side = (who: string, run: RaceResultSource) =>
    `${who} ${run.score.toLocaleString("en-US")} PTS · WAVE ${String(run.wave)}`;
  return `RACE   ·   ${side("YOU", you)}   ·   ${side("REPLAY", replay)}`;
}

export function buildGameoverSnapshot(input: {
  readonly wave: number;
  readonly score: number;
  readonly time: number;
  readonly isNew: boolean;
  readonly best?: Readonly<{ wave: number; score: number }>;
  readonly earned: number;
  readonly coins: number;
  readonly replayAvailable: boolean;
  readonly abilities: readonly CardView[];
  readonly progress: readonly ProgressView[];
  readonly log: readonly ResultLogView[];
  readonly formatTime: (seconds: number) => string;
  readonly gauntlet?: GauntletResultSource;
  /** In a race, the raced replay's totals. */
  readonly race?: RaceResultSource;
}): GameoverScreenView {
  const gauntlet = input.gauntlet;
  const race = input.race === undefined ? {} : { race: raceResultLine(input, input.race) };
  if (gauntlet !== undefined) {
    const reached = `trial ${String(Math.min(gauntlet.trialCount, gauntlet.trialsCleared + 1))}/${String(gauntlet.trialCount)}`;
    const best = gauntletBestLine({ ...gauntlet, newBest: false }, input.formatTime);
    return Object.freeze({
      id: "gameover",
      summary: `${reached}   ·   ${gauntlet.bossName.toLowerCase()}   ·   ${String(input.score)} pts   ·   ${input.formatTime(input.time)}`,
      isNew: false,
      ...(best === undefined ? {} : { best }),
      earned: input.earned,
      coins: input.coins,
      replayAvailable: input.replayAvailable,
      celebrate: input.score > 0,
      abilities: input.abilities,
      progress: input.progress,
      log: input.log,
      ...race,
    });
  }
  return Object.freeze({
    id: "gameover",
    summary: `wave ${String(input.wave)}   ·   ${String(input.score)} pts   ·   ${input.formatTime(input.time)}`,
    // A first scoreless run is technically a record but celebrating 0 points reads as broken.
    isNew: input.isNew && input.score > 0,
    ...(input.best === undefined
      ? {}
      : { best: `best: wave ${String(input.best.wave)} · ${String(input.best.score)} pts` }),
    earned: input.earned,
    coins: input.coins,
    replayAvailable: input.replayAvailable,
    celebrate: input.score > 0,
    abilities: input.abilities,
    progress: input.progress,
    log: input.log,
    ...race,
  });
}

export function buildWinSnapshot(input: {
  readonly campaign: boolean;
  readonly score: number;
  /** The run's last wave, for the race line. */
  readonly wave: number;
  /** In a race, the raced replay's totals. */
  readonly race?: RaceResultSource;
  readonly time: number;
  readonly isNew: boolean;
  readonly earned: number;
  readonly coins: number;
  readonly difficulty: string;
  readonly log: readonly ResultLogView[];
  readonly formatTime: (seconds: number) => string;
  readonly gauntlet?: GauntletResultSource;
}): WinScreenView {
  const gauntlet = input.gauntlet;
  const best = gauntlet === undefined ? undefined : gauntletBestLine(gauntlet, input.formatTime);
  return Object.freeze({
    id: "win",
    campaign: input.campaign,
    ...(gauntlet === undefined
      ? {}
      : {
          title: "GAUNTLET CLEARED",
          headline: [
            `${String(gauntlet.trialCount)} trials`,
            input.formatTime(gauntlet.seconds),
            hitsLabel(gauntlet.hits),
            ...(best === undefined ? [] : [best]),
          ].join("   ·   "),
        }),
    score: input.score,
    time: input.formatTime(input.time),
    isNew: input.isNew && input.score > 0,
    earned: input.earned,
    coins: input.coins,
    difficulty: input.difficulty,
    log: input.log,
    ...(input.race === undefined ? {} : { race: raceResultLine(input, input.race) }),
  });
}
