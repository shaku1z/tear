import { SHARD_SHELF, shardShelvesHeight, shelfColumns } from "./shard-shelves-snapshot";
import type { ShopBrowseSelection, ShopBrowserView, ShopScreenView } from "./screens/contracts";
import type { ShardsView } from "./screens/shard-contracts";
import { SHOP_BROWSER, shopBrowserLayout, shopUpgradeGridHeight } from "./shop-layout";

export const SHOP_CATEGORIES = Object.freeze([
  ["vit", "VITALITY"],
  ["blade", "BLADE"],
  ["tempo", "TEMPO"],
  ["fortune", "FORTUNE"],
] as const);
/** The Shop pages: coin upgrades and shard cosmetics. */
export const SHOP_TABS = Object.freeze([
  ["upgrades", "UPGRADES"],
  ["shards", "SHARDS"],
] as const);
export type ShopTab = (typeof SHOP_TABS)[number][0];
/** Shared shop list geometry (renderer and scroll bounds must agree). */
export const SHOP_LIST_TOP = 204,
  SHOP_ROW_PITCH = 88,
  SHOP_SECTION_HEAD = 24,
  SHOP_SECTION_GAP = 14;
/** The list ends where the page footer begins (pageLayout bodyBottom = height - 110). */
export const shopVisibleHeight = (height: number): number => height - 110 - SHOP_LIST_TOP;
export interface ShopItemSource {
  readonly id: string;
  readonly cat: string;
  readonly name: string;
  readonly glyph?: string;
  readonly maxLevel: number;
  readonly desc: string;
  readonly summary?: string;
  readonly now?: (level: number) => string;
}
export interface ShopSnapshotResult {
  readonly view: ShopScreenView;
  readonly displayedCoins: number;
  readonly maximumScroll: number;
  readonly scroll: number;
}
export function buildShopSnapshot(input: {
  readonly tab: ShopTab;
  readonly desktopBrowser?: Readonly<{
    selection?: ShopBrowseSelection | undefined;
    buttonHeight: number;
    width: number;
    recall?: Readonly<{ item: string | null; scroll: number }> | undefined;
  }>;
  readonly shards?: ShardsView;
  readonly items: readonly ShopItemSource[];
  readonly realCoins: number;
  readonly displayedCoins: number | null;
  readonly lifetimeEarned: number;
  readonly height: number;
  readonly scroll: number;
  readonly now: number;
  readonly shopBuys?: number;
  readonly lifetimeSpent?: number;
  readonly flash?: Readonly<{ id: string; time: number }>;
  readonly level: (id: string) => number;
  readonly cost: (item: ShopItemSource) => number;
  readonly canBuy: (item: ShopItemSource) => boolean;
}): ShopSnapshotResult {
  let displayedCoins = input.displayedCoins ?? input.realCoins;
  displayedCoins += (input.realCoins - displayedCoins) * 0.18;
  if (Math.abs(displayedCoins - input.realCoins) < 0.6) displayedCoins = input.realCoins;
  const groups = [SHOP_CATEGORIES.slice(0, 2), SHOP_CATEGORIES.slice(2)];
  const sectionHeight = (id: string): number =>
    SHOP_SECTION_HEAD + input.items.filter((item) => item.cat === id).length * SHOP_ROW_PITCH;
  const columnHeight = (categories: readonly (readonly [string, string])[]): number =>
    18 +
    categories.reduce((height, [id]) => height + sectionHeight(id), 0) +
    Math.max(0, categories.length - 1) * SHOP_SECTION_GAP;
  const legacyListHeight = () =>
    input.tab === "shards" && input.shards
      ? shardShelvesHeight(input.shards, shelfColumns(false))
      : Math.max(...groups.map(columnHeight));
  const ownedLevels = input.items.reduce((total, item) => total + input.level(item.id), 0);
  const onboarding =
    ownedLevels === 0 && input.shopBuys === 0 && input.lifetimeSpent === 0
      ? "Spend coins on permanent upgrades for future runs. Buying is optional."
      : undefined;
  const sections: ShopScreenView["sections"] = SHOP_CATEGORIES.map(([id, label]) => ({
    ...(input.desktopBrowser ? { id } : {}),
    label,
    items: input.items
      .filter((item) => item.cat === id)
      .map((item) => {
        const level = input.level(item.id),
          maximumLevel = item.maxLevel;
        const maxed = level >= maximumLevel;
        const costCoins = input.cost(item);
        const currentEffect = level || input.desktopBrowser ? item.now?.(level) : undefined;
        return {
          id: item.id,
          label: item.name,
          glyph: item.glyph ?? "◆",
          level,
          maxLevel: maximumLevel,
          description: level && currentEffect !== undefined ? "Now " + currentEffect + " · " + item.desc : item.desc,
          cost: costCoins.toLocaleString("en-US") + "c",
          enabled: !maxed && input.canBuy(item),
          flash: input.flash?.id === item.id ? Math.max(0, Math.min(1, 1 - (input.now - input.flash.time) / 0.45)) : 0,
          ...(input.desktopBrowser
            ? {
                category: id,
                summary: item.summary ?? item.desc,
                effectDescription: item.desc,
                currentEffect: level === 0 && maximumLevel === 1 ? "NOT UNLOCKED" : (currentEffect ?? "—"),
                nextEffect: maxed ? (currentEffect ?? "—") : (item.now?.(level + 1) ?? "—"),
                costCoins,
              }
            : {}),
        };
      }),
  }));
  const desktop = input.desktopBrowser;
  const layout = desktop ? shopBrowserLayout(desktop.width, input.height, desktop.buttonHeight, input.tab) : undefined;
  const browser =
    desktop && layout
      ? buildShopBrowser(
          input.tab,
          sections,
          input.shards,
          desktop.selection,
          input.realCoins,
          layout.columns,
          desktop.recall?.item,
        )
      : undefined;
  const visibleHeight = layout ? Math.max(0, layout.listBottom - layout.listTop) : shopVisibleHeight(input.height);
  const maximumScroll = Math.max(0, (browser?.listHeight ?? legacyListHeight()) - visibleHeight);
  let requestedScroll = input.scroll;
  if (desktop?.recall && browser && layout) {
    const index = browser.upgrades.findIndex((entry) => entry.id === browser.selection.item);
    if (index >= 0) {
      const top = Math.floor(index / layout.columns) * SHOP_BROWSER.slotPitch;
      const bottom = top + SHOP_BROWSER.slotPitch - SHOP_BROWSER.slotGap;
      requestedScroll = Math.max(bottom - visibleHeight, Math.min(top, desktop.recall.scroll));
    }
  }
  const scroll = Math.max(0, Math.min(maximumScroll, requestedScroll));
  const view: ShopScreenView = {
    id: "shop",
    tab: input.tab,
    tabs: SHOP_TABS.map(([id, label]) => ({ id, label, selected: id === input.tab })),
    ...(input.shards === undefined ? {} : { shards: input.shards }),
    coins: Math.round(displayedCoins),
    ...(onboarding === undefined ? {} : { onboarding }),
    ownedLevels,
    totalLevels: input.items.reduce((total, item) => total + item.maxLevel, 0),
    lifetimeEarned: input.lifetimeEarned,
    sections,
    ...(browser === undefined ? {} : { browser }),
    canScrollUp: scroll > 0,
    canScrollDown: scroll < maximumScroll,
  };
  return Object.freeze({ view: Object.freeze(view), displayedCoins, maximumScroll, scroll });
}

/** Resolves stale or missing presentation selections from the catalogue, without touching owned data. */
function buildShopBrowser(
  tab: ShopTab,
  sections: ShopScreenView["sections"],
  shards: ShardsView | undefined,
  requested: ShopBrowseSelection | undefined,
  realCoins: number,
  columns: number,
  recalledItem: string | null = null,
): ShopBrowserView {
  const cosmetic = tab === "shards" && shards !== undefined;
  const categories = cosmetic
    ? [
        ...shards.shelves.map((shelf) => ({ id: shelf.slot, label: shelf.label })),
        { id: "collections", label: "COLLECTIONS" },
        { id: "loadouts", label: "LOADOUTS" },
      ]
    : [
        { id: "all", label: "ALL", count: sections.reduce((total, section) => total + section.items.length, 0) },
        ...sections.map((section) => ({
          id: section.id ?? section.label,
          label: section.label,
          count: section.items.length,
        })),
      ];
  const category = categories.find((entry) => entry.id === requested?.category)?.id ?? categories[0]?.id ?? "";
  const upgrades = cosmetic
    ? []
    : sections.filter((section) => category === "all" || section.id === category).flatMap((section) => section.items);
  const entries = cosmetic ? (shards.shelves.find((shelf) => shelf.slot === category)?.cards ?? []) : upgrades;
  const selected =
    entries.find((entry) => entry.id === requested?.item) ?? entries.find((entry) => entry.id === recalledItem);
  const item = selected ? selected.id : (entries[0]?.id ?? null);
  const listHeight = cosmetic
    ? category === "collections"
      ? SHARD_SHELF.head +
        shards.collections.length * (SHARD_SHELF.bar + SHARD_SHELF.gap) +
        SHARD_SHELF.shelfGap +
        SHARD_SHELF.head +
        Math.ceil(shards.shelves.length / SHOP_BROWSER.summaryColumns) * SHOP_BROWSER.summaryPitch
      : category === "loadouts"
        ? SHARD_SHELF.head + SHARD_SHELF.bar + SHARD_SHELF.gap
        : Math.ceil(entries.length / SHOP_BROWSER.cardColumns) * SHOP_BROWSER.cardPitch
    : shopUpgradeGridHeight(upgrades.length, columns);
  return {
    selection: { category, item },
    categories: categories.map((entry) => ({ ...entry, selected: entry.id === category })),
    realCoins,
    upgrades,
    listHeight,
  };
}
