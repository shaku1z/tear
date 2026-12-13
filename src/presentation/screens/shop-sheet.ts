import { SHOP_CATEGORY_COLORS, shopBrowserLayout } from "../shop-layout";
import type { ScreenRenderContext, ShopScreenView } from "./contracts";
import type { createShardShelves } from "./shard-shelves";
import { createSheetFrame } from "./sheet/frame";
import { createSheetMotion } from "./sheet/motion";
import { COIN_GOLD, COIN_INK, css, inkOn, paperFor, SHARD_HUE } from "./sheet/palette";
import { drawRaised, hovered, measure, roundRect, say, sayLines, SHADE, toneOf, type Tone } from "./sheet/style";
import { channels, createPageClock, dealer, glint, halo } from "./sheet/juice";
import { createShardPanels } from "./shop-sheet-shards";
import { coins, createUpgradePanels, inspectorEntrance, type ShopLayout } from "./shop-sheet-upgrades";

type Shelves = ReturnType<typeof createShardShelves>;

const TAGLINES = { upgrades: "COINS INTO LASTING POWER", shards: "LOOKS FOR THE BLADE, NEVER POWER" } as const;
const TAB_GLYPHS: Readonly<Record<string, string>> = { upgrades: "◆", shards: "⬡" };

/**
 * THE SHOP on the floating sheet (the menu screens redesign, step 3), in the layout approved in #458:
 * the two tabs and the balance across the top, a row of categories, the browse grid and the chosen
 * entry's inspector with its one action. Upgrades wash the page in the chosen category's colour (gold
 * for all of them), Shards in the Shards colour. Cards deal in, lift under the pointer and flash gold
 * on a purchase; the inspector slides in as the choice changes; the balance glows and counts. Touch
 * layouts keep the compact page.
 */
export function createShopSheet(context: ScreenRenderContext, shelves: Shelves) {
  const motion = createSheetMotion(),
    { surface, footerBack } = createSheetFrame(context, motion),
    upgrades = createUpgradePanels(context, motion),
    looks = createShardPanels(context, motion, shelves, upgrades.buyButton),
    page = createPageClock(),
    chosen = createPageClock();

  /** UPGRADES and SHARDS as one rounded track, the chosen tab's highlight sliding between them. */
  function tabs(view: ShopScreenView, centre: number, y: number, tone: Tone) {
    const { canvas } = context,
      w = 300,
      h = 44,
      x = centre - w / 2,
      half = w / 2,
      index = Math.max(
        0,
        view.tabs.findIndex((tab) => tab.selected === true),
      ),
      at = motion.toward(context, "shop:tab", index);
    canvas.save();
    roundRect(canvas, x, y, w, h, h / 2);
    canvas.fillStyle = tone.wash;
    canvas.fill();
    canvas.restore();
    drawRaised(canvas, { x: x + 4 + at * half, y: y + 4, w: half - 8, h: h - 8 }, context.pixelScale, {
      radius: (h - 8) / 2,
      fill: "rgba(255, 255, 255, 1)",
      shadow: SHADE,
      alpha: 0.14,
      blur: 10,
      offsetY: 2,
      stroke: "rgba(255, 255, 255, 1)",
    });
    view.tabs.forEach((tab, slot) => {
      const tx = x + slot * half,
        selected = tab.selected === true,
        over = hovered(context, tx, y, half, h);
      const ink = selected ? tone.ink : over ? tone.ink : tone.muted;
      // The label is its own line, so it reads (and is found) as the tab's name; the glyph sits before it.
      const labelW = measure(context, tab.label, 13, 700) + tab.label.length * 1.5,
        start = tx + half / 2 - (labelW + 20) / 2;
      say(context, TAB_GLYPHS[tab.id] ?? "◆", start, y + h / 2 + 5, {
        size: 13,
        weight: 700,
        color: selected ? inkOn(tab.id === "shards" ? SHARD_HUE : COIN_INK, tone.palette.bottom, ink) : ink,
      });
      say(context, tab.label, start + 20, y + h / 2 + 5, { size: 13, weight: 700, color: ink, track: 1.5 });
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

  /** The balance: the currency's glyph on its colour in a breathing glow, and the figure. */
  function balance(value: number, shards: boolean, right: number, y: number, tone: Tone) {
    const { canvas } = context,
      hue = shards ? SHARD_HUE : COIN_GOLD,
      ink = inkOn(shards ? SHARD_HUE : COIN_INK, tone.palette.bottom, tone.ink),
      figure = coins(value),
      figureW = say(context, figure, right, y + 30, { size: 30, weight: 700, color: ink, align: "right" }),
      cx = right - figureW - 30,
      cy = y + 20,
      breath = context.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(context.time * 1.7);
    say(context, shards ? "SHARDS" : "COINS", right, y + 50, {
      size: 11,
      weight: 700,
      color: tone.muted,
      align: "right",
      track: 2,
    });
    halo(canvas, cx, cy, 34, channels(hue, "224, 163, 38"), 0.18 + 0.14 * breath);
    canvas.save();
    canvas.beginPath();
    canvas.arc(cx, cy, 16, 0, Math.PI * 2);
    canvas.fillStyle = hue;
    canvas.fill();
    canvas.restore();
    say(context, shards ? "⬡" : "◆", cx, cy + 6, { size: 16, weight: 700, color: "#ffffff", align: "center" });
    if (!context.reducedMotion) glint(canvas, cx + 12, cy - 12, 4, "#ffffff", breath);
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
    balance(shards ? shards.balance : view.coins, shards !== undefined, layout.right, top + 26, tone);
  }

  /** The categories as rounded chips across the browse column (or the whole width for Shards). */
  function categories(view: ShopScreenView, layout: ShopLayout, tone: Tone) {
    const browser = view.browser;
    if (!browser) return;
    const { canvas } = context,
      shards = view.tab === "shards",
      gap = 8,
      width = shards ? layout.contentWidth : layout.browseWidth,
      w = (width - gap * (browser.categories.length - 1)) / browser.categories.length,
      h = 40,
      y = layout.bodyTop,
      paper = tone.palette.bottom;
    browser.categories.forEach(({ id, label, selected, count }, index) => {
      const x = layout.left + index * (w + gap),
        active = selected === true,
        hue = shards ? SHARD_HUE : id === "all" ? COIN_GOLD : (SHOP_CATEGORY_COLORS.get(id) ?? COIN_GOLD),
        ink = inkOn(shards ? SHARD_HUE : id === "all" ? COIN_INK : hue, paper, tone.accent),
        lift = motion.lift(context, `shop:cat:${id}`, hovered(context, x, y, w, h));
      canvas.save();
      roundRect(canvas, x, y - lift * 2, w, h, h / 2);
      if (active) {
        canvas.fillStyle = ink;
        canvas.shadowColor = `rgba(${channels(hue, "224, 163, 38")}, 0.35)`;
        canvas.shadowBlur = 12;
        canvas.fill();
      } else {
        canvas.fillStyle = `rgba(255, 255, 255, ${String(0.62 + lift * 0.3)})`;
        canvas.fill();
        canvas.strokeStyle = lift > 0.05 ? ink : tone.line;
        canvas.lineWidth = 1;
        canvas.stroke();
      }
      canvas.restore();
      const baseline = y - lift * 2 + h / 2 + 5,
        text = active ? "#ffffff" : tone.ink;
      if (count === undefined)
        say(context, label, x + w / 2, baseline, {
          size: 11,
          weight: 700,
          color: text,
          align: "center",
          track: 1,
          max: w - 16,
        });
      else {
        canvas.save();
        canvas.beginPath();
        canvas.arc(x + 16, y - lift * 2 + h / 2, 4, 0, Math.PI * 2);
        canvas.fillStyle = active ? "#ffffff" : ink;
        canvas.fill();
        canvas.restore();
        say(context, label, x + 28, baseline, { size: 11, weight: 700, color: text, track: 1, max: w - 64 });
        say(context, String(count), x + w - 16, baseline, {
          size: 11,
          weight: 700,
          color: active ? "#ffffff" : tone.muted,
          align: "right",
        });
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
      hue = shards
        ? SHARD_HUE
        : selection.category === "all"
          ? COIN_GOLD
          : SHOP_CATEGORY_COLORS.get(selection.category),
      { settle, palette } = motion.frame(context, `shop:${view.tab}:${selection.category}`, paperFor(hue)),
      tone = toneOf(palette),
      deal = dealer(context, page(context, `${view.tab}:${selection.category}`)),
      enter = inspectorEntrance(context, chosen(context, `${view.tab}:${selection.item ?? ""}`)),
      { canvas } = context;
    surface(layout.sheet, palette, undefined);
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
    header(view, layout, tone, title);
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
