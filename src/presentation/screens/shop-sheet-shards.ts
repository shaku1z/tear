import { DEFAULT_LOADOUT_ID, MAX_LOADOUTS } from "../../domain/cosmetic-types";
import { SHOP_BROWSER } from "../shop-layout";
import { SHARD_SHELF } from "../shard-shelves-snapshot";
import type { ScreenControl, ScreenRenderContext } from "./contracts";
import { drawCosmeticPreview } from "./cosmetic-preview";
import type { createShardShelves } from "./shard-shelves";
import type { ShardCardView, ShardCollectionView, ShardsView } from "./shard-contracts";
import type { SheetMotion } from "./sheet/motion";
import { COIN_GOLD, inkOn, SHARD_HUE } from "./sheet/palette";
import { hovered, measure, roundRect, say, sayLines, type Tone } from "./sheet/style";
import { channels, glint, phaseOf, type Deal } from "./sheet/juice";
import { burstRing, popText, rays, type Moments } from "./shop-sheet-fx";
import {
  BRIGHT_GOLD,
  coins,
  glassCard,
  type Box,
  type createUpgradePanels,
  type ShopLayout,
} from "./shop-sheet-upgrades";

type Shelves = ReturnType<typeof createShardShelves>;
type Buy = ReturnType<typeof createUpgradePanels>["buyButton"];
/** The loadout row's slots: one per loadout, + NEW, then RENAME and DELETE for the active one. */
const LOADOUT_ROW_SLOTS = MAX_LOADOUTS + 3;

const STATE_LABELS: Readonly<Record<ShardCardView["state"], string>> = {
  equipped: "✓ EQUIPPED",
  owned: "OWNED",
  available: "AVAILABLE",
  locked: "LOCKED",
  elsewhere: "EARNED IN PLAY",
};

function cosmeticNote(card: ShardCardView, preview: ShardsView["preview"]): string {
  if (card.note) return card.note;
  if (card.slot === "blade" && card.id !== null) return "Changes the Sword’s tip glow.";
  if (card.slot === "trail" && preview?.lowGraphics) return "Swing trails are hidden on Low graphics.";
  if (card.slot === "title" || card.slot === "banner") return "Shown on your profile.";
  return "";
}

/** The Shards page: looks as cards beside a large inspector, and the loadouts and collections pages. */
/** How far along a look is, so a purchase or an equip starts its moment. */
const STATE_RANK: Readonly<Record<ShardCardView["state"], number>> = {
  elsewhere: 0,
  locked: 0,
  available: 1,
  owned: 2,
  equipped: 3,
};

export function createShardPanels(
  context: ScreenRenderContext,
  motion: SheetMotion,
  shelves: Shelves,
  buy: Buy,
  moments: Moments,
) {
  /** A look's preview, square-cornered like a run's. */
  function framed(card: ShardCardView, box: Box, view: ShardsView, animated: boolean) {
    const { canvas } = context;
    canvas.save();
    canvas.beginPath();
    canvas.rect(box.x, box.y, box.w, box.h);
    canvas.clip();
    drawCosmeticPreview(context, card, box, view.preview, animated);
    canvas.restore();
  }

  /** A small rounded chip with its text; returns its width. */
  function chip(x: number, y: number, text: string, fill: string, ink: string, align: "left" | "right" = "left") {
    const { canvas } = context,
      w = measure(context, text, 10, 700) + text.length + 16,
      left = align === "right" ? x - w : x;
    canvas.save();
    roundRect(canvas, left, y - 13, w, 18, 9);
    canvas.fillStyle = fill;
    canvas.fill();
    canvas.restore();
    say(context, text, left + 8, y, { size: 10, weight: 700, color: ink, track: 1 });
    return w;
  }

  /** The current shelf's looks, two to a row, dealt in. */
  function cards(
    layout: ShopLayout,
    list: readonly ShardCardView[],
    selected: string | null,
    view: ShardsView,
    tone: Tone,
    deal: Deal,
  ) {
    const gap = 12,
      w = (layout.browseWidth - gap) / SHOP_BROWSER.cardColumns,
      h = SHOP_BROWSER.cardPitch - 8,
      paper = tone.palette.bottom,
      shard = inkOn(SHARD_HUE, paper, tone.accent);
    list.forEach((card, index) => {
      const row = Math.floor(index / SHOP_BROWSER.cardColumns),
        x = layout.left + (index % SHOP_BROWSER.cardColumns) * (w + gap),
        y = layout.listTop + row * SHOP_BROWSER.cardPitch - context.scroll;
      moments.note(context, `look:${card.slot}:${card.id ?? "default"}`, STATE_RANK[card.state]);
      if (y + h < layout.listTop || y > layout.listBottom) return;
      const { canvas } = context,
        landed = deal(0.06 + Math.min(6, row) * 0.06 + (index % 2) * 0.03),
        chosen = card.id === selected,
        equipped = card.state === "equipped";
      canvas.save();
      canvas.globalAlpha *= landed;
      const top = glassCard(
        context,
        motion,
        `look:${card.slot}:${card.id ?? "default"}`,
        { x, y, w, h },
        {
          hue: SHARD_HUE,
          selected: chosen,
          landed,
          radius: 14,
        },
      );
      framed(card, { x: x + 8, y: top + 8, w: w - 16, h: 76 }, view, false);
      burstRing(
        context,
        { x, y: top, w, h },
        moments.age(context, `look:${card.slot}:${card.id ?? "default"}`),
        SHARD_HUE,
      );
      if (card.isNew) {
        chip(x + w - 14, top + 26, "NEW", SHARD_HUE, "#ffffff", "right");
        if (!context.reducedMotion)
          glint(
            canvas,
            x + w - 16,
            top + 12,
            4,
            "#ffffff",
            Math.max(0, Math.sin(context.time * 2 + phaseOf(card.id ?? "") * 6)),
          );
      }
      say(context, card.label, x + 14, top + 104, { size: 14, weight: 700, color: tone.ink, max: w - 28 });
      say(context, [card.tier, card.collection].filter(Boolean).join(" · "), x + 14, top + 120, {
        size: 11,
        color: tone.muted,
        max: w - 28,
      });
      const label = STATE_LABELS[card.state];
      if (equipped) chip(x + 14, top + 137, label, shard, "#ffffff");
      else say(context, label, x + 14, top + 137, { size: 10, weight: 700, color: tone.muted, track: 1 });
      if (card.price !== undefined && card.state !== "owned")
        say(context, `⬡ ${coins(card.price)}`, x + w - 14, top + 137, {
          size: 12,
          weight: 700,
          color: card.affordable ? shard : tone.muted,
          align: "right",
        });
      context.enqueue({
        x,
        y,
        w,
        h,
        label: card.label,
        hiddenBox: true,
        selected: chosen,
        action: { type: "shop.inspect", id: card.id },
      });
      canvas.restore();
    });
  }

  /** The chosen look, large and alive, with what it is and its one action. */
  function inspector(layout: ShopLayout, card: ShardCardView, view: ShardsView, tone: Tone, enter: number) {
    const { canvas, ui } = context,
      { space, metric } = ui.t,
      paper = tone.palette.bottom,
      shard = inkOn(SHARD_HUE, paper, tone.accent),
      panel = {
        x: layout.inspectorX,
        y: layout.listTop,
        w: layout.inspectorWidth,
        h: layout.listBottom - layout.listTop,
      },
      x = panel.x + space.md,
      w = panel.w - space.md * 2,
      y = panel.y + space.md,
      buyY = layout.listBottom - space.lg - metric.btnH,
      listen = card.song ? metric.btnH + space.md + 8 : 0,
      previewHeight = Math.max(94, Math.min(260, buyY - y - 142 - listen)),
      bottom = y + previewHeight;
    glassCard(context, motion, "look:inspector", panel, {
      hue: SHARD_HUE,
      selected: false,
      landed: 1,
      radius: 16,
    });
    canvas.save();
    canvas.globalAlpha *= enter;
    canvas.translate((1 - enter) * 22, 0);
    const age = moments.age(context, `look:${card.slot}:${card.id ?? "default"}`),
      punch = context.reducedMotion ? 0 : Math.max(0, 1 - age / 0.4);
    canvas.save();
    roundRect(canvas, panel.x, panel.y, panel.w, panel.h, 16);
    canvas.clip();
    rays(context, { x: x + w / 2, y: y + previewHeight / 2 }, w * 0.75, SHARD_HUE, 0.8 + punch);
    canvas.restore();
    // The look in a lit case: a glowing frame of the Shards colour around the live preview.
    canvas.save();
    canvas.shadowColor = SHARD_HUE;
    canvas.shadowBlur = 18 + punch * 24;
    canvas.fillStyle = SHARD_HUE;
    canvas.fillRect(x - 2, y - 2, w + 4, previewHeight + 4);
    canvas.restore();
    framed(card, { x, y, w, h: previewHeight }, view, true);
    popText(
      context,
      card.state === "equipped" ? "EQUIPPED" : "UNLOCKED",
      { x: x + w / 2, y: y + previewHeight / 2 },
      age,
      "#7ff0ff",
    );
    say(context, [card.tier || "GAME LOOK", card.collection].filter(Boolean).join(" · "), x, bottom + 28, {
      size: 12,
      weight: 700,
      color: shard,
      track: 2,
    });
    say(context, card.label.toUpperCase(), x, bottom + 56, { size: 22, weight: 700, color: tone.ink, max: w });
    const note = cosmeticNote(card, view.preview);
    if (note)
      sayLines(context, note, x, bottom + 80, w, {
        size: 13,
        color: tone.muted,
        lineHeight: 18,
        maxLines: 3,
        body: true,
      });
    if (card.song) {
      const box = { x, y: buyY - space.sm - 34 - metric.btnH, w, h: metric.btnH },
        on = hovered(context, box.x, box.y, box.w, box.h);
      canvas.save();
      roundRect(canvas, box.x, box.y, box.w, box.h, box.h / 2);
      canvas.strokeStyle = shard;
      canvas.lineWidth = on ? 2 : 1.5;
      canvas.stroke();
      canvas.restore();
      const label = card.song.previewing ? "■  STOP" : "▶  PREVIEW";
      say(context, label, box.x + box.w / 2, box.y + box.h / 2 + 5, {
        size: 14,
        weight: 700,
        color: shard,
        align: "center",
        track: 1,
      });
      context.enqueue({ ...box, label, hiddenBox: true, action: card.song.preview });
    }
    if (card.state === "available" && card.price !== undefined) {
      const affordable = view.balance >= card.price;
      say(context, affordable ? "AFTER PURCHASE" : "NEED", x, buyY - space.sm, {
        size: 12,
        weight: 700,
        color: tone.muted,
        track: 1,
      });
      say(
        context,
        affordable ? `⬡ ${coins(view.balance - card.price)}` : `⬡ ${coins(card.price - view.balance)} MORE`,
        x + w,
        buyY - space.sm,
        { size: 13, weight: 700, color: affordable ? tone.ink : tone.muted, align: "right" },
      );
    }
    canvas.restore();
    const { action, enabled } = shelves.cardAction(card),
      label = card.state === "available" ? `UNLOCK  ·  ${shelves.buttonLabel(card)}` : shelves.buttonLabel(card);
    buy(
      { x, y: buyY, w, h: metric.btnH },
      label,
      enabled,
      card.state === "equipped",
      action,
      tone,
      SHARD_HUE,
      "#ffffff",
    );
  }

  /** A pill control in the loadout row. */
  function rowPill(
    box: Box,
    label: string,
    o: Readonly<{ selected?: boolean; enabled?: boolean; danger?: boolean }>,
    tone: Tone,
  ) {
    const { canvas } = context,
      enabled = o.enabled !== false,
      lift = motion.lift(
        context,
        `loadout:${label}:${String(box.x)}`,
        enabled && hovered(context, box.x, box.y, box.w, box.h),
      ),
      colour = o.danger ? "#c2453a" : inkOn(SHARD_HUE, tone.palette.bottom, tone.accent),
      solid = o.selected === true || o.danger === true;
    canvas.save();
    canvas.globalAlpha *= enabled ? 1 : 0.4;
    roundRect(canvas, box.x, box.y - lift * 2, box.w, box.h, box.h / 2);
    if (solid) {
      canvas.shadowColor = colour;
      canvas.shadowBlur = 14;
      canvas.fillStyle = o.danger ? colour : SHARD_HUE;
      canvas.fill();
      canvas.shadowBlur = 0;
    } else {
      canvas.fillStyle = `rgba(255, 255, 255, ${String(0.07 + lift * 0.06)})`;
      canvas.fill();
      canvas.strokeStyle = lift > 0.05 ? colour : "rgba(255, 255, 255, 0.16)";
      canvas.lineWidth = 1.5;
      canvas.stroke();
    }
    say(context, label, box.x + box.w / 2, box.y - lift * 2 + box.h / 2 + 5, {
      size: 12,
      weight: 700,
      color: solid ? "#ffffff" : tone.ink,
      align: "center",
      track: 1,
      max: box.w - 12,
    });
    canvas.restore();
  }

  /** LOADOUTS: one pill per loadout (the active one lit), + NEW, RENAME and DELETE; then the looks worn now. */
  function loadouts(
    layout: ShopLayout,
    view: ShardsView,
    tone: Tone,
    deal: Deal,
    enqueue: (control: ScreenControl) => void,
  ) {
    const span = { left: layout.left, width: layout.contentWidth },
      gap = SHARD_SHELF.gap / 2,
      w = (span.width - (LOADOUT_ROW_SLOTS - 1) * gap) / LOADOUT_ROW_SLOTS,
      at = (slot: number) => span.left + slot * (w + gap),
      h = SHARD_SHELF.bar,
      y = layout.listTop + SHARD_SHELF.head - context.scroll,
      active = view.loadouts.find((loadout) => loadout.active);
    head(
      "LOADOUTS",
      layout.listTop - context.scroll,
      `${String(view.loadouts.length)} / ${String(MAX_LOADOUTS)}`,
      layout,
      tone,
    );
    const put = (slot: number, label: string, action: ScreenControl["action"], o: Parameters<typeof rowPill>[2]) => {
      const box = { x: at(slot), y, w, h };
      rowPill(box, label, o, tone);
      enqueue({ ...box, label, hiddenBox: true, selected: o.selected === true, enabled: o.enabled !== false, action });
    };
    view.loadouts.forEach((loadout, index) => {
      put(index, loadout.name, { type: "shards.useLoadout", id: loadout.id }, { selected: loadout.active });
    });
    if (view.canAddLoadout) put(view.loadouts.length, "+ NEW", { type: "shards.newLoadout" }, {});
    if (active) {
      put(LOADOUT_ROW_SLOTS - 2, "RENAME", { type: "shards.renameLoadout", id: active.id }, {});
      put(
        LOADOUT_ROW_SLOTS - 1,
        view.deleteArmed ? "CONFIRM" : "DELETE",
        { type: "shards.deleteLoadout", id: active.id },
        {
          enabled: active.id !== DEFAULT_LOADOUT_ID,
          danger: view.deleteArmed,
        },
      );
    }
    // The looks this loadout wears, one card per shelf.
    const worn = view.shelves.flatMap((shelf) => {
        const card = shelf.cards.find((entry) => entry.state === "equipped");
        return card ? [{ shelf, card }] : [];
      }),
      cardGap = 12,
      cw = (span.width - cardGap * Math.max(0, view.shelves.length - 1)) / Math.max(1, view.shelves.length),
      top = layout.listTop + 108 - context.scroll;
    head(
      `WORN BY ${active?.name.toUpperCase() ?? "THIS LOADOUT"}`,
      top - SHARD_SHELF.head + 6,
      undefined,
      layout,
      tone,
    );
    const shard = inkOn(SHARD_HUE, tone.palette.bottom, tone.accent);
    view.shelves.forEach((shelf, index) => {
      const entry = worn.find((item) => item.shelf === shelf);
      if (!entry) return;
      const { canvas } = context,
        x = span.left + index * (cw + cardGap),
        landed = deal(0.12 + index * 0.05);
      canvas.save();
      canvas.globalAlpha *= landed;
      const cardTop = glassCard(
        context,
        motion,
        `worn:${shelf.slot}`,
        { x, y: top + 12, w: cw, h: 196 },
        {
          hue: SHARD_HUE,
          selected: false,
          landed,
          radius: 14,
        },
      );
      framed(entry.card, { x: x + 8, y: cardTop + 8, w: cw - 16, h: 136 }, view, false);
      say(context, shelf.label, x + 12, cardTop + 166, {
        size: 10,
        weight: 700,
        color: shard,
        track: 1.5,
        max: cw - 24,
      });
      say(context, entry.card.label, x + 12, cardTop + 185, { size: 13, weight: 700, color: tone.ink, max: cw - 24 });
      canvas.restore();
    });
  }

  /** COLLECTIONS: each set as a bar that fills with what you own; a finished set wears gold. */
  function collections(layout: ShopLayout, view: ShardsView, tone: Tone, deal: Deal) {
    head("COLLECTIONS", layout.listTop - context.scroll, undefined, layout, tone);
    view.collections.forEach((collection, index) => {
      const y = layout.listTop + SHARD_SHELF.head + index * (SHARD_SHELF.bar + SHARD_SHELF.gap) - context.scroll;
      strip(collection, layout, y, tone, deal(0.08 + index * 0.05));
    });
    const below =
      layout.listTop +
      SHARD_SHELF.head +
      view.collections.length * (SHARD_SHELF.bar + SHARD_SHELF.gap) +
      SHARD_SHELF.shelfGap -
      context.scroll;
    summary(layout, view, below, tone, deal);
  }

  /** YOUR LOOKS: every shelf's owned looks against all of them, each bar filling as it deals in. */
  function summary(layout: ShopLayout, view: ShardsView, top: number, tone: Tone, deal: Deal) {
    const owned = (list: readonly ShardCardView[]) =>
        list.filter((card) => card.state === "owned" || card.state === "equipped").length,
      all = view.shelves.reduce((total, shelf) => total + shelf.cards.length, 0),
      mine = view.shelves.reduce((total, shelf) => total + owned(shelf.cards), 0);
    head("YOUR LOOKS", top, `${String(mine)} / ${String(all)} OWNED`, layout, tone);
    const { summaryColumns: columns, summaryPitch: pitch } = SHOP_BROWSER,
      gap = 12,
      w = (layout.contentWidth - gap * (columns - 1)) / columns,
      h = pitch - gap,
      shard = inkOn(SHARD_HUE, tone.palette.bottom, tone.accent),
      { canvas } = context;
    view.shelves.forEach((shelf, index) => {
      const x = layout.left + (index % columns) * (w + gap),
        y = top + SHARD_SHELF.head + Math.floor(index / columns) * pitch,
        landed = deal(0.14 + index * 0.04),
        have = owned(shelf.cards),
        total = shelf.cards.length,
        full = total > 0 && have === total;
      canvas.save();
      canvas.globalAlpha *= landed;
      const cardTop = glassCard(
        context,
        motion,
        `shelf:${shelf.slot}`,
        { x, y, w, h },
        {
          hue: full ? COIN_GOLD : SHARD_HUE,
          selected: false,
          landed,
        },
      );
      say(context, shelf.label, x + 18, cardTop + 26, {
        size: 12,
        weight: 700,
        color: tone.ink,
        track: 1.5,
        max: w - 90,
      });
      say(context, `${String(have)} / ${String(total)}`, x + w - 16, cardTop + 26, {
        size: 13,
        weight: 700,
        color: full ? BRIGHT_GOLD : shard,
        align: "right",
      });
      const bar = { x: x + 18, y: cardTop + h - 22, w: w - 36, h: 6 },
        share = motion.toward(context, `shelf:${shelf.slot}`, total === 0 ? 0 : (have / total) * landed);
      canvas.save();
      roundRect(canvas, bar.x, bar.y, bar.w, bar.h, 3);
      canvas.fillStyle = tone.line;
      canvas.fill();
      if (share > 0) {
        roundRect(canvas, bar.x, bar.y, bar.w * share, bar.h, 3);
        canvas.fillStyle = full ? COIN_GOLD : shard;
        canvas.fill();
      }
      canvas.restore();
      if (full && !context.reducedMotion)
        glint(canvas, bar.x + bar.w, bar.y + 3, 4, COIN_GOLD, Math.max(0, Math.sin(context.time * 1.5 + index)));
      canvas.restore();
    });
  }

  function strip(collection: ShardCollectionView, layout: ShopLayout, y: number, tone: Tone, landed: number) {
    const { canvas } = context,
      x = layout.left,
      w = layout.contentWidth,
      h = SHARD_SHELF.bar,
      share = collection.total === 0 ? 0 : collection.owned / collection.total,
      shown = motion.toward(context, `set:${collection.id}`, share * landed);
    canvas.save();
    canvas.globalAlpha *= landed;
    glassCard(
      context,
      motion,
      `set:${collection.id}`,
      { x, y, w, h },
      { hue: SHARD_HUE, selected: false, landed, radius: h / 2 },
    );
    canvas.save();
    roundRect(canvas, x, y + (1 - landed) * 14, w, h, h / 2);
    canvas.clip();
    canvas.fillStyle = collection.complete
      ? `rgba(${channels(COIN_GOLD, "224, 163, 38")}, 0.22)`
      : `rgba(${channels(SHARD_HUE, "15, 159, 176")}, 0.14)`;
    canvas.fillRect(x, y, w * shown, h + 20);
    canvas.restore();
    const baseline = y + (1 - landed) * 14 + h / 2 + 5;
    if (collection.complete) {
      say(context, "✓", x + 20, baseline, { size: 14, weight: 700, color: BRIGHT_GOLD, align: "center" });
      if (!context.reducedMotion)
        glint(
          canvas,
          x + 30,
          baseline - 14,
          3.5,
          COIN_GOLD,
          Math.max(0, Math.sin(context.time * 1.5 + phaseOf(collection.id) * 6)),
        );
    }
    const left = x + (collection.complete ? 38 : 18);
    const nameW = say(context, collection.name.toUpperCase(), left, baseline, {
      size: 13,
      weight: 700,
      color: tone.ink,
      track: 1,
    });
    say(context, `${String(collection.owned)} / ${String(collection.total)}`, left + nameW + 14, baseline, {
      size: 12,
      color: tone.muted,
    });
    const status = collection.complete
      ? `COMPLETE${collection.reward ? ` · ${collection.reward.toUpperCase()} EARNED` : ""}`
      : collection.note || (collection.reward ? `REWARD · ${collection.reward.toUpperCase()}` : "");
    say(context, status, x + w - 18, baseline, {
      size: 11,
      weight: 700,
      color: collection.complete ? BRIGHT_GOLD : tone.muted,
      align: "right",
      track: 1,
    });
    canvas.restore();
  }

  /** A page heading: the accent tick, its label and an optional note at the right. */
  function head(label: string, y: number, note: string | undefined, layout: ShopLayout, tone: Tone) {
    const { canvas } = context;
    canvas.save();
    canvas.fillStyle = inkOn(SHARD_HUE, tone.palette.bottom, tone.accent);
    canvas.fillRect(layout.left, y + 8, 3, 12);
    canvas.restore();
    say(context, label, layout.left + 12, y + 19, { size: 12, weight: 700, color: tone.muted, track: 2 });
    if (note) say(context, note, layout.right, y + 19, { size: 12, color: tone.muted, align: "right" });
  }

  return { cards, inspector, loadouts, collections };
}
