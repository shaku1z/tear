import { SHOP_CATEGORY_COLORS, shopBrowserLayout } from "../shop-layout";
import type { ScreenRenderContext, ShopScreenView } from "./contracts";
import type { createShardShelves } from "./shard-shelves";
import { createSheetFrame } from "./sheet/frame";
import { createSheetMotion } from "./sheet/motion";
import { COIN_GOLD, css, hexRgb, inkOn, paletteFromColour, SHARD_HUE, type SheetPalette } from "./sheet/palette";
import { hovered, measure, roundRect, say, sayLines, toneOf, type Tone } from "./sheet/style";
import { channels, createPageClock, dealer, halo } from "./sheet/juice";
import { coinFlight, createMoments, embers, spinningCoin } from "./shop-sheet-fx";
import { createShardPanels } from "./shop-sheet-shards";
import { BRIGHT_GOLD, coins, createUpgradePanels, inspectorEntrance, type ShopLayout } from "./shop-sheet-upgrades";

type Shelves = ReturnType<typeof createShardShelves>;

const TAGLINES = { upgrades: "COINS INTO LASTING POWER", shards: "LOOKS FOR THE BLADE, NEVER POWER" } as const;
const TAB_GLYPHS: Readonly<Record<string, string>> = { upgrades: "◆", shards: "⬡" };
/** The Shards colour lifted to read as light on the Shop's dark page. */
const BRIGHT_SHARD = "#5fe3f2";

/** The Shop's page: deep and dark in `hue`, so gold and colour glow out of it like a lit treasury. */
const pages = new Map<string, SheetPalette>();
function treasury(hue: string): SheetPalette {
  let palette = pages.get(hue);
  if (!palette) {
    const rgb = hexRgb(hue) ?? [224, 163, 38];
    palette = { ...paletteFromColour(rgb), accent: rgb };
    pages.set(hue, palette);
  }
  return palette;
}

/**
 * THE SHOP on the floating sheet (the menu screens redesign, step 3), in the layout approved in #458:
 * the two tabs and the balance across the top, a row of categories, the browse grid and the chosen
 * entry's inspector with its one action. The page is a dark treasury in the chosen category's colour
 * (gold for all of them; the Shards colour for looks) with embers rising through it. Cards are lit
 * glass that deal in and glow; the chosen entry stands on a stage of turning rays; a purchase bursts
 * its card, pops its new rank and flies coins into the spinning coin of the balance. Touch layouts
 * keep the compact page.
 */
export function createShopSheet(context: ScreenRenderContext, shelves: Shelves) {
  const motion = createSheetMotion(),
    { surface, footerBack } = createSheetFrame(context, motion),
    moments = createMoments(),
    upgrades = createUpgradePanels(context, motion, moments),
    looks = createShardPanels(context, motion, shelves, upgrades.buyButton, moments),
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
    canvas.fillStyle = "rgba(0, 0, 0, 0.28)";
    canvas.fill();
    canvas.strokeStyle = "rgba(255, 255, 255, 0.12)";
    canvas.stroke();
    const lit = index === 1 ? SHARD_HUE : COIN_GOLD;
    roundRect(canvas, x + 4 + at * half, y + 4, half - 8, h - 8, (h - 8) / 2);
    canvas.shadowColor = lit;
    canvas.shadowBlur = 16;
    canvas.fillStyle = lit;
    canvas.fill();
    canvas.restore();
    view.tabs.forEach((tab, slot) => {
      const tx = x + slot * half,
        selected = tab.selected === true,
        over = hovered(context, tx, y, half, h);
      const ink = selected ? "#1d1404" : over ? tone.ink : tone.muted;
      // The label is its own line, so it reads (and is found) as the tab's name; the glyph sits before it.
      const labelW = measure(context, tab.label, 13, 700) + tab.label.length * 1.5,
        start = tx + half / 2 - (labelW + 20) / 2;
      say(context, TAB_GLYPHS[tab.id] ?? "◆", start, y + h / 2 + 5, {
        size: 13,
        weight: 700,
        color: ink,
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

  /** The balance: the figure in its colour beside a spinning coin (or shard), which swells as coins land. */
  function balance(value: number, shards: boolean, right: number, y: number, tone: Tone) {
    const { canvas } = context,
      hue = shards ? SHARD_HUE : COIN_GOLD,
      landed = moments.age(context, shards ? "spend:shards" : "spend:coins"),
      pop = context.reducedMotion ? 0 : Math.max(0, 1 - Math.abs(landed - 0.85) / 0.3),
      figure = coins(value);
    canvas.save();
    if (pop > 0) {
      canvas.shadowColor = hue;
      canvas.shadowBlur = 20 * pop;
    }
    const figureW = say(context, figure, right, y + 30, {
      size: 30 + pop * 4,
      weight: 700,
      color: shards ? BRIGHT_SHARD : BRIGHT_GOLD,
      align: "right",
    });
    canvas.restore();
    say(context, shards ? "SHARDS" : "COINS", right, y + 50, {
      size: 11,
      weight: 700,
      color: tone.muted,
      align: "right",
      track: 2,
    });
    const centre = { x: right - figureW - 32, y: y + 20 };
    halo(canvas, centre.x, centre.y, 44, channels(hue, "224, 163, 38"), 0.3 + 0.3 * pop);
    spinningCoin(context, centre, 17, hue, shards ? "⬡" : "◆", pop);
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
        ink = inkOn(hue, paper, tone.accent),
        lift = motion.lift(context, `shop:cat:${id}`, hovered(context, x, y, w, h));
      canvas.save();
      roundRect(canvas, x, y - lift * 2, w, h, h / 2);
      if (active) {
        canvas.fillStyle = hue;
        canvas.shadowColor = `rgba(${channels(hue, "224, 163, 38")}, 0.7)`;
        canvas.shadowBlur = 18;
        canvas.fill();
      } else {
        canvas.fillStyle = `rgba(255, 255, 255, ${String(0.06 + lift * 0.07)})`;
        canvas.fill();
        canvas.strokeStyle = lift > 0.05 ? ink : "rgba(255, 255, 255, 0.14)";
        canvas.lineWidth = 1;
        canvas.stroke();
      }
      canvas.restore();
      const baseline = y - lift * 2 + h / 2 + 5,
        text = active ? "#1d1404" : tone.ink;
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
        canvas.fillStyle = active ? "#1d1404" : hue;
        canvas.fill();
        canvas.restore();
        say(context, label, x + 28, baseline, { size: 11, weight: 700, color: text, track: 1, max: w - 64 });
        say(context, String(count), x + w - 16, baseline, {
          size: 11,
          weight: 700,
          color: active ? "#1d1404" : tone.muted,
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
      { settle, palette } = motion.frame(context, `shop:${view.tab}:${selection.category}`, treasury(hue ?? COIN_GOLD)),
      tone = toneOf(palette),
      deal = dealer(context, page(context, `${view.tab}:${selection.category}`)),
      enter = inspectorEntrance(context, chosen(context, `${view.tab}:${selection.item ?? ""}`)),
      { canvas } = context;
    surface(layout.sheet, palette, undefined);
    embers(context, layout.sheet, shards ? BRIGHT_SHARD : BRIGHT_GOLD);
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
