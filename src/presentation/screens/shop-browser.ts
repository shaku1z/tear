import { SHOP_BROWSER, shopBrowserLayout } from "../shop-layout";
import { SHOP_CATEGORIES } from "../shop-snapshot";
import type { Rect } from "../ui-contracts";
import type { ScreenRenderContext, ShopScreenView, ShopUpgradeView } from "./contracts";
import { drawCosmeticPreview } from "./cosmetic-preview";
import type { createShardShelves } from "./shard-shelves";
import type { ShardCardView, ShardsView } from "./shard-contracts";
import { headerStat, pageFooter, tabs } from "./screen-primitives";

const GOLD = "#e0a326";
const CATEGORY_COLORS = new Map<string, string>([
  ["vit", "#527f60"],
  ["blade", "#4d789a"],
  ["tempo", "#876ca5"],
  ["fortune", "#a88435"],
]);
type Layout = ReturnType<typeof shopBrowserLayout>;
type Shelves = ReturnType<typeof createShardShelves>;
const coins = (value: number): string => value.toLocaleString("en-US");

function shopSurface(context: ScreenRenderContext, rect: Rect, color: string, active = false, fill = 0.09): void {
  const { ui, canvas } = context;
  const { x, y, w, h } = rect;
  canvas.save();
  canvas.fillStyle = color;
  canvas.globalAlpha *= active ? fill * 1.7 : fill;
  canvas.fillRect(x, y, w, h);
  canvas.restore();
  canvas.save();
  canvas.strokeStyle = active ? ui.readable(color) : ui.t.color.muted;
  canvas.globalAlpha *= active ? 1 : 0.33;
  canvas.lineWidth = active ? 2 : 1;
  canvas.strokeRect(x + 1, y + 1, w - 2, h - 2);
  canvas.restore();
}

function browseCard(
  context: ScreenRenderContext,
  layout: Layout,
  rect: Rect,
  label: string,
  id: string | null,
  selected: boolean,
  accent: string,
): void {
  const { ui, canvas, mouse } = context;
  const visible = rect.y >= layout.listTop && rect.y + rect.h <= layout.listBottom;
  const hovered = visible && ui.pointIn(rect, mouse.x, mouse.y);
  shopSurface(context, rect, accent, selected, hovered ? 0.14 : 0.09);
  ui.spine(canvas, rect.x + 1, rect.y + 1, rect.h - 2, ui.readable(accent));
  if (visible) context.enqueue({ ...rect, label, hiddenBox: true, selected, action: { type: "shop.inspect", id } });
}

function upgradeGrid(
  context: ScreenRenderContext,
  layout: Layout,
  items: readonly ShopUpgradeView[],
  selected: string | null,
) {
  const { ui, canvas } = context;
  const { slotPitch, slotGap } = SHOP_BROWSER;
  const w = (layout.browseWidth - slotGap * (layout.columns - 1)) / layout.columns;
  const h = slotPitch - slotGap;
  const { caption, micro, label } = ui.t.type;
  items.forEach((item, index) => {
    const x = layout.left + (index % layout.columns) * (w + slotGap);
    const y = layout.listTop + Math.floor(index / layout.columns) * slotPitch - context.scroll;
    if (y + h <= layout.listTop || y >= layout.listBottom) return;
    const color = CATEGORY_COLORS.get(item.category ?? "") ?? ui.t.color.muted;
    const accent = ui.readable(color);
    const level = item.level ?? 0;
    const maximum = item.maxLevel ?? 0;
    const maxed = level >= maximum;
    const left = x + ui.t.space.sm;
    const right = x + w - ui.t.space.sm;
    browseCard(context, layout, { x, y, w, h }, item.label, item.id, item.id === selected, color);
    if (item.flash) {
      canvas.save();
      canvas.globalAlpha = item.flash * 0.28;
      canvas.fillStyle = GOLD;
      canvas.fillRect(x + 2, y + 2, w - 4, h - 4);
      canvas.restore();
    }
    ui.tag(canvas, item.glyph ?? "◆", left + 6, y + 20, accent, "center", label);
    ui.textBox(canvas, item.label, left + 18, y + 20, w - 38, {
      size: label,
      bold: true,
      maxLines: 1,
    });
    ui.textBox(canvas, item.summary ?? "", left, y + 40, w - 20, {
      size: micro,
      color: ui.t.color.muted,
      maxLines: 1,
    });
    const rankY = y + 60;
    const meterWidth = Math.min(56, w * 0.29);
    if (maximum > 1) ui.pips(canvas, left + meterWidth, rankY - 4, maximum, level, accent, meterWidth);
    const rank = maximum === 1 ? (maxed ? "OWNED" : "UNOWNED") : `${String(level)}/${String(maximum)}`;
    ui.tag(canvas, rank, maximum > 1 ? left + meterWidth + 6 : left, rankY, ui.t.color.muted, "left", micro);
    const price = maxed ? "MAX" : (item.cost ?? "");
    ui.tag(canvas, price, right, rankY, ui.readable(GOLD), "right", caption);
  });
}

function upgradeInspector(context: ScreenRenderContext, layout: Layout, item: ShopUpgradeView, balance: number) {
  const { ui, canvas } = context;
  const { type, space } = ui.t;
  const x = layout.inspectorX + space.lg;
  const w = layout.inspectorWidth - space.lg * 2;
  const level = item.level ?? 0;
  const maximum = item.maxLevel ?? 0;
  const unlock = maximum === 1;
  const maxed = level >= maximum;
  const cost = item.costCoins ?? 0;
  const accent = ui.readable(GOLD);
  const identity = ui.readable(CATEGORY_COLORS.get(item.category ?? "") ?? GOLD);
  const top = layout.bodyTop;
  const buyY = layout.listBottom - space.lg - ui.t.metric.btnH;
  shopSurface(
    context,
    { x: layout.inspectorX, y: top, w: layout.inspectorWidth, h: layout.listBottom - top },
    ui.ink,
    false,
    0.035,
  );
  const iconSize = 56;
  shopSurface(context, { x, y: top + space.lg, w: iconSize, h: iconSize }, identity);
  ui.tag(canvas, item.glyph ?? "◆", x + iconSize / 2, top + 61, identity, "center", type.h2);
  const titleX = x + iconSize + space.md;
  const category = SHOP_CATEGORIES.find(([id]) => id === item.category)?.[1] ?? "UPGRADE";
  ui.tag(canvas, category, titleX, top + 40, identity, "left", type.caption);
  ui.textBox(canvas, item.label.toUpperCase(), titleX, top + 69, w - iconSize - space.md, {
    size: type.h2,
    bold: true,
    lineHeight: type.h2,
    maxLines: 2,
  });
  ui.divider(canvas, x, top + 105, w);
  const description = ui.textBox(canvas, item.effectDescription ?? item.description ?? "", x, top + 132, w, {
    size: type.caption,
    maxLines: 3,
    alpha: ui.t.alpha.soft,
  });

  const rankY = Math.max(description.lastBaseline + space.lg, buyY - 219);
  const rankLabel = unlock ? (maxed ? "OWNED" : "NOT OWNED") : `RANK ${String(level)} / ${String(maximum)}`;
  ui.tag(canvas, rankLabel, x, rankY, identity, "left", type.caption);
  if (maximum > 1) ui.pips(canvas, x + w, rankY + type.micro, maximum, level, identity, w);

  const comparisonGap = Math.max(space.sm, Math.min(space.xl + space.xs, buyY - rankY - 155));
  const comparisonY = rankY + type.micro + comparisonGap;
  const half = (w - space.md) / 2;
  const nextX = x + half + space.md;
  const effectY = comparisonY + type.title;
  const effectStyle = { size: type.title, bold: true, lineHeight: type.h2, maxLines: 2 };
  if (unlock) {
    ui.tag(canvas, maxed ? "EFFECT" : "ON UNLOCK", x, comparisonY, ui.t.color.muted, "left", type.micro);
    const effect = maxed ? item.currentEffect : item.nextEffect;
    ui.textBox(canvas, effect ?? "—", x, effectY, w, effectStyle);
  } else {
    ui.tag(canvas, maxed ? "MAXIMUM" : "CURRENT", x, comparisonY, ui.t.color.muted, "left", type.micro);
    ui.textBox(canvas, item.currentEffect ?? "—", x, effectY, maxed ? w : half, effectStyle);
  }
  if (!unlock && !maxed) {
    ui.tag(canvas, "NEXT RANK", nextX, comparisonY, accent, "left", type.micro);
    ui.textBox(canvas, item.nextEffect ?? "—", nextX, effectY, half, { ...effectStyle, color: accent });
  }

  ui.divider(canvas, x, buyY - 58, w);
  if (!maxed) {
    const affordable = balance >= cost;
    const balanceY = buyY - space.md;
    const amount = affordable ? `◆ ${coins(balance - cost)}` : `◆ ${coins(cost - balance)} MORE`;
    ui.tag(canvas, affordable ? "AFTER PURCHASE" : "NEED", x, balanceY, ui.t.color.muted, "left", type.caption);
    ui.tag(canvas, amount, x + w, balanceY, ui.ink, "right", type.caption);
  }
  context.enqueue({
    x,
    y: buyY,
    w,
    h: ui.t.metric.btnH,
    label: maxed
      ? maximum === 1
        ? "UNLOCKED"
        : "MAX RANK"
      : `${maximum === 1 ? "UNLOCK" : "UPGRADE"}  ·  ◆ ${coins(cost)}`,
    enabled: !maxed && item.enabled === true,
    selected: maxed,
    accent: GOLD,
    hero: !maxed && item.enabled === true,
    size: ui.t.type.lead,
    action: { type: "shop.buy", id: item.id },
  });
}

function cosmeticRows(
  context: ScreenRenderContext,
  layout: Layout,
  cards: readonly ShardCardView[],
  selected: string | null,
  preview: ShardsView["preview"],
) {
  const { ui, canvas } = context;
  const gap = 12;
  const w = (layout.browseWidth - gap) / SHOP_BROWSER.cardColumns;
  cards.forEach((card, index) => {
    const x = layout.left + (index % SHOP_BROWSER.cardColumns) * (w + gap);
    const y = layout.listTop + Math.floor(index / SHOP_BROWSER.cardColumns) * SHOP_BROWSER.cardPitch - context.scroll;
    const h = SHOP_BROWSER.cardPitch - 8;
    if (y + h < layout.listTop || y > layout.listBottom) return;
    const active = card.id === selected;
    browseCard(context, layout, { x, y, w, h }, card.label, card.id, active, ui.t.color.accent);
    const left = x + 10;
    const right = x + w - 10;
    drawCosmeticPreview(context, card, { x: x + 8, y: y + 8, w: w - 16, h: 76 }, preview);
    ui.textBox(canvas, card.label, left, y + 103, w - (card.isNew ? 58 : 20), {
      size: ui.t.type.body,
      bold: true,
      maxLines: 1,
    });
    const category = [card.tier, card.collection].filter(Boolean).join(" · ");
    ui.textBox(canvas, category, left, y + 120, w - 20, {
      size: ui.t.type.micro,
      color: ui.t.color.muted,
      maxLines: 1,
    });
    const state =
      card.state === "available"
        ? "AVAILABLE"
        : card.state === "elsewhere"
          ? "EARNED IN PLAY"
          : card.state.toUpperCase();
    ui.tag(canvas, state, left, y + 137, ui.t.color.muted, "left", ui.t.type.micro);
    if (card.price !== undefined)
      ui.tag(
        canvas,
        `⬡ ${coins(card.price)}`,
        right,
        y + 137,
        ui.readable(ui.t.color.accent),
        "right",
        ui.t.type.caption,
      );
    if (card.isNew) ui.tag(canvas, "NEW", right, y + 103, ui.readable(ui.t.color.accent), "right", ui.t.type.micro);
  });
}

function cosmeticContext(card: ShardCardView, preview: ShardsView["preview"]): string {
  if (card.note) return card.note;
  if (card.slot === "blade" && card.id !== null) return "Changes the Sword’s tip glow.";
  if (card.slot === "trail" && preview?.lowGraphics) return "Swing trails are hidden on Low graphics.";
  if (card.slot === "title" || card.slot === "banner") return "Shown on your profile.";
  return "";
}

function cosmeticInspector(
  context: ScreenRenderContext,
  layout: Layout,
  card: ShardCardView,
  shelves: Shelves,
  view: ShardsView,
) {
  const { ui, canvas } = context;
  const { type, space, metric } = ui.t;
  const x = layout.inspectorX + space.md;
  const w = layout.inspectorWidth - space.md * 2;
  const y = layout.listTop + space.md;
  const buyY = layout.listBottom - space.lg - metric.btnH;
  const previewHeight = Math.max(94, Math.min(260, buyY - y - 142));
  const previewBottom = y + previewHeight;
  shopSurface(
    context,
    {
      x: layout.inspectorX,
      y: layout.listTop,
      w: layout.inspectorWidth,
      h: layout.listBottom - layout.listTop,
    },
    ui.ink,
    false,
    0.035,
  );
  drawCosmeticPreview(context, card, { x, y, w, h: previewHeight }, view.preview, true);
  ui.tag(
    canvas,
    [card.tier || "GAME LOOK", card.collection].filter(Boolean).join(" · "),
    x,
    previewBottom + space.lg,
    ui.readable(ui.t.color.accent),
    "left",
    ui.t.type.micro,
  );
  ui.textBox(canvas, card.label.toUpperCase(), x, previewBottom + 52, w, { size: type.title, bold: true, maxLines: 1 });
  const note = cosmeticContext(card, view.preview);
  if (note)
    ui.textBox(canvas, note, x, previewBottom + 74, w, {
      size: type.caption,
      lineHeight: 18,
      maxLines: 3,
      alpha: ui.t.alpha.soft,
    });
  const { action, enabled } = shelves.cardAction(card);
  if (card.state === "available" && card.price !== undefined) {
    const cost = card.price;
    const affordable = view.balance >= cost;
    ui.tag(canvas, affordable ? "AFTER PURCHASE" : "NEED", x, buyY - space.sm, ui.t.color.muted, "left", type.caption);
    const amount = affordable ? `⬡ ${coins(view.balance - cost)}` : `⬡ ${coins(cost - view.balance)} MORE`;
    ui.tag(canvas, amount, x + w, buyY - space.sm, ui.ink, "right", type.caption);
  }
  const label = card.state === "available" ? `UNLOCK  ·  ${shelves.buttonLabel(card)}` : shelves.buttonLabel(card);
  context.enqueue({
    x,
    y: buyY,
    w,
    h: ui.t.metric.btnH,
    label,
    enabled,
    selected: card.state === "equipped",
    accent: ui.t.color.accent,
    hero: enabled,
    size: ui.t.type.lead,
    action,
  });
}

function equippedLooks(context: ScreenRenderContext, layout: Layout, view: ShardsView): void {
  const { ui, canvas } = context;
  const gap = ui.t.space.sm;
  const w = (layout.contentWidth - gap * (view.shelves.length - 1)) / Math.max(1, view.shelves.length);
  const y = layout.listTop + 108 - context.scroll;
  view.shelves.forEach((shelf, index) => {
    const card = shelf.cards.find((entry) => entry.state === "equipped");
    if (!card) return;
    const x = layout.left + index * (w + gap);
    ui.sectionLabel(canvas, shelf.label, x, y, w);
    ui.card(canvas, x, y + 12, w, 138, false);
    drawCosmeticPreview(context, card, { x: x + 8, y: y + 20, w: w - 16, h: 86 }, view.preview);
    ui.textBox(canvas, card.label, x + 10, y + 132, w - 20, {
      size: ui.t.type.body,
      bold: true,
      maxLines: 1,
    });
  });
}

function clipList(context: ScreenRenderContext, layout: Layout, draw: () => void) {
  const { canvas } = context;
  canvas.save();
  canvas.beginPath();
  canvas.rect(layout.left, layout.listTop, layout.contentWidth, layout.listBottom - layout.listTop);
  canvas.clip();
  try {
    draw();
  } finally {
    canvas.restore();
  }
}

function shopHeader(
  context: ScreenRenderContext,
  view: ShopScreenView,
  layout: Layout,
  shards: ShardsView | undefined,
) {
  const { ui, canvas } = context;
  const { type, space } = ui.t;
  const y = layout.sheet.y;
  const hue = shards ? ui.t.color.accent : GOLD;
  ui.tag(canvas, "SHOP", layout.left, y + 49, ui.ink, "left", type.h1);
  const status = shards
    ? `COSMETIC ONLY · ${coins(shards.earned)} SHARDS EARNED`
    : `${String(view.ownedLevels)} / ${String(view.totalLevels)} RANKS OWNED`;
  ui.tag(canvas, status, layout.left, y + 70, ui.t.color.muted, "left", type.caption);
  const balance = shards ? shards.balance : (view.browser?.realCoins ?? view.coins);
  headerStat(
    context,
    {
      value: coins(balance),
      label: shards ? "SHARDS" : "COINS",
      color: ui.readable(hue),
      glyph: shards ? "⬡" : "◆",
    },
    layout.right,
    y + 53,
  );
  const tabWidth = Math.min(300, layout.contentWidth * 0.33);
  tabs(context, view.tabs, (id) => ({ type: "shop.selectTab", id }), y + 22, {
    x: context.width / 2 - tabWidth / 2,
    w: tabWidth,
    h: 52,
  });
  ui.divider(canvas, layout.left, layout.bodyTop - space.sm, layout.contentWidth);
}

function shopFilters(
  context: ScreenRenderContext,
  layout: Layout,
  categories: NonNullable<ShopScreenView["browser"]>["categories"],
  shards: boolean,
) {
  const { ui, canvas, mouse } = context;
  const gap = SHOP_BROWSER.slotGap;
  const rowWidth = shards ? layout.contentWidth : layout.browseWidth;
  const w = (rowWidth - gap * (categories.length - 1)) / categories.length;
  const y = layout.bodyTop;
  const h = SHOP_BROWSER.filterHeight;
  categories.forEach(({ id, label, selected, count }, index) => {
    const x = layout.left + index * (w + gap);
    const rect = { x, y, w, h };
    const color = shards ? ui.t.color.accent : (CATEGORY_COLORS.get(id) ?? ui.t.color.muted);
    const active = selected === true;
    const hovered = ui.pointIn(rect, mouse.x, mouse.y);
    const ink = ui.readable(active || count !== undefined ? color : ui.t.color.muted);
    shopSurface(context, rect, color, active, hovered ? 0.16 : 0.09);
    const baseline = y + Math.round(h * 0.63);
    const size = ui.t.type.micro;
    if (count === undefined) {
      ui.tag(canvas, label, x + w / 2, baseline, ink, "center", size);
    } else {
      ui.tag(canvas, label, x + ui.t.space.sm, baseline, ink, "left", size);
      ui.tag(canvas, String(count), x + w - ui.t.space.sm, baseline, ink, "right", size);
    }
    context.enqueue({ ...rect, label, hiddenBox: true, selected: active, action: { type: "shop.selectCategory", id } });
  });
}

/** The desktop shop uses one shared header/footer and stable browse/inspect geometry for both tabs. */
export function renderShopBrowser(context: ScreenRenderContext, view: ShopScreenView, shelves: Shelves): void {
  const { ui, canvas } = context;
  const browser = view.browser;
  if (!browser) return;
  const { selection, categories, realCoins, upgrades } = browser;
  const layout = shopBrowserLayout(context.width, context.height, ui.t.metric.btnH, view.tab);
  const shards = view.tab === "shards" ? view.shards : undefined;
  shopHeader(context, view, layout, shards);
  shopFilters(context, layout, categories, shards !== undefined);
  const shelf = shards?.shelves.find((entry) => entry.slot === selection.category);
  const activeLoadout = shards?.loadouts.find((loadout) => loadout.active);
  ui.divider(canvas, layout.left, layout.footerY - ui.t.space.xs, layout.contentWidth);
  if (!shards && view.onboarding)
    ui.textBox(canvas, view.onboarding, layout.left, layout.footerY + 18, layout.contentWidth * 0.36, {
      size: ui.t.type.micro,
      color: ui.t.color.muted,
      lineHeight: 17,
      maxLines: 2,
    });
  if (activeLoadout)
    ui.textBox(canvas, `LOADOUT · ${activeLoadout.name}`, layout.left, layout.footerY + 30, layout.browseWidth, {
      size: ui.t.type.caption,
      alpha: ui.t.alpha.muted,
      maxLines: 1,
    });
  if (shelf?.hookReady === false)
    ui.tag(
      canvas,
      "NOT SHOWN IN RUNS YET",
      layout.right,
      layout.footerY + 30,
      ui.t.color.muted,
      "right",
      ui.t.type.micro,
    );
  if (shards && (selection.category === "loadouts" || selection.category === "collections")) {
    const category = selection.category;
    clipList(context, layout, () => {
      let y = layout.listTop - context.scroll;
      for (const block of shelves.management(shards, { left: layout.left, width: layout.contentWidth }, category)) {
        block.draw(y, {
          top: layout.listTop,
          bottom: layout.listBottom,
          enqueue: (control) => {
            if (control.y >= layout.listTop && control.y + control.h <= layout.listBottom) context.enqueue(control);
          },
        });
        y += block.height;
      }
      if (category === "loadouts") equippedLooks(context, layout, shards);
    });
  } else if (shards) {
    const cards = shelf?.cards ?? [];
    clipList(context, layout, () => {
      cosmeticRows(context, layout, cards, selection.item, shards.preview);
    });
    const card = cards.find((entry) => entry.id === selection.item);
    if (card) cosmeticInspector(context, layout, card, shelves, shards);
  } else {
    clipList(context, layout, () => {
      upgradeGrid(context, layout, upgrades, selection.item);
    });
    const item = upgrades.find((entry) => entry.id === selection.item);
    if (item) upgradeInspector(context, layout, item, realCoins);
  }
  pageFooter(
    context,
    { canScrollUp: view.canScrollUp, canScrollDown: view.canScrollDown },
    {
      ...layout,
      bodyBottom: layout.listBottom,
    },
  );
}
