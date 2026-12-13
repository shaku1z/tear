import { SHOP_BROWSER, SHOP_CATEGORY_COLORS, type shopBrowserLayout } from "../shop-layout";
import { SHOP_CATEGORIES } from "../shop-snapshot";
import type { ScreenAction, ScreenRenderContext, ShopUpgradeView } from "./contracts";
import type { SheetMotion } from "./sheet/motion";
import { COIN_GOLD, inkOn } from "./sheet/palette";
import { hovered, roundRect, say, sayLines, type Tone } from "./sheet/style";
import { channels, clamp01, glint, type Deal } from "./sheet/juice";
import { burstRing, gems, popText, rays, type Moments } from "./shop-sheet-fx";

export type ShopLayout = ReturnType<typeof shopBrowserLayout>;
export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

export const coins = (value: number): string => value.toLocaleString("en-US");
/** Gold that reads as light on the Shop's dark page. */
export const BRIGHT_GOLD = "#f6c453";

/** An upgrade's colour: its category's, or the coin gold. */
export const upgradeColour = (item: ShopUpgradeView): string =>
  SHOP_CATEGORY_COLORS.get(item.category ?? "") ?? COIN_GOLD;

/**
 * A card of dark glass that lifts under the pointer: a glow of its colour along the top, and when
 * chosen a ring and an outer glow in that colour. Returns the card's top after its lift and landing.
 */
export function glassCard(
  context: ScreenRenderContext,
  motion: SheetMotion,
  key: string,
  box: Box,
  o: Readonly<{ hue: string; selected: boolean; landed: number; radius?: number; glow?: number }>,
): number {
  const { canvas } = context,
    radius = o.radius ?? 12,
    rgb = channels(o.hue, "224, 163, 38"),
    lift = motion.lift(context, key, hovered(context, box.x, box.y, box.w, box.h)),
    top = box.y - lift * 4 + (1 - o.landed) * 16,
    glow = Math.max(o.selected ? 1 : 0, lift, o.glow ?? 0);
  canvas.save();
  roundRect(canvas, box.x, top, box.w, box.h, radius);
  if (glow > 0.02) {
    canvas.shadowColor = `rgba(${rgb}, ${String(0.55 * glow)})`;
    canvas.shadowBlur = 22 * glow;
  }
  canvas.fillStyle = `rgba(255, 255, 255, ${String(0.07 + lift * 0.05 + (o.selected ? 0.05 : 0))})`;
  canvas.fill();
  canvas.shadowBlur = 0;
  canvas.clip();
  const shine = canvas.createLinearGradient(0, top, 0, top + box.h);
  shine.addColorStop(0, `rgba(${rgb}, ${String(0.3 + 0.2 * glow)})`);
  shine.addColorStop(0.55, `rgba(${rgb}, 0.04)`);
  shine.addColorStop(1, `rgba(${rgb}, 0)`);
  canvas.fillStyle = shine;
  canvas.fillRect(box.x, top, box.w, box.h);
  canvas.restore();
  canvas.save();
  roundRect(canvas, box.x + 0.5, top + 0.5, box.w - 1, box.h - 1, radius);
  canvas.strokeStyle = o.selected ? `rgba(${rgb}, 1)` : `rgba(255, 255, 255, ${String(0.12 + lift * 0.18)})`;
  canvas.lineWidth = o.selected ? 2 : 1;
  canvas.stroke();
  canvas.restore();
  return top;
}

/** A gem: the glyph on a lit disc of its colour, glowing. */
export function gemBadge(
  context: ScreenRenderContext,
  x: number,
  y: number,
  r: number,
  hue: string,
  glyph: string,
  glow: number,
) {
  const { canvas } = context,
    face = canvas.createRadialGradient(x - r * 0.4, y - r * 0.5, 1, x, y, r);
  face.addColorStop(0, "rgba(255, 255, 255, 0.9)");
  face.addColorStop(0.35, hue);
  face.addColorStop(1, `rgba(${channels(hue, "224, 163, 38")}, 0.75)`);
  canvas.save();
  canvas.shadowColor = hue;
  canvas.shadowBlur = 8 + glow * 18;
  canvas.fillStyle = face;
  canvas.beginPath();
  canvas.arc(x, y, r, 0, Math.PI * 2);
  canvas.fill();
  canvas.restore();
  say(context, glyph, x, y + r * 0.38, { size: r * 1.05, weight: 700, color: "#ffffff", align: "center" });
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
      h = slotPitch - slotGap,
      paper = tone.palette.bottom;
    items.forEach((item, index) => {
      const row = Math.floor(index / layout.columns),
        x = layout.left + (index % layout.columns) * (w + slotGap),
        y = layout.listTop + row * slotPitch - context.scroll,
        level = item.level ?? 0;
      moments.note(context, `rank:${item.id}`, level);
      if (y + h <= layout.listTop || y >= layout.listBottom) return;
      const landed = deal(0.06 + Math.min(8, row) * 0.05 + (index % layout.columns) * 0.02),
        hue = upgradeColour(item),
        accent = inkOn(hue, paper, tone.accent),
        maximum = item.maxLevel ?? 0,
        maxed = level >= maximum,
        chosen = item.id === selected,
        canBuy = !maxed && item.enabled === true,
        age = moments.age(context, `rank:${item.id}`),
        { canvas } = context;
      canvas.save();
      canvas.globalAlpha *= landed;
      const top = glassCard(
        context,
        motion,
        `shop:${item.id}`,
        { x, y, w, h },
        { hue: maxed ? COIN_GOLD : hue, selected: chosen, landed, glow: Math.max(0, 1 - age / 0.8) },
      );
      gemBadge(context, x + 22, top + 23, 12, hue, item.glyph ?? "◆", chosen ? 1 : 0);
      say(context, item.label, x + 42, top + 27, { size: 14, weight: 700, color: tone.ink, max: w - 50 });
      say(context, item.summary ?? "", x + 12, top + 48, { size: 11, color: tone.muted, max: w - 22 });
      const price = maxed ? (maximum === 1 ? "OWNED" : "MAX") : `◆ ${coins(item.costCoins ?? 0)}`,
        priceW = say(context, price, x + w - 12, top + 64, {
          size: 12,
          weight: 700,
          color: maxed || canBuy ? BRIGHT_GOLD : tone.muted,
          align: "right",
        });
      if (maximum > 1)
        gems(
          context,
          { x: x + 8, y: top + 54, w: Math.min(maximum * 13, w - 30 - priceW), h: 12 },
          maximum,
          motion.toward(context, `shop:rank:${item.id}`, level),
          accent,
          { next: canBuy, gold: BRIGHT_GOLD },
        );
      else
        say(context, maxed ? "UNLOCKED" : "UNLOCK", x + 12, top + 64, {
          size: 10,
          weight: 700,
          color: tone.muted,
          track: 1,
        });
      if (maxed && !context.reducedMotion)
        glint(canvas, x + w - 14, top + 10, 4, BRIGHT_GOLD, Math.max(0, Math.sin(context.time * 1.4 + index)));
      burstRing(context, { x, y: top, w, h }, age, BRIGHT_GOLD);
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

  /** The chosen upgrade on a lit stage: its emblem floating in turning rays, what it does, its rank and the purchase. */
  function inspector(layout: ShopLayout, item: ShopUpgradeView, balance: number, tone: Tone, enter: number) {
    const { canvas, ui } = context,
      { space, metric } = ui.t,
      paper = tone.palette.bottom,
      hue = upgradeColour(item),
      accent = inkOn(hue, paper, tone.accent),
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
    glassCard(context, motion, "shop:inspector", panel, { hue, selected: false, landed: 1, radius: 18 });
    canvas.save();
    roundRect(canvas, panel.x, panel.y, panel.w, panel.h, 18);
    canvas.clip();
    canvas.globalAlpha *= enter;
    canvas.translate((1 - enter) * 24, 0);
    // The stage: rays turning behind the emblem, which floats and swells on a purchase.
    const stage = { x: panel.x + panel.w / 2, y: panel.y + 96 },
      bob = context.reducedMotion ? 0 : Math.sin(context.time * 1.6) * 5;
    rays(context, stage, 170, hue, 0.9 + punch);
    gemBadge(context, stage.x, stage.y + bob, 40 * (1 + 0.22 * punch), hue, item.glyph ?? "◆", 1 + punch);
    if (!context.reducedMotion)
      for (let orbit = 0; orbit < 3; orbit += 1) {
        const a = context.time * (0.9 + orbit * 0.3) + (orbit * Math.PI * 2) / 3;
        glint(
          canvas,
          stage.x + Math.cos(a) * 62,
          stage.y + bob + Math.sin(a) * 22,
          3.5,
          "#ffffff",
          0.5 + 0.5 * Math.sin(a * 2),
        );
      }
    popText(context, unlock ? "UNLOCKED" : `RANK ${String(level)}!`, { x: stage.x, y: stage.y - 52 }, age, BRIGHT_GOLD);
    const category = SHOP_CATEGORIES.find(([id]) => id === item.category)?.[1] ?? "UPGRADE";
    say(context, category, stage.x, panel.y + 194, { size: 12, weight: 700, color: accent, track: 3, align: "center" });
    say(context, item.label.toUpperCase(), stage.x, panel.y + 224, {
      size: 24,
      weight: 700,
      color: tone.ink,
      align: "center",
      max: w,
    });
    sayLines(context, item.effectDescription ?? item.description ?? "", x, panel.y + 252, w, {
      size: 13,
      color: tone.muted,
      lineHeight: 18,
      maxLines: 2,
      body: true,
    });
    const compareH = 70,
      compareY = buyY - 38 - compareH,
      rankY = compareY - 36;
    if (unlock)
      say(context, maxed ? "OWNED" : "NOT OWNED", x, rankY + 10, { size: 12, weight: 700, color: accent, track: 2 });
    else {
      const gemsW = Math.min(w * 0.6, maximum * 22);
      say(context, `RANK ${String(level)} / ${String(maximum)}`, x, rankY + 10, {
        size: 12,
        weight: 700,
        color: accent,
        track: 2,
      });
      gems(
        context,
        { x: x + w - gemsW, y: rankY - 2, w: gemsW, h: 18 },
        maximum,
        motion.toward(context, `shop:inspect:${item.id}`, level),
        accent,
        { next: canBuy, gold: BRIGHT_GOLD },
      );
    }
    const box = (bx: number, bw: number, label: string, text: string, ink: string, rgb: string) => {
      canvas.save();
      roundRect(canvas, bx, compareY, bw, compareH, 12);
      canvas.fillStyle = `rgba(${rgb}, 0.14)`;
      canvas.fill();
      canvas.strokeStyle = `rgba(${rgb}, 0.35)`;
      canvas.lineWidth = 1;
      canvas.stroke();
      canvas.restore();
      say(context, label, bx + 14, compareY + 22, { size: 10, weight: 700, color: tone.muted, track: 2 });
      sayLines(context, text, bx + 14, compareY + 48, bw - 28, {
        size: 18,
        weight: 700,
        color: ink,
        lineHeight: 20,
        maxLines: 2,
      });
    };
    const own = channels(hue, "224, 163, 38"),
      gold = channels(COIN_GOLD, "224, 163, 38");
    if (unlock || maxed)
      box(
        x,
        w,
        unlock ? (maxed ? "EFFECT" : "ON UNLOCK") : "MAXIMUM",
        (unlock && !maxed ? item.nextEffect : item.currentEffect) ?? "—",
        tone.ink,
        own,
      );
    else {
      const half = (w - 30) / 2,
        nudge = context.reducedMotion ? 0 : (Math.sin(context.time * 3) + 1) * 2;
      box(x, half, "NOW", item.currentEffect ?? "—", tone.ink, own);
      say(context, "➜", x + half + 15 + nudge, compareY + compareH / 2 + 6, {
        size: 16,
        weight: 700,
        color: BRIGHT_GOLD,
        align: "center",
      });
      box(x + half + 30, half, "NEXT RANK", item.nextEffect ?? "—", BRIGHT_GOLD, gold);
    }
    if (!maxed) {
      const affordable = balance >= cost;
      say(context, affordable ? "AFTER PURCHASE" : "NEED", x, buyY - 14, {
        size: 11,
        weight: 700,
        color: tone.muted,
        track: 1.5,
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
   * The page's one action, glowing in its colour with a passing sheen and a pulse while it can be
   * taken; quiet once done or out of reach. Gold for coins.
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
      pulse = context.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(context.time * 2.6),
      rgb = channels(fill, "224, 163, 38"),
      top = box.y - lift * 2,
      radius = box.h / 2;
    canvas.save();
    roundRect(canvas, box.x, top, box.w, box.h, radius);
    if (enabled) {
      const face = canvas.createLinearGradient(0, top, 0, top + box.h);
      face.addColorStop(0, "rgba(255, 255, 255, 0.85)");
      face.addColorStop(0.2, fill);
      face.addColorStop(1, fill);
      canvas.fillStyle = face;
      canvas.shadowColor = `rgba(${rgb}, ${String(0.45 + 0.3 * pulse + lift * 0.2)})`;
      canvas.shadowBlur = 16 + 14 * pulse + lift * 12;
      canvas.fill();
      canvas.shadowBlur = 0;
      canvas.clip();
      if (!context.reducedMotion) {
        const cycle = (context.time * 0.4) % 1,
          sweep = box.x - box.w * 0.3 + cycle * box.w * 1.9,
          sheen = canvas.createLinearGradient(sweep, 0, sweep + box.w * 0.22, 0);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
        sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.6)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        canvas.fillStyle = sheen;
        canvas.fillRect(box.x, top, box.w, box.h);
      }
    } else {
      canvas.fillStyle = done ? `rgba(${rgb}, 0.18)` : "rgba(255, 255, 255, 0.07)";
      canvas.fill();
      canvas.strokeStyle = done ? `rgba(${rgb}, 0.6)` : "rgba(255, 255, 255, 0.14)";
      canvas.lineWidth = 1.5;
      canvas.stroke();
    }
    canvas.restore();
    say(context, label, box.x + box.w / 2, top + box.h / 2 + 6, {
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
