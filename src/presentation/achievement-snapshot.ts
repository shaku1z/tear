import type { AchievementsScreenView, DailyChallengeView } from "./screens/contracts";

export interface AchievementSource {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly cat: string;
  readonly rarity: string;
}
export interface AchievementCategorySource {
  readonly name: string;
  readonly icon?: string;
  readonly color?: string;
}
export interface AchievementRaritySource {
  readonly name: string;
  readonly color: string;
}
/** ALL's colour: the gold the Achievements page has always worn. */
export const ALL_ACHIEVEMENTS_COLOR = "#e0a326";

export interface AchievementSnapshotResult {
  readonly view: AchievementsScreenView;
}

export function buildAchievementSnapshot(input: {
  readonly achievements: readonly AchievementSource[];
  readonly filter: string;
  readonly categories: Readonly<Record<string, AchievementCategorySource>>;
  readonly rarities: Readonly<Record<string, AchievementRaritySource>>;
  readonly commonRarity: AchievementRaritySource;
  readonly unlocked: (id: string) => boolean;
  readonly progress: (achievement: AchievementSource) => number;
  readonly progressText: (achievement: AchievementSource) => string;
  readonly shardsFor: (achievement: AchievementSource) => number;
  readonly coinsFor: (achievement: AchievementSource) => number;
  readonly unlockedCount: number;
  readonly shards: number;
  readonly resetsIn: string;
  readonly dailies: readonly DailyChallengeView[];
  readonly time: number;
  readonly mutedColor: string;
}): AchievementSnapshotResult {
  const all = input.achievements,
    list = input.filter === "all" ? all : all.filter((entry) => entry.cat === input.filter),
    // Each achievement is measured once a frame: the NEXT UP sort compares them many times over.
    progressOf = new Map(all.map((entry) => [entry.id, input.progress(entry)] as const)),
    progress = (entry: AchievementSource): number => progressOf.get(entry.id) ?? 0;
  const categories = ["all", ...Object.keys(input.categories)].map((id) => {
    const members = id === "all" ? all : all.filter((entry) => entry.cat === id);
    return {
      id,
      label:
        (id === "all" ? "ALL" : (input.categories[id]?.name ?? id).toUpperCase()) +
        "  " +
        String(members.filter((entry) => input.unlocked(entry.id)).length) +
        "/" +
        String(members.length),
      selected: id === input.filter,
      glyph: id === "all" ? "★" : input.categories[id]?.icon,
      accent: id === "all" ? ALL_ACHIEVEMENTS_COLOR : input.categories[id]?.color,
    };
  });
  const nextUp = all
    .filter((entry) => !input.unlocked(entry.id))
    .sort((left, right) => progress(right) - progress(left))
    .slice(0, 2)
    .map((entry) => entry.name + "  " + input.progressText(entry))
    .join(" · ");
  const view: AchievementsScreenView = {
    id: "achievements",
    category: input.filter,
    categories,
    unlocked: input.unlockedCount,
    total: all.length,
    shards: input.shards,
    resetsIn: input.resetsIn,
    dailies: input.dailies,
    nextUp,
    cards: list.map((entry) => {
      const rarity = input.rarities[entry.rarity] ?? input.commonRarity,
        category = input.categories[entry.cat];
      const unlocked = input.unlocked(entry.id);
      return {
        id: entry.id,
        label: entry.name,
        description: entry.desc,
        ...(category === undefined ? {} : { category: category.name }),
        ...(category?.icon === undefined ? {} : { glyph: category.icon }),
        badge: rarity.name,
        locked: !unlocked,
        progress: progress(entry),
        progressLabel: unlocked ? "UNLOCKED" : input.progressText(entry),
        rewardPrimary: "◆ " + String(input.shardsFor(entry)) + " SHARDS",
        rewardSecondary: "◆ " + String(input.coinsFor(entry)) + " COINS",
        rarity: entry.rarity,
        accent: unlocked ? rarity.color : input.mutedColor,
        rarityColor: rarity.color,
        ...(unlocked && entry.rarity === "legendary" ? { shimmer: (input.time * 0.35) % 1 } : {}),
        ...(unlocked ? { footer: "EARNED" } : {}),
      };
    }),
  };
  return Object.freeze({ view: Object.freeze(view) });
}
