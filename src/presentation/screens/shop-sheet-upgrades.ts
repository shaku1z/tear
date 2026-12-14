import { SHOP_BROWSER, SHOP_CATEGORY_COLORS, type shopBrowserLayout } from "../shop-layout";
import { SHOP_CATEGORIES } from "../shop-snapshot";
import type { ScreenAction, ScreenRenderContext, ShopUpgradeView } from "./contracts";
import type { SheetMotion } from "./sheet/motion";
import { COIN_GOLD, COIN_INK, inkOn } from "./sheet/palette";
import { hovered, roundRect, say, sayLines, type Tone } from "./sheet/style";
import { channels, clamp01, type Deal } from "./sheet/juice";
import { burstRing, popText, segments, type Moments } from "./shop-sheet-fx";

export type ShopLayout = ReturnType<typeof shopBrowserLayout>;
export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

export const coins = (value: number): string => value.toLocaleString("en-US");

/** An upgrade's colour: its category's, or the coin gold. */
export const upgradeColour = (item: ShopUpgradeView): string =>
  SHOP_CATEGORY_COLORS.get(item.category ?? "") ?? COIN_GOLD;

/**
 * A flat card of the sheet: a light tint of its colour, a coloured left edge and a thin border that
 * darkens under the pointer; a chosen card has a full border in its colour. `glow` (0..1) washes it
 * gold for a purchase. Returns the card's top after its lift and landing.
 */
export function shopCard(
  context: ScreenRenderContext,
  motion: SheetMotion,
  key: string,
  box: Box,
  o: Readonly<{ hue: string; selected: boolean; landed: number; radius?: number; glow?: number }>,
): number {
  const { canvas } = context,
    radius = o.radius ?? 8,
    rgb = channels(o.hue, "224, 163, 38"),
    lift = motion.lift(context, key, hovered(context, box.x, box.y, box.w, box.h)),
    top = box.y - lift * 2 + (1 - o.landed) * 12,
    glow = o.glow ?? 0;
  canvas.save();
  roundRect(canvas, box.x, top, box.w, box.h, radius);
  canvas.fillStyle = "rgba(255, 255, 255, 0.92)";
  canvas.fill();
  canvas.fillStyle = `rgba(${rgb}, ${String(0.07 + lift * 0.04 + (o.selected ? 0.04 : 0))})`;
  canvas.fill();
  if (glow > 0.01) {
    canvas.fillStyle = `rgba(${channels(COIN_GOLD, "224, 163, 38")}, ${String(0.28 * glow)})`;
    canvas.fill();
  }
  canvas.clip();
  canvas.fillStyle = o.hue;
  canvas.fillRect(box.x, top, 3, box.h);
  canvas.restore();
  canvas.save();
  roundRect(canvas, box.x + 0.5, top + 0.5, box.w - 1, box.h - 1, radius);
  canvas.strokeStyle = o.selected ? o.hue : `rgba(${rgb}, ${String(0.28 + lift * 0.35)})`;
  canvas.lineWidth = o.selected ? 2 : 1;
  canvas.stroke();
  canvas.restore();
  return top;
}

/** The Upgrades page: the grid of upgrade cards and the chosen one's stage. */
export function createUpgradePanels(context: ScreenRenderContext, motion: SheetMotion, moments: Moments) {
  function grid(
    layout: ShopLayout,
    items: readonly ShopUpgradeView[],
    selected: string | null,
    tone: Tone,
    deal: Deal,
  ) {
    const { slotPitch, slotGap } = SHOP_BROWSER,
      w = (layout.browseWidth - slotGap * (layout.columns - 1)) / layout.columns,
      h = slotPitch - slotGap;
    items.forEach((item, index) => {
      const row = Math.floor(index / layout.columns),
        x = layout.left + (index % layout.columns) * (w + slotGap),
        y = layout.listTop + row * slotPitch - context.scroll,
        level = item.level ?? 0;
      moments.note(context, `rank:${item.id}`, level);
      if (y + h <= layout.listTop || y >= layout.listBottom) return;
      const landed = deal(0.06 + Math.min(8, row) * 0.05 + (index % layout.columns) * 0.02),
        hue = upgradeColour(item),
        accent = inkOn(hue, tone.palette.bottom, tone.accent),
        maximum = item.maxLevel ?? 0,
        maxed = level >= maximum,
        chosen = item.id === selected,
        canBuy = !maxed && item.enabled === true,
        age = moments.age(context, `rank:${item.id}`),
        { canvas } = context;
      canvas.save();
      canvas.globalAlpha *= landed;
      const top = shopCard(
        context,
        motion,
        `shop:${item.id}`,
        { x, y, w, h },
        { hue, selected: chosen, landed, glow: Math.max(0, 1 - age / 0.8) },
      );
      say(context, item.glyph ?? "◆", x + 22, top + 30, { size: 16, weight: 700, color: accent, align: "center" });
      say(context, item.label, x + 38, top + 30, { size: 16, weight: 700, color: tone.ink, max: w - 52 });
      say(context, item.summary ?? "", x + 16, top + 54, { size: 12, color: tone.muted, max: w - 30 });
      const baseline = top + h - 16,
        price = maxed ? (maximum === 1 ? "OWNED" : "MAX") : `◆ ${coins(item.costCoins ?? 0)}`,
        priceW = say(context, price, x + w - 14, baseline, {
          size: 14,
          weight: 700,
          color: maxed || canBuy ? COIN_INK : tone.muted,
          align: "right",
        });
      if (maximum > 1) {
        const barW = Math.min(maximum * 14, w - 90 - priceW);
        segments(
          context,
          { x: x + 16, y: baseline - 9, w: barW, h: 7 },
          maximum,
          motion.toward(context, `shop:rank:${item.id}`, level),
          accent,
          { next: canBuy, gold: COIN_INK },
        );
        say(context, `${String(level)}/${String(maximum)}`, x + 24 + barW, baseline, { size: 12, color: tone.muted });
      } else
        say(context, maxed ? "OWNED" : "UNOWNED", x + 16, baseline, {
          size: 11,
          weight: 700,
          color: maxed ? accent : tone.muted,
          track: 1,
        });
      burstRing(context, { x, y: top, w, h }, age, COIN_INK);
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

  /** The chosen upgrade: its icon and name, what it does, its rank, this rank against the next, and the purchase. */
  function inspector(layout: ShopLayout, item: ShopUpgradeView, balance: number, tone: Tone, enter: number) {
    const { canvas, ui } = context,
      { space, metric } = ui.t,
      hue = upgradeColour(item),
      accent = inkOn(hue, tone.palette.bottom, tone.accent),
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
      buyY = layout.listBottom - space.lg - metric.btnH,
      age = moments.age(context, `rank:${item.id}`),
      punch = context.reducedMotion ? 0 : Math.max(0, 1 - age / 0.35);
    shopCard(context, motion, "shop:inspector", panel, { hue, selected: false, landed: 1, radius: 10 });
    canvas.save();
    canvas.globalAlpha *= enter;
    canvas.translate((1 - enter) * 20, 0);
    // The icon, which swells as a purchase lands, beside the category and the name.
    const icon = 56,
      iconTop = panel.y + space.lg,
      grow = icon * (1 + 0.18 * punch),
      centre = { x: x + icon / 2, y: iconTop + icon / 2 };
    canvas.save();
    roundRect(canvas, centre.x - grow / 2, centre.y - grow / 2, grow, grow, 8);
    canvas.fillStyle = `rgba(${channels(hue, "224, 163, 38")}, 0.12)`;
    canvas.fill();
    canvas.strokeStyle = `rgba(${channels(hue, "224, 163, 38")}, 0.45)`;
    canvas.lineWidth = 1;
    canvas.stroke();
    canvas.restore();
    say(context, item.glyph ?? "◆", centre.x, centre.y + 10, {
      size: Math.round(28 * (1 + 0.18 * punch)),
      weight: 700,
      color: accent,
      align: "center",
    });
    popText(context, unlock ? "UNLOCKED" : `RANK ${String(level)}!`, { x: x + w / 2, y: iconTop + 40 }, age, COIN_INK);
    const titleX = x + icon + space.md,
      category = SHOP_CATEGORIES.find(([id]) => id === item.category)?.[1] ?? "UPGRADE";
    say(context, category, titleX, iconTop + 18, { size: 12, weight: 700, color: accent, track: 2 });
    say(context, item.label.toUpperCase(), titleX, iconTop + 48, {
      size: 24,
      weight: 700,
      color: tone.ink,
      max: w - icon - space.md,
    });
    const rule = (y: number) => {
      canvas.save();
      canvas.fillStyle = tone.line;
      canvas.fillRect(x, y, w, 1);
      canvas.restore();
    };
    rule(iconTop + icon + space.md);
    sayLines(context, item.effectDescription ?? item.description ?? "", x, iconTop + icon + space.md + 30, w, {
      size: 13,
      color: tone.muted,
      lineHeight: 18,
      maxLines: 3,
      body: true,
    });
    const rankY = buyY - 186;
    say(context, unlock ? (maxed ? "OWNED" : "NOT OWNED") : `RANK ${String(level)} / ${String(maximum)}`, x, rankY, {
      size: 12,
      weight: 700,
      color: accent,
      track: 2,
    });
    if (!unlock)
      segments(
        context,
        { x, y: rankY + 12, w, h: 8 },
        maximum,
        motion.toward(context, `shop:inspect:${item.id}`, level),
        accent,
        { next: canBuy, gold: COIN_INK },
      );
    const compareY = rankY + 62,
      half = (w - space.md) / 2,
      effect = (label: string, text: string, at: number, width: number, colour: string) => {
        say(context, label, at, compareY, {
          size: 10,
          weight: 700,
          color: colour === tone.ink ? tone.muted : colour,
          track: 2,
        });
        sayLines(context, text, at, compareY + 28, width, {
          size: 20,
          weight: 700,
          color: colour,
          lineHeight: 22,
          maxLines: 2,
        });
      };
    if (unlock)
      effect(maxed ? "EFFECT" : "ON UNLOCK", (maxed ? item.currentEffect : item.nextEffect) ?? "—", x, w, tone.ink);
    else if (maxed) effect("MAXIMUM", item.currentEffect ?? "—", x, w, tone.ink);
    else {
      effect("CURRENT", item.currentEffect ?? "—", x, half, tone.ink);
      effect("NEXT RANK", item.nextEffect ?? "—", x + half + space.md, half, COIN_INK);
    }
    rule(buyY - 48);
    if (!maxed) {
      const affordable = balance >= cost;
      say(context, affordable ? "AFTER PURCHASE" : "NEED", x, buyY - 16, {
        size: 11,
        weight: 700,
        color: tone.muted,
        track: 1.5,
      });
      say(context, affordable ? `◆ ${coins(balance - cost)}` : `◆ ${coins(cost - balance)} MORE`, x + w, buyY - 16, {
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
   * The page's one action: flat in its colour with a light sheen passing while it can be taken;
   * quiet once done or out of reach. Gold for coins.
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
      rgb = channels(fill, "224, 163, 38"),
      top = box.y - lift * 2,
      radius = 8;
    canvas.save();
    roundRect(canvas, box.x, top, box.w, box.h, radius);
    if (enabled) {
      canvas.fillStyle = fill;
      canvas.fill();
      canvas.clip();
      if (!context.reducedMotion) {
        const cycle = (context.time * 0.4) % 1,
          sweep = box.x - box.w * 0.3 + cycle * box.w * 1.9,
          sheen = canvas.createLinearGradient(sweep, 0, sweep + box.w * 0.22, 0);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
        sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.35)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        canvas.fillStyle = sheen;
        canvas.fillRect(box.x, top, box.w, box.h);
      }
    } else {
      canvas.fillStyle = done ? `rgba(${rgb}, 0.18)` : "rgba(255, 255, 255, 0.6)";
      canvas.fill();
      canvas.strokeStyle = done ? `rgba(${rgb}, 0.6)` : tone.line;
      canvas.lineWidth = 1.5;
      canvas.stroke();
    }
    canvas.restore();
    say(context, label, box.x + box.w / 2, top + box.h / 2 + 6, {
      size: 17,
      weight: 700,
      color: enabled ? ink : done ? inkOn(fill, tone.palette.bottom, tone.accent) : tone.muted,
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
