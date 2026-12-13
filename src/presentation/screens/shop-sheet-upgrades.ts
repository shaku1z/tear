import { SHOP_BROWSER, SHOP_CATEGORY_COLORS, type shopBrowserLayout } from "../shop-layout";
import { SHOP_CATEGORIES } from "../shop-snapshot";
import type { ScreenAction, ScreenRenderContext, ShopUpgradeView } from "./contracts";
import type { SheetMotion } from "./sheet/motion";
import { COIN_GOLD, COIN_INK, inkOn } from "./sheet/palette";
import { drawRaised, hovered, roundRect, say, sayLines, SHADE, type Tone } from "./sheet/style";
import { channels, clamp01, glint, halo, phaseOf, type Deal } from "./sheet/juice";

export type ShopLayout = ReturnType<typeof shopBrowserLayout>;
export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

export const coins = (value: number): string => value.toLocaleString("en-US");

/** An upgrade's colour: its category's, or the coin gold. */
export const upgradeColour = (item: ShopUpgradeView): string =>
  SHOP_CATEGORY_COLORS.get(item.category ?? "") ?? COIN_GOLD;

/**
 * A raised card that lifts under the pointer, with a spine in its colour and a ring when chosen.
 * Returns the card's top after its lift and its landing.
 */
export function raisedCard(
  context: ScreenRenderContext,
  motion: SheetMotion,
  key: string,
  box: Box,
  o: Readonly<{ accent: string; selected: boolean; landed: number; radius?: number; spine?: boolean }>,
): number {
  const { canvas } = context,
    radius = o.radius ?? 12,
    lift = motion.lift(context, key, hovered(context, box.x, box.y, box.w, box.h)),
    top = box.y - lift * 3 + (1 - o.landed) * 14;
  drawRaised(canvas, { x: box.x, y: top, w: box.w, h: box.h }, context.pixelScale, {
    radius,
    fill: o.selected ? "rgba(255, 255, 255, 1)" : "rgba(255, 255, 255, 0.84)",
    shadow: SHADE,
    alpha: (o.selected ? 0.16 : 0.07) + lift * 0.1,
    blur: 10 + lift * 12,
    offsetY: 3 + lift * 5,
    stroke: "rgba(255, 255, 255, 1)",
  });
  if (o.spine !== false) {
    canvas.save();
    roundRect(canvas, box.x, top, box.w, box.h, radius);
    canvas.clip();
    canvas.fillStyle = o.accent;
    canvas.fillRect(box.x, top, (o.selected ? 5 : 3) + lift * 2, box.h);
    canvas.restore();
  }
  if (o.selected) {
    canvas.save();
    roundRect(canvas, box.x + 1, top + 1, box.w - 2, box.h - 2, radius - 1);
    canvas.strokeStyle = o.accent;
    canvas.lineWidth = 2;
    canvas.stroke();
    canvas.restore();
  }
  return top;
}

/** A rank as segments, filled to `filled` (fractional while it eases); the next segment breathes when buyable. */
export function rankBar(
  context: ScreenRenderContext,
  box: Box,
  count: number,
  filled: number,
  color: string,
  o: Readonly<{ track: string; next?: boolean; gap?: number }>,
) {
  const { canvas } = context,
    gap = o.gap ?? 3,
    w = (box.w - gap * (count - 1)) / Math.max(1, count),
    breath = context.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(context.time * 3.2);
  canvas.save();
  for (let index = 0; index < count; index += 1) {
    const x = box.x + index * (w + gap),
      part = clamp01(filled - index);
    roundRect(canvas, x, box.y, w, box.h, Math.min(3, box.h / 2));
    canvas.fillStyle = o.track;
    canvas.fill();
    if (part > 0) {
      roundRect(canvas, x, box.y, w * part, box.h, Math.min(3, box.h / 2));
      canvas.fillStyle = color;
      canvas.fill();
    } else if (o.next === true && index === Math.floor(filled)) {
      roundRect(canvas, x, box.y, w, box.h, Math.min(3, box.h / 2));
      canvas.fillStyle = `rgba(${channels(COIN_GOLD, "224, 163, 38")}, ${String(0.25 + 0.4 * breath)})`;
      canvas.fill();
    }
  }
  canvas.restore();
}

/** A purchase's moment on its card: a gold wash and a sheen across it while `flash` fades. */
function purchaseFlash(context: ScreenRenderContext, box: Box, flash: number) {
  if (flash <= 0) return;
  const { canvas } = context,
    sweep = box.x - box.w * 0.4 + (1 - flash) * box.w * 1.8;
  canvas.save();
  roundRect(canvas, box.x, box.y, box.w, box.h, 12);
  canvas.clip();
  canvas.globalAlpha = flash * 0.3;
  canvas.fillStyle = COIN_GOLD;
  canvas.fillRect(box.x, box.y, box.w, box.h);
  canvas.globalAlpha = flash * 0.7;
  const sheen = canvas.createLinearGradient(sweep, 0, sweep + box.w * 0.4, 0);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.9)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  canvas.fillStyle = sheen;
  canvas.fillRect(box.x, box.y, box.w, box.h);
  canvas.restore();
}

/** The Upgrades page: the grid of upgrade cards and the inspector of the chosen one. */
export function createUpgradePanels(context: ScreenRenderContext, motion: SheetMotion) {
  /** The upgrades a row at a time, each card dealt in after the row above it. */
  function grid(
    layout: ShopLayout,
    items: readonly ShopUpgradeView[],
    selected: string | null,
    tone: Tone,
    deal: Deal,
  ) {
    const { slotPitch, slotGap } = SHOP_BROWSER,
      w = (layout.browseWidth - slotGap * (layout.columns - 1)) / layout.columns,
      h = slotPitch - slotGap,
      paper = tone.palette.bottom;
    items.forEach((item, index) => {
      const row = Math.floor(index / layout.columns),
        x = layout.left + (index % layout.columns) * (w + slotGap),
        y = layout.listTop + row * slotPitch - context.scroll;
      if (y + h <= layout.listTop || y >= layout.listBottom) return;
      const landed = deal(0.06 + Math.min(8, row) * 0.05 + (index % layout.columns) * 0.015),
        accent = inkOn(upgradeColour(item), paper, tone.accent),
        level = item.level ?? 0,
        maximum = item.maxLevel ?? 0,
        maxed = level >= maximum,
        chosen = item.id === selected,
        { canvas } = context;
      canvas.save();
      canvas.globalAlpha *= landed;
      const top = raisedCard(context, motion, `shop:${item.id}`, { x, y, w, h }, { accent, selected: chosen, landed });
      purchaseFlash(context, { x, y: top, w, h }, item.flash ?? 0);
      const cx = x + 24,
        cy = top + 22;
      canvas.save();
      canvas.beginPath();
      canvas.arc(cx, cy, 12, 0, Math.PI * 2);
      canvas.fillStyle = `rgba(${channels(upgradeColour(item), "50, 142, 145")}, ${chosen ? "0.22" : "0.13"})`;
      canvas.fill();
      canvas.restore();
      say(context, item.glyph ?? "◆", cx, cy + 5, { size: 13, color: accent, align: "center" });
      say(context, item.label, x + 44, top + 27, { size: 14, weight: 700, color: tone.ink, max: w - 52 });
      say(context, item.summary ?? "", x + 14, top + 48, { size: 11, color: tone.muted, max: w - 24 });
      const price = maxed ? (maximum === 1 ? "OWNED" : "MAX") : `◆ ${coins(item.costCoins ?? 0)}`,
        canBuy = !maxed && item.enabled === true,
        priceW = say(context, price, x + w - 12, top + 63, {
          size: 12,
          weight: 700,
          color: maxed ? accent : canBuy ? inkOn(COIN_INK, paper, COIN_INK) : tone.muted,
          align: "right",
        });
      if (maximum > 1)
        rankBar(
          context,
          { x: x + 14, y: top + 57, w: Math.max(24, w - 40 - priceW), h: 5 },
          maximum,
          motion.toward(context, `shop:rank:${item.id}`, level),
          accent,
          { track: tone.line, next: canBuy, gap: 2 },
        );
      else say(context, maxed ? "UNLOCKED" : "UNLOCK", x + 14, top + 63, { size: 10, weight: 700, color: tone.muted });
      if (maxed && !context.reducedMotion)
        glint(
          canvas,
          x + w - 12 - priceW - 8,
          top + 56,
          3.5,
          COIN_GOLD,
          Math.max(0, Math.sin(context.time * 1.4 + phaseOf(item.id) * 6)),
        );
      context.enqueue({
        x,
        y,
        w,
        h,
        label: item.label,
        hiddenBox: true,
        selected: chosen,
        action: { type: "shop.inspect", id: item.id },
      });
      canvas.restore();
    });
  }

  /** The chosen upgrade, large: its emblem, what it does, its rank, now against next, and the purchase. */
  function inspector(layout: ShopLayout, item: ShopUpgradeView, balance: number, tone: Tone, enter: number) {
    const { canvas, ui } = context,
      { space, metric } = ui.t,
      paper = tone.palette.bottom,
      colour = upgradeColour(item),
      accent = inkOn(colour, paper, tone.accent),
      gold = inkOn(COIN_INK, paper, COIN_INK),
      panel = {
        x: layout.inspectorX,
        y: layout.bodyTop,
        w: layout.inspectorWidth,
        h: layout.listBottom - layout.bodyTop,
      },
      x = panel.x + space.lg,
      w = panel.w - space.lg * 2,
      level = item.level ?? 0,
      maximum = item.maxLevel ?? 0,
      unlock = maximum === 1,
      maxed = level >= maximum,
      cost = item.costCoins ?? 0,
      canBuy = !maxed && item.enabled === true,
      buyY = layout.listBottom - space.lg - metric.btnH;
    drawRaised(canvas, panel, context.pixelScale, {
      radius: 16,
      fill: "rgba(255, 255, 255, 0.9)",
      shadow: SHADE,
      alpha: 0.12,
      blur: 22,
      offsetY: 6,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    canvas.globalAlpha *= enter;
    canvas.translate((1 - enter) * 22, 0);
    // The glyph again, large and faint across the panel's middle, drifting slowly.
    canvas.save();
    roundRect(canvas, panel.x, panel.y, panel.w, panel.h, 16);
    canvas.clip();
    canvas.globalAlpha *= 0.07;
    const drift = context.reducedMotion ? 0 : Math.sin(context.time * 0.5) * 6;
    say(context, item.glyph ?? "◆", panel.x + panel.w - 92, panel.y + panel.h * 0.56 + drift, {
      size: 170,
      color: accent,
      align: "center",
    });
    canvas.restore();
    // The emblem: the glyph on its colour, in a glow that breathes.
    const ex = x + 34,
      ey = panel.y + 58,
      breath = context.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(context.time * 1.6);
    halo(canvas, ex, ey, 62, channels(colour, "50, 142, 145"), 0.18 + 0.12 * breath + (item.flash ?? 0) * 0.4);
    canvas.save();
    canvas.beginPath();
    canvas.arc(ex, ey, 30, 0, Math.PI * 2);
    canvas.fillStyle = accent;
    canvas.fill();
    canvas.restore();
    say(context, item.glyph ?? "◆", ex, ey + 9, { size: 26, color: "#ffffff", align: "center" });
    if (!context.reducedMotion) glint(canvas, ex + 20, ey - 22, 4.5, "#ffffff", breath);
    const textX = ex + 48,
      category = SHOP_CATEGORIES.find(([id]) => id === item.category)?.[1] ?? "UPGRADE";
    say(context, category, textX, panel.y + 46, { size: 12, weight: 700, color: accent, track: 2 });
    sayLines(context, item.label.toUpperCase(), textX, panel.y + 74, x + w - textX, {
      size: 22,
      weight: 700,
      color: tone.ink,
      lineHeight: 24,
      maxLines: 2,
    });
    sayLines(context, item.effectDescription ?? item.description ?? "", x, panel.y + 138, w, {
      size: 13,
      color: tone.muted,
      lineHeight: 18,
      maxLines: 3,
      body: true,
    });
    // From the purchase up: the after-purchase line, now against next, the rank.
    const compareH = 76,
      compareY = buyY - 40 - compareH,
      rankY = compareY - 46;
    say(context, unlock ? (maxed ? "OWNED" : "NOT OWNED") : `RANK ${String(level)} / ${String(maximum)}`, x, rankY, {
      size: 12,
      weight: 700,
      color: accent,
      track: 1.5,
    });
    if (!unlock)
      rankBar(
        context,
        { x, y: rankY + 10, w, h: 9 },
        maximum,
        motion.toward(context, `shop:inspect:${item.id}`, level),
        accent,
        { track: tone.line, next: canBuy },
      );
    const half = (w - 28) / 2,
      single = unlock || maxed;
    const effect = (bx: number, bw: number, label: string, text: string, ink: string, tint: string) => {
      canvas.save();
      roundRect(canvas, bx, compareY, bw, compareH, 12);
      canvas.fillStyle = tint;
      canvas.fill();
      canvas.restore();
      say(context, label, bx + 14, compareY + 24, { size: 11, weight: 700, color: tone.muted, track: 1.5 });
      sayLines(context, text, bx + 14, compareY + 50, bw - 28, {
        size: 18,
        weight: 700,
        color: ink,
        lineHeight: 20,
        maxLines: 2,
      });
    };
    const wash = `rgba(${channels(colour, "50, 142, 145")}, 0.1)`;
    if (single)
      effect(
        x,
        w,
        unlock ? (maxed ? "EFFECT" : "ON UNLOCK") : "MAXIMUM",
        (unlock && !maxed ? item.nextEffect : item.currentEffect) ?? "—",
        tone.ink,
        wash,
      );
    else {
      effect(x, half, "CURRENT", item.currentEffect ?? "—", tone.ink, wash);
      say(context, "→", x + half + 14, compareY + compareH / 2 + 6, {
        size: 18,
        weight: 700,
        color: gold,
        align: "center",
      });
      effect(
        x + half + 28,
        half,
        "NEXT RANK",
        item.nextEffect ?? "—",
        gold,
        `rgba(${channels(COIN_GOLD, "224, 163, 38")}, 0.14)`,
      );
    }
    if (!maxed) {
      const affordable = balance >= cost;
      say(context, affordable ? "AFTER PURCHASE" : "NEED", x, buyY - 14, {
        size: 12,
        weight: 700,
        color: tone.muted,
        track: 1,
      });
      say(context, affordable ? `◆ ${coins(balance - cost)}` : `◆ ${coins(cost - balance)} MORE`, x + w, buyY - 14, {
        size: 13,
        weight: 700,
        color: affordable ? tone.ink : tone.muted,
        align: "right",
      });
    }
    canvas.restore();
    buyButton(
      { x, y: buyY, w, h: metric.btnH },
      maxed ? (unlock ? "UNLOCKED" : "MAX RANK") : `${unlock ? "UNLOCK" : "UPGRADE"}  ·  ◆ ${coins(cost)}`,
      canBuy,
      maxed,
      { type: "shop.buy", id: item.id },
      tone,
    );
  }

  /**
   * The page's one action: its colour with a passing sheen while it can be taken; quiet once done or
   * out of reach. Gold for a purchase with coins.
   */
  function buyButton(
    box: Box,
    label: string,
    enabled: boolean,
    done: boolean,
    action: ScreenAction,
    tone: Tone,
    fill = COIN_GOLD,
    ink = "#2b1d05",
  ) {
    const { canvas } = context,
      lift = motion.lift(context, "shop:buy", enabled && hovered(context, box.x, box.y, box.w, box.h)),
      radius = box.h / 2;
    canvas.save();
    roundRect(canvas, box.x, box.y - lift * 2, box.w, box.h, radius);
    if (enabled) {
      canvas.fillStyle = fill;
      canvas.shadowColor = `rgba(${channels(fill, "224, 163, 38")}, ${String(0.35 + lift * 0.25)})`;
      canvas.shadowBlur = 14 + lift * 10;
      canvas.fill();
      canvas.shadowColor = "transparent";
      canvas.clip();
      if (!context.reducedMotion) {
        const cycle = (context.time * 0.35) % 1,
          sweep = box.x - box.w * 0.3 + cycle * box.w * 1.9,
          sheen = canvas.createLinearGradient(sweep, 0, sweep + box.w * 0.25, 0);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
        sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.45)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        canvas.fillStyle = sheen;
        canvas.fillRect(box.x, box.y - lift * 2, box.w, box.h);
      }
    } else {
      canvas.fillStyle = done ? `rgba(${channels(fill, "224, 163, 38")}, 0.16)` : tone.wash;
      canvas.fill();
    }
    canvas.restore();
    say(context, label, box.x + box.w / 2, box.y - lift * 2 + box.h / 2 + 6, {
      size: 17,
      weight: 700,
      color: enabled ? ink : done ? inkOn(fill, tone.palette.bottom, tone.ink) : tone.muted,
      align: "center",
      track: 1,
    });
    context.enqueue({ ...box, label, hiddenBox: true, enabled, selected: done, action });
  }

  return { grid, inspector, buyButton };
}

/** The inspector's entrance for a newly chosen entry: 0 when it changes, easing to 1. */
export function inspectorEntrance(context: ScreenRenderContext, age: number): number {
  return context.reducedMotion ? 1 : 1 - (1 - clamp01(age / 0.32)) ** 3;
}
