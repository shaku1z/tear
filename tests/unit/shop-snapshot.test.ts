import { describe, expect, it } from "vitest";
import { buildShopSnapshot } from "../../src/presentation/shop-snapshot";
import { shopBrowserLayout, shopUpgradeGridHeight } from "../../src/presentation/shop-layout";

describe("shop snapshot", () => {
  it("explains optional permanent coin purchases only before any purchase evidence", () => {
    const input = {
      items: [{ id: "hp", cat: "vit", name: "HP", maxLevel: 2, desc: "health" }],
      realCoins: 75,
      displayedCoins: null,
      lifetimeEarned: 75,
      height: 900,
      scroll: 0,
      now: 0,
      level: () => 0,
      cost: () => 325,
      canBuy: () => false,
      shopBuys: 0,
      lifetimeSpent: 0,
      tab: "upgrades" as const,
    };
    const fresh = buildShopSnapshot(input).view;
    expect(fresh.onboarding).toContain("permanent upgrades");
    expect(fresh.onboarding).toContain("Buying is optional");
    expect(fresh.sections[0]?.items[0]).toMatchObject({ cost: "325c", enabled: false });
    expect(buildShopSnapshot({ ...input, level: () => 1 }).view.onboarding).toBeUndefined();
    expect(buildShopSnapshot({ ...input, shopBuys: 1 }).view.onboarding).toBeUndefined();
    expect(buildShopSnapshot({ ...input, lifetimeSpent: 325 }).view.onboarding).toBeUndefined();
  });
  it("eases the visible ledger and projects affordability", () => {
    const item = {
      id: "hp",
      cat: "vit",
      name: "HP",
      maxLevel: 2,
      desc: "health",
      now: (rank: number) => `+${String(rank * 12)} HP`,
    };
    const result = buildShopSnapshot({
      tab: "upgrades",
      desktopBrowser: { width: 1600, buttonHeight: 48, selection: { category: "vit", item: "hp" } },
      items: [item],
      realCoins: 100,
      displayedCoins: 0,
      lifetimeEarned: 200,
      height: 900,
      scroll: 0,
      now: 1,
      level: () => 1,
      cost: () => 75,
      canBuy: () => true,
    });
    expect(result.displayedCoins).toBe(18);
    expect(result.view.browser?.realCoins).toBe(100);
    expect(result.view.sections[0]?.items[0]).toMatchObject({
      id: "hp",
      enabled: true,
      cost: "75c",
      costCoins: 75,
      currentEffect: "+12 HP",
      nextEffect: "+24 HP",
    });
  });

  it("groups All by category and keeps a recalled item reachable in a narrower grid", () => {
    const items = ["fortune", "blade", "vit", "tempo"].flatMap((cat) =>
      Array.from({ length: 5 }, (_, index) => ({
        id: `${cat}-${String(index)}`,
        cat,
        name: cat,
        maxLevel: 4,
        desc: cat,
      })),
    );
    const width = 1040;
    const height = 700;
    const result = buildShopSnapshot({
      tab: "upgrades",
      desktopBrowser: {
        width,
        buttonHeight: 48,
        selection: { category: "all", item: "retired-id" },
        recall: { item: "fortune-4", scroll: 0 },
      },
      items,
      realCoins: 0,
      displayedCoins: null,
      lifetimeEarned: 0,
      height,
      scroll: 0,
      now: 0,
      level: () => 0,
      cost: () => 300,
      canBuy: () => false,
    });
    const layout = shopBrowserLayout(width, height, 48);
    expect(layout.columns).toBe(3);
    expect(result.view.browser?.categories.map(({ count }) => count)).toEqual([20, 5, 5, 5, 5]);
    expect(result.view.browser?.selection).toEqual({ category: "all", item: "fortune-4" });
    expect(result.view.browser?.upgrades.map(({ id }) => id)).toEqual(
      [...items.slice(10, 15), ...items.slice(5, 10), ...items.slice(15), ...items.slice(0, 5)].map(({ id }) => id),
    );
    expect(result.scroll).toBe(shopUpgradeGridHeight(20, 3) - (layout.listBottom - layout.listTop));
    expect(result.scroll).toBe(result.maximumScroll);
  });
});
