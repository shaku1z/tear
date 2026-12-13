import { describe, expect, it } from "vitest";
import { buildProfileSnapshot } from "../../src/presentation/profile-snapshots";
import { COSMETIC_CATALOG } from "../../src/gameplay/progression/cosmetic-catalog";
import { resolveCosmeticStyles } from "../../src/presentation/cosmetic-styles";
import type { Loadout } from "../../src/domain/cosmetic-types";

function snapshot(tab: string, wearing: Loadout = {}) {
  const input: Parameters<typeof buildProfileSnapshot>[0] = {
    cosmetics: resolveCosmeticStyles(COSMETIC_CATALOG, wearing, false),
    tab,
    tabs: [[tab, tab.toUpperCase()]],
    signedIn: false,
    firebase: false,
    canSignIn: false,
    canRename: false,
    hasCustomName: false,
    renameCooldownDays: 0,
    authRetryPrompt: false,
    signInLabel: "",
    username: "Guest",
    displayName: "",
    coins: 0,
    shards: 0,
    unlockedCount: 0,
    totalAchievements: 0,
    records: [],
    stats: [],
    message: "",
    replays: [],
    achievements: [],
    unlocked: () => false,
    categoryIcon: () => "",
    rarityColor: () => "",
    stages: [],
    bosses: [],
    stat: () => 0,
    formatTime: String,
    difficultyAccent: () => "",
  };
  return buildProfileSnapshot(input);
}
describe("Profile passport look", () => {
  it("carries no look while the player wears neither a title nor a banner", () => {
    expect(snapshot("stats").view.passport?.look).toBeUndefined();
  });

  it("carries only the worn parts: the title text and the banner colours and pattern", () => {
    expect(snapshot("stats", { title: "title_wanderer" }).view.passport?.look).toEqual({ title: "WANDERER" });
    expect(snapshot("stats", { banner: "banner_nightfall" }).view.passport?.look).toEqual({
      banner: { colors: ["#1b2130", "#7a4ff0"], pattern: "split" },
    });
  });
});
