import { SHOP_CATEGORY_COLORS, shopBrowserLayout } from "../shop-layout";
import type { ScreenRenderContext, ShopScreenView } from "./contracts";
import type { createShardShelves } from "./shard-shelves";
import { createSheetFrame } from "./sheet/frame";
import { createSheetMotion } from "./sheet/motion";
import { COIN_GOLD, COIN_INK, css, inkOn, NEUTRAL_PALETTE, SHARD_HUE } from "./sheet/palette";
import { hovered, roundRect, say, sayLines, toneOf, type Tone } from "./sheet/style";
import { channels, createPageClock, dealer } from "./sheet/juice";
import { coinFlight, createMoments } from "./shop-sheet-fx";
import { createShardPanels } from "./shop-sheet-shards";
import { coins, createUpgradePanels, inspectorEntrance, type ShopLayout } from "./shop-sheet-upgrades";

type Shelves = ReturnType<typeof createShardShelves>;

const TAGLINES = { upgrades: "COINS INTO LASTING POWER", shards: "LOOKS FOR THE BLADE, NEVER POWER" } as const;
/** ALL is no one category: it wears the page's own grey. */
const ALL_HUE = css(NEUTRAL_PALETTE.muted);
/**
 * THE SHOP on the floating sheet (the menu screens redesign, step 3), in the layout approved in #458:
 * the two tabs and the balance across the top, a row of categories, the browse grid and the chosen
 * entry's inspector with its one action, on the neutral paper the other screens use. Colour marks
 * what things are (each category's own, the Shards colour for looks) on clean flat cards that deal in
 * and lift under the pointer. A purchase washes its card gold in a ring of sparks, pops its new rank
 * and flies coins into the balance. Touch layouts keep the compact page.
 */
export function createShopSheet(context: ScreenRenderContext, shelves: Shelves) {
  const motion = createSheetMotion(),
    { surface, footerBack } = createSheetFrame(context, motion),
    moments = createMoments(),
    upgrades = createUpgradePanels(context, motion, moments),
    looks = createShardPanels(context, motion, shelves, upgrades.buyButton, moments),
    page = createPageClock(),
    chosen = createPageClock();

  /** UPGRADES and SHARDS as two tabs over a rule, the chosen tab's underline sliding between them. */
  function tabs(view: ShopScreenView, centre: number, y: number, tone: Tone) {
    const { canvas } = context,
      w = 300,
      h = 40,
      x = centre - w / 2,
      half = w / 2,
      index = Math.max(
        0,
        view.tabs.findIndex((tab) => tab.selected === true),
      ),
      at = motion.toward(context, "shop:tab", index);
    canvas.save();
    canvas.fillStyle = tone.line;
    canvas.fillRect(x, y + h, w, 1);
    canvas.fillStyle = index === 1 ? SHARD_HUE : COIN_GOLD;
    canvas.fillRect(x + 24 + at * half, y + h - 2, half - 48, 3);
    canvas.restore();
    view.tabs.forEach((tab, slot) => {
      const tx = x + slot * half,
        selected = tab.selected === true,
        over = hovered(context, tx, y, half, h);
      say(context, tab.label, tx + half / 2, y + h / 2 + 5, {
        size: 13,
        weight: 700,
        color: selected || over ? tone.ink : tone.muted,
        align: "center",
        track: 1.5,
      });
      context.enqueue({
        x: tx,
        y,
        w: half,
        h,
        label: tab.label,
        hiddenBox: true,
        selected,
        action: { type: "shop.selectTab", id: tab.id },
      });
    });
  }

  /** The balance: the currency's mark and the figure, which swells a little as a purchase's coins land. */
  function balance(value: number, shards: boolean, right: number, y: number, tone: Tone) {
    const landed = moments.age(context, shards ? "spend:shards" : "spend:coins"),
      pop = context.reducedMotion ? 0 : Math.max(0, 1 - Math.abs(landed - 0.85) / 0.3),
      ink = inkOn(shards ? SHARD_HUE : COIN_INK, tone.palette.bottom, tone.ink),
      figureW = say(context, coins(value), right, y + 30, {
        size: 30 + pop * 3,
        weight: 700,
        color: ink,
        align: "right",
      });
    say(context, shards ? "SHARDS" : "COINS", right, y + 50, {
      size: 11,
      weight: 700,
      color: tone.muted,
      align: "right",
      track: 2,
    });
    const centre = { x: right - figureW - 22, y: y + 22 };
    say(context, shards ? "⬡" : "◆", centre.x, y + 29, {
      size: 22 + pop * 4,
      weight: 700,
      color: ink,
      align: "center",
    });
    return centre;
  }

  function header(view: ShopScreenView, layout: ShopLayout, tone: Tone, title: string) {
    const top = layout.sheet.y,
      shards = view.tab === "shards" ? view.shards : undefined;
    say(context, `SHOP  ·  ${shards ? TAGLINES.shards : TAGLINES.upgrades}`, layout.left, top + 40, {
      size: 12,
      weight: 700,
      color: tone.muted,
      track: 2,
    });
    say(context, title, layout.left, top + 78, { size: 32, weight: 700, color: tone.ink });
    tabs(view, layout.sheet.x + layout.sheet.w / 2, top + 24, tone);
    const status = shards
      ? `${coins(shards.earned)} EARNED`
      : `${String(view.ownedLevels)} / ${String(view.totalLevels)} RANKS OWNED`;
    say(context, status, layout.sheet.x + layout.sheet.w / 2, top + 86, {
      size: 11,
      weight: 700,
      color: tone.muted,
      align: "center",
      track: 1.5,
    });
    return balance(shards ? shards.balance : view.coins, shards !== undefined, layout.right, top + 26, tone);
  }

  /** The categories as flat tabs of their colour across the browse column (or the whole width for Shards). */
  function categories(view: ShopScreenView, layout: ShopLayout, tone: Tone) {
    const browser = view.browser;
    if (!browser) return;
    const { canvas } = context,
      shards = view.tab === "shards",
      gap = 8,
      width = shards ? layout.contentWidth : layout.browseWidth,
      w = (width - gap * (browser.categories.length - 1)) / browser.categories.length,
      h = 40,
      y = layout.bodyTop;
    browser.categories.forEach(({ id, label, selected, count }, index) => {
      const x = layout.left + index * (w + gap),
        active = selected === true,
        hue = shards ? SHARD_HUE : id === "all" ? ALL_HUE : (SHOP_CATEGORY_COLORS.get(id) ?? COIN_GOLD),
        ink = inkOn(hue, tone.palette.bottom, tone.accent),
        lift = motion.lift(context, `shop:cat:${id}`, hovered(context, x, y, w, h));
      canvas.save();
      roundRect(canvas, x, y - lift * 2, w, h, 6);
      canvas.fillStyle = `rgba(255, 255, 255, 0.9)`;
      canvas.fill();
      canvas.fillStyle = `rgba(${channels(hue, "224, 163, 38")}, ${String(active ? 0.2 : 0.07 + lift * 0.05)})`;
      canvas.fill();
      canvas.strokeStyle = active ? ink : `rgba(${channels(hue, "224, 163, 38")}, ${String(0.35 + lift * 0.3)})`;
      canvas.lineWidth = active ? 2 : 1;
      canvas.stroke();
      canvas.restore();
      const baseline = y - lift * 2 + h / 2 + 5;
      if (count === undefined)
        say(context, label, x + w / 2, baseline, {
          size: 11,
          weight: 700,
          color: active ? tone.ink : ink,
          align: "center",
          track: 1,
          max: w - 16,
        });
      else {
        say(context, label, x + 12, baseline, {
          size: 11,
          weight: 700,
          color: active ? tone.ink : ink,
          track: 1,
          max: w - 48,
        });
        say(context, String(count), x + w - 12, baseline, { size: 11, weight: 700, color: tone.muted, align: "right" });
      }
      context.enqueue({
        x,
        y,
        w,
        h,
        label,
        hiddenBox: true,
        selected: active,
        action: { type: "shop.selectCategory", id },
      });
    });
  }

  /** The list's region, clipped (with room for the cards' shadows), and soft edges where more scrolls in. */
  function list(view: ShopScreenView, layout: ShopLayout, tone: Tone, draw: () => void) {
    const { canvas } = context,
      top = layout.listTop,
      bottom = layout.listBottom;
    canvas.save();
    canvas.beginPath();
    canvas.rect(layout.left - 12, top - 6, layout.contentWidth + 24, bottom - top + 12);
    canvas.clip();
    try {
      draw();
    } finally {
      canvas.restore();
    }
    const edge = (y: number, down: boolean) => {
      const fade = canvas.createLinearGradient(0, y, 0, y + (down ? -26 : 26));
      fade.addColorStop(0, css(tone.palette.bottom, 0.95));
      fade.addColorStop(1, css(tone.palette.bottom, 0));
      canvas.save();
      canvas.fillStyle = fade;
      canvas.fillRect(layout.left - 12, down ? y - 26 : y, layout.browseWidth + 24, 26);
      canvas.restore();
      say(context, down ? "▾" : "▴", layout.left + layout.browseWidth / 2, down ? y - 4 : y + 14, {
        size: 14,
        color: tone.muted,
        align: "center",
      });
    };
    if (view.canScrollUp === true) edge(top - 6, false);
    if (view.canScrollDown === true) edge(bottom + 6, true);
  }

  return function shop(view: ShopScreenView): void {
    const browser = view.browser;
    if (!browser) return;
    const layout = shopBrowserLayout(context.width, context.height, context.ui.t.metric.btnH, view.tab),
      shards = view.tab === "shards" ? view.shards : undefined,
      { selection, categories: chips, upgrades: items, realCoins } = browser,
      category = chips.find((entry) => entry.selected === true),
      { settle, palette } = motion.frame(context, `shop:${view.tab}:${selection.category}`, NEUTRAL_PALETTE),
      tone = toneOf(palette),
      deal = dealer(context, page(context, `${view.tab}:${selection.category}`)),
      enter = inspectorEntrance(context, chosen(context, `${view.tab}:${selection.item ?? ""}`)),
      { canvas } = context;
    surface(layout.sheet, palette, undefined);
    // A fall in the balance is a purchase: its coins fly to the balance as it lands.
    moments.note(context, "spend:coins", -realCoins);
    if (shards) moments.note(context, "spend:shards", -shards.balance);
    const { transportY } = footerBack({ type: "navigate.back" }, layout.sheet);
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    const title =
      category && category.id !== "all"
        ? category.label.charAt(0) + category.label.slice(1).toLowerCase()
        : shards
          ? "Shards"
          : "Upgrades";
    const purse = header(view, layout, tone, title);
    categories(view, layout, tone);
    const shelf = shards?.shelves.find((entry) => entry.slot === selection.category);
    if (shards && (selection.category === "loadouts" || selection.category === "collections")) {
      const controls: Parameters<typeof context.enqueue>[0][] = [];
      list(view, layout, tone, () => {
        if (selection.category === "loadouts")
          looks.loadouts(layout, shards, tone, deal, (control) => {
            if (control.y >= layout.listTop && control.y + control.h <= layout.listBottom) controls.push(control);
          });
        else looks.collections(layout, shards, tone, deal);
      });
      for (const control of controls) context.enqueue(control);
    } else if (shards) {
      const cards = shelf?.cards ?? [];
      list(view, layout, tone, () => {
        looks.cards(layout, cards, selection.item, shards, tone, deal);
      });
      const card = cards.find((entry) => entry.id === selection.item);
      if (card) looks.inspector(layout, card, shards, tone, enter);
    } else {
      list(view, layout, tone, () => {
        upgrades.grid(layout, items, selection.item, tone, deal);
      });
      const item = items.find((entry) => entry.id === selection.item);
      if (item) upgrades.inspector(layout, item, realCoins, tone, enter);
    }
    const spent = moments.age(context, shards ? "spend:shards" : "spend:coins"),
      from = { x: layout.inspectorX + layout.inspectorWidth / 2, y: layout.listBottom - 40 };
    coinFlight(context, from, purse, spent, shards ? SHARD_HUE : COIN_GOLD, shards ? "⬡" : "◆");
    // The footer row's notes, either side of BACK.
    const baseline = transportY + 37,
      active = shards?.loadouts.find((loadout) => loadout.active);
    if (!shards && view.onboarding)
      sayLines(context, view.onboarding, layout.left, baseline - 8, layout.contentWidth * 0.34, {
        size: 12,
        color: tone.muted,
        lineHeight: 16,
        maxLines: 2,
        body: true,
      });
    if (active)
      say(context, `LOADOUT  ·  ${active.name}`, layout.left, baseline, {
        size: 12,
        weight: 700,
        color: tone.muted,
        track: 1,
      });
    if (shelf?.hookReady === false)
      say(context, "NOT SHOWN IN RUNS YET", layout.right, baseline, {
        size: 11,
        weight: 700,
        color: tone.muted,
        align: "right",
        track: 1,
      });
    canvas.restore();
  };
}
