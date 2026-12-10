import { SHOP_BROWSER, shopBrowserLayout } from "../shop-layout";
import type { ScreenRenderContext, ShopScreenView, ShopUpgradeView } from "./contracts";
import { drawCosmeticPreview } from "./cosmetic-preview";
import type { createShardShelves } from "./shard-shelves";
import type { ShardCardView, ShardsView } from "./shard-contracts";
import { chips, page, pageFooter, tabs, type PageLayout } from "./screen-primitives";

const GOLD = "#e0a326";
type Layout = ReturnType<typeof shopBrowserLayout>;
type Shelves = ReturnType<typeof createShardShelves>;
const coins = (value: number): string => value.toLocaleString("en-US");

function browseCard(
  context: ScreenRenderContext,
  layout: Layout,
  rect: { x: number; y: number; w: number; h: number },
  label: string,
  id: string | null,
  selected: boolean,
  accent: string,
): void {
  const { ui, canvas, mouse } = context;
  const visible = rect.y >= layout.listTop && rect.y + rect.h <= layout.listBottom;
  ui.card(canvas, rect.x, rect.y, rect.w, rect.h, visible && ui.pointIn(rect, mouse.x, mouse.y));
  if (selected) ui.spine(canvas, rect.x, rect.y, rect.h, accent);
  if (visible) context.enqueue({ ...rect, label, hiddenBox: true, selected, action: { type: "shop.inspect", id } });
}

function upgradeRows(
  context: ScreenRenderContext,
  layout: Layout,
  items: readonly ShopUpgradeView[],
  selected: string | null,
) {
  const { ui, canvas } = context;
  const { rowPitch } = SHOP_BROWSER;
  items.forEach((item, index) => {
    const y = layout.listTop + index * rowPitch - context.scroll;
    const h = rowPitch - 6;
    if (y + h < layout.listTop || y > layout.listBottom) return;
    const active = item.id === selected;
    const level = item.level ?? 0;
    const maximum = item.maxLevel ?? 0;
    const maxed = level >= maximum;
    browseCard(context, layout, { x: layout.left, y, w: layout.browseWidth, h }, item.label, item.id, active, GOLD);
    if (item.flash) {
      canvas.save();
      canvas.globalAlpha = item.flash * 0.28;
      canvas.fillStyle = GOLD;
      canvas.fillRect(layout.left, y, layout.browseWidth, h);
      canvas.restore();
    }
    ui.tag(canvas, item.glyph ?? "◆", layout.left + 18, y + 30, ui.readable(GOLD), "center", ui.t.type.lead);
    ui.textBox(canvas, item.label, layout.left + 42, y + 29, layout.browseWidth - 252, {
      size: ui.t.type.body,
      bold: active,
      maxLines: 1,
    });
    ui.tag(
      canvas,
      maximum === 1 ? (maxed ? "UNLOCKED" : "NOT OWNED") : `${String(level)}/${String(maximum)}`,
      layout.left + layout.browseWidth - 132,
      y + 29,
      ui.t.color.muted,
      "right",
      ui.t.type.caption,
    );
    ui.tag(
      canvas,
      maxed ? "MAX" : (item.cost ?? ""),
      layout.left + layout.browseWidth - 12,
      y + 29,
      ui.readable(GOLD),
      "right",
      ui.t.type.caption,
    );
  });
}

function upgradeInspector(context: ScreenRenderContext, layout: Layout, item: ShopUpgradeView, balance: number) {
  const { ui, canvas } = context;
  const { type, space } = ui.t;
  const x = layout.inspectorX + space.md;
  const w = layout.inspectorWidth - space.md * 2;
  const level = item.level ?? 0;
  const maximum = item.maxLevel ?? 0;
  const maxed = level >= maximum;
  const cost = item.costCoins ?? 0;
  const accent = ui.readable(GOLD);

  const headingY = layout.listTop + type.micro;
  ui.sectionLabel(canvas, maximum === 1 ? "PERMANENT UNLOCK" : "PERMANENT UPGRADE", x, headingY, w, GOLD);
  const titleY = headingY + type.h2 + space.xs;
  ui.textBox(canvas, item.label.toUpperCase(), x, titleY, w, { size: type.h2, bold: true, maxLines: 1 });
  const description = ui.textBox(
    canvas,
    item.effectDescription ?? item.description ?? "",
    x,
    titleY + type.caption + space.sm,
    w,
    { size: type.caption, maxLines: 3, alpha: ui.t.alpha.soft },
  );

  const rankY = description.lastBaseline + space.lg;
  const rankLabel =
    maximum === 1 ? (maxed ? "UNLOCKED" : "NOT UNLOCKED") : `RANK ${String(level)} / ${String(maximum)}`;
  ui.tag(canvas, rankLabel, x, rankY, accent, "left", type.caption);
  if (maximum > 1) ui.pips(canvas, x + w, rankY + type.micro, maximum, level, accent, w);

  const comparisonY = rankY + (maximum > 1 ? type.micro : 0) + space.lg;
  const half = (w - space.md) / 2;
  const nextX = x + half + space.md;
  const effectY = comparisonY + type.title;
  const effectStyle = { size: type.title, bold: true, maxLines: 2 };
  ui.tag(canvas, maxed ? "MAXIMUM" : "CURRENT", x, comparisonY, ui.t.color.muted, "left", type.micro);
  const current = ui.textBox(canvas, item.currentEffect ?? "—", x, effectY, maxed ? w : half, effectStyle);
  let effectsEnd = current.lastBaseline;
  if (!maxed) {
    ui.tag(canvas, "NEXT RANK", nextX, comparisonY, accent, "left", type.micro);
    const next = ui.textBox(canvas, item.nextEffect ?? "—", nextX, effectY, half, { ...effectStyle, color: accent });
    effectsEnd = Math.max(effectsEnd, next.lastBaseline);
  }

  const ruleY = effectsEnd + space.md;
  ui.divider(canvas, x, ruleY, w);
  let buyY = ruleY + space.md;
  if (!maxed) {
    const affordable = balance >= cost;
    const balanceY = ruleY + space.lg;
    const amount = affordable ? `◆ ${coins(balance - cost)}` : `◆ ${coins(cost - balance)} MORE`;
    ui.tag(canvas, affordable ? "AFTER PURCHASE" : "NEED", x, balanceY, ui.t.color.muted, "left", type.caption);
    ui.tag(canvas, amount, x + w, balanceY, ui.ink, "right", type.caption);
    buyY = balanceY + space.sm;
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
  shelves: Shelves,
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
    drawCosmeticPreview(context, card, { x: x + 8, y: y + 8, w: w - 16, h: 66 });
    ui.textBox(canvas, card.label, x + 10, y + 94, w - 20, { size: ui.t.type.body, bold: true, maxLines: 1 });
    ui.tag(canvas, shelves.buttonLabel(card), x + 10, y + 113, ui.t.color.muted, "left", ui.t.type.micro);
    if (card.isNew)
      ui.tag(canvas, "NEW", x + w - 10, y + 113, ui.readable(ui.t.color.accent), "right", ui.t.type.micro);
  });
}

function cosmeticInspector(
  context: ScreenRenderContext,
  layout: Layout,
  card: ShardCardView,
  shelves: Shelves,
  balance: number,
) {
  const { ui, canvas } = context;
  const x = layout.inspectorX + 16;
  const w = layout.inspectorWidth - 32;
  const y = layout.listTop;
  const buyY = layout.listBottom - ui.t.metric.btnH;
  drawCosmeticPreview(context, card, { x, y, w, h: 166 }, true);
  ui.tag(
    canvas,
    [card.tier || "GAME LOOK", card.collection].filter(Boolean).join(" · "),
    x,
    y + 190,
    ui.readable(ui.t.color.accent),
    "left",
    ui.t.type.micro,
  );
  ui.textBox(canvas, card.label.toUpperCase(), x, y + 224, w, { size: ui.t.type.h2, bold: true, maxLines: 1 });
  if (card.note)
    ui.textBox(canvas, card.note, x, y + 251, w, {
      size: ui.t.type.caption,
      lineHeight: 20,
      maxLines: 3,
      alpha: ui.t.alpha.soft,
    });
  const { action, enabled } = shelves.cardAction(card);
  if (card.state === "available" && card.price !== undefined) {
    const cost = card.price;
    const message =
      balance >= cost ? `AFTER PURCHASE  ⬡ ${coins(balance - cost)}` : `NEED  ⬡ ${coins(cost - balance)} MORE`;
    ui.tag(canvas, message, x, buyY - 16, ui.t.color.muted, "left", ui.t.type.caption);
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
    drawCosmeticPreview(context, card, { x: x + 8, y: y + 20, w: w - 16, h: 86 });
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

/** The desktop shop uses one shared header/footer and stable browse/inspect geometry for both tabs. */
export function renderShopBrowser(context: ScreenRenderContext, view: ShopScreenView, shelves: Shelves): void {
  const { ui, canvas } = context;
  const browser = view.browser;
  if (!browser) return;
  const { selection, categories, realCoins } = browser;
  const layout = shopBrowserLayout(context.width, context.height, ui.t.metric.btnH);
  const frame: PageLayout = {
    sheet: layout.sheet,
    left: layout.left,
    right: layout.right,
    contentWidth: layout.contentWidth,
    bodyTop: layout.listTop,
    bodyBottom: layout.listBottom,
    footerY: layout.footerY,
  };
  const shards = view.tab === "shards" ? view.shards : undefined;
  const hue = shards ? ui.t.color.accent : GOLD;
  page(
    context,
    {
      title: "SHOP",
      hue,
      stat: {
        value: coins(shards?.balance ?? view.coins),
        label: shards ? "SHARDS" : "COINS",
        color: ui.readable(hue),
        glyph: shards ? "⬡" : "◆",
      },
    },
    frame,
  );
  tabs(context, view.tabs, (id) => ({ type: "shop.selectTab", id }), layout.tabsY);
  const shelf = shards?.shelves.find((entry) => entry.slot === selection.category);
  const status = shards
    ? shelf?.hookReady === false
      ? "NOT SHOWN IN RUNS YET"
      : `COSMETIC ONLY · ${coins(shards.earned)} SHARDS EARNED`
    : (view.onboarding ??
      `${String(view.ownedLevels)} / ${String(view.totalLevels)} RANKS OWNED · ${coins(view.lifetimeEarned)} COINS EARNED`);
  ui.textBox(canvas, status, layout.left, layout.statusY, layout.contentWidth, {
    size: ui.t.type.caption,
    alpha: ui.t.alpha.muted,
    maxLines: 1,
  });
  const activeLoadout = shards?.loadouts.find((loadout) => loadout.active);
  if (activeLoadout)
    ui.textBox(canvas, `LOADOUT · ${activeLoadout.name}`, layout.right, layout.statusY, layout.inspectorWidth, {
      size: ui.t.type.caption,
      alpha: ui.t.alpha.muted,
      maxLines: 1,
      align: "right",
    });
  const managing = shards !== undefined && (selection.category === "loadouts" || selection.category === "collections");
  if (!managing) {
    canvas.save();
    canvas.globalAlpha = ui.t.alpha.faint * 0.48;
    canvas.fillStyle = ui.t.color.muted;
    canvas.fillRect(layout.inspectorX - SHOP_BROWSER.gap / 2, layout.listTop, 1, layout.listBottom - layout.listTop);
    canvas.restore();
  }
  if (categories.length > 0)
    chips(context, categories, (id) => ({ type: "shop.selectCategory", id }), {
      y: layout.categoryY,
      height: 36,
      left: layout.left,
      width: ((shards ? layout.contentWidth : layout.browseWidth) - 8 * (categories.length - 1)) / categories.length,
    });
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
      cosmeticRows(context, layout, cards, selection.item, shelves);
    });
    const card = cards.find((entry) => entry.id === selection.item);
    if (card) cosmeticInspector(context, layout, card, shelves, shards.balance);
  } else {
    const items = view.sections.find((section) => section.id === selection.category)?.items ?? [];
    clipList(context, layout, () => {
      upgradeRows(context, layout, items, selection.item);
    });
    const item = items.find((entry) => entry.id === selection.item);
    if (item) upgradeInspector(context, layout, item, realCoins);
  }
  pageFooter(context, { canScrollUp: view.canScrollUp, canScrollDown: view.canScrollDown }, frame);
}
