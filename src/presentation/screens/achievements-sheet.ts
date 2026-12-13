import type { AchievementsScreenView, CardView, DailyChallengeView, ScreenRenderContext } from "./contracts";
import type { ScrollBlock, ScrollView } from "./compact-page";
import { createCompactPage } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { createSheetFrame, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion, type SheetMotion } from "./sheet/motion";
import { css, hexRgb, NEUTRAL_PALETTE, readableOn, tintedPaper, type SheetPalette } from "./sheet/palette";
import { drawRaised, easeOut, hovered, roundRect, say, SHADE, toneOf, type Tone } from "./sheet/style";

/** The Shards colour, as on the main menu and in the Shop. */
const SHARD = "#0f9fb0";
/** Coins, as on the main menu. */
const COIN = "#b9821a";
const DONE = "#2f9e6b";

const CARD_H = 118,
  CARD_GAP = 18,
  DAILY_H = 96,
  HEADING_H = 40;

/** How the page deals in: each row of cards rises a beat after the one above, and the bars fill after it lands. */
const DEAL = { first: 0.1, step: 0.055, rise: 0.42, fill: 0.7 } as const;

/** "COMBAT  3/12" as a page title: "Combat". */
const titled = (label: string): string => {
  const name = label.replace(/\s+\d+\/\d+$/u, "").trim();
  return name.charAt(0) + name.slice(1).toLowerCase();
};

/** "COMBAT  3/12" as its counts: [3, 12]. */
const counted = (label: string): readonly [number, number] => {
  const match = /(\d+)\/(\d+)$/u.exec(label);
  return match ? [Number(match[1]), Number(match[2])] : [0, 0];
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** A colour as "r, g, b" for rgba(): the rarity and category colours arrive as hex. */
function channels(hex: string | undefined, fallback: string): string {
  const rgb = hex === undefined ? null : hexRgb(hex);
  return rgb ? rgb.map((value) => String(Math.round(value))).join(", ") : fallback;
}

/** The page accent as "r, g, b". */
const accentChannels = (tone: Tone): string => tone.palette.accent.map((value) => String(Math.round(value))).join(", ");

/** A stable 0..1 phase for an id, so neighbouring seals do not pulse in step. */
function phaseOf(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) % 997;
  return hash / 997;
}

/** Where the page is in its deal-in: `delay` seconds after the page arrived, eased over `span`. */
type Deal = (delay: number, span?: number) => number;

function bar(
  context: ScreenRenderContext,
  x: number,
  y: number,
  w: number,
  amount: number,
  color: string,
  tone: Tone,
  height = 6,
) {
  const { canvas } = context;
  canvas.save();
  roundRect(canvas, x, y, w, height, height / 2);
  canvas.fillStyle = tone.line;
  canvas.fill();
  const fill = clamp01(amount) * w;
  if (fill > 0.5) {
    roundRect(canvas, x, y, Math.max(height, fill), height, height / 2);
    canvas.fillStyle = color;
    canvas.fill();
    // A bright bead at the leading edge.
    canvas.globalAlpha = 0.7;
    canvas.fillStyle = "#ffffff";
    canvas.beginPath();
    canvas.arc(x + Math.max(height, fill) - height / 2, y + height / 2, height / 4, 0, Math.PI * 2);
    canvas.fill();
  }
  canvas.restore();
}

/** A four-pointed glint at (x, y). */
function glint(canvas: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number) {
  if (alpha <= 0.01) return;
  canvas.save();
  canvas.globalAlpha *= alpha;
  canvas.fillStyle = color;
  canvas.beginPath();
  canvas.moveTo(x, y - size);
  canvas.quadraticCurveTo(x, y, x + size, y);
  canvas.quadraticCurveTo(x, y, x, y + size);
  canvas.quadraticCurveTo(x, y, x - size, y);
  canvas.quadraticCurveTo(x, y, x, y - size);
  canvas.fill();
  canvas.restore();
}

/** A soft round glow of `rgb` (as "r, g, b"), strongest at its centre. */
function halo(canvas: CanvasRenderingContext2D, x: number, y: number, radius: number, rgb: string, strength: number) {
  const light = canvas.createRadialGradient(x, y, radius * 0.2, x, y, radius);
  light.addColorStop(0, `rgba(${rgb}, ${String(strength)})`);
  light.addColorStop(1, `rgba(${rgb}, 0)`);
  canvas.fillStyle = light;
  canvas.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** A heading over a part of the page, with an optional note at its right. */
function heading(context: ScreenRenderContext, tone: Tone, label: string, x: number, right: number, note?: string) {
  return {
    height: HEADING_H,
    draw: (y: number) => {
      const { canvas } = context;
      canvas.save();
      canvas.fillStyle = tone.accent;
      canvas.fillRect(x, y + HEADING_H - 22, 3, 12);
      canvas.restore();
      say(context, label, x + 12, y + HEADING_H - 12, { size: 13, weight: 700, color: tone.muted, track: 2 });
      if (note) say(context, note, right, y + HEADING_H - 12, { size: 13, color: tone.muted, align: "right" });
    },
  } satisfies ScrollBlock;
}

function createDailies(context: ScreenRenderContext, motion: SheetMotion) {
  function daily(item: DailyChallengeView, x: number, y: number, w: number, tone: Tone, deal: Deal, index: number) {
    const { canvas } = context,
      done = item.done === true,
      hue = done ? DONE : tone.accent,
      lift = motion.lift(context, `daily:${item.label}`, hovered(context, x, y, w, DAILY_H)),
      landed = deal(DEAL.first + index * DEAL.step),
      top = y - lift * 3 + (1 - landed) * 16;
    canvas.save();
    canvas.globalAlpha *= landed;
    drawRaised(canvas, { x, y: top, w, h: DAILY_H }, context.pixelScale, {
      radius: 14,
      fill: "rgba(255, 255, 255, 0.94)",
      shadow: SHADE,
      alpha: 0.1 + lift * 0.1,
      blur: 14 + lift * 10,
      offsetY: 4 + lift * 4,
      stroke: "rgba(255, 255, 255, 1)",
    });
    // The challenge's colour along its top edge.
    canvas.save();
    roundRect(canvas, x, top, w, DAILY_H, 14);
    canvas.clip();
    canvas.fillStyle = hue;
    canvas.fillRect(x, top, w, 4);
    if (done)
      say(context, "✓", x + w - 30, top + DAILY_H - 8, {
        size: 64,
        weight: 700,
        color: DONE,
        alpha: 0.1,
        align: "center",
      });
    canvas.restore();
    const reward = done ? "✓ DONE" : item.reward,
      rewardW = say(context, reward, x + w - 18, top + 32, {
        size: 14,
        weight: 700,
        color: done ? DONE : SHARD,
        align: "right",
      });
    say(context, item.label, x + 18, top + 32, { size: 15, weight: 700, color: tone.ink, max: w - 54 - rewardW });
    const amount = item.goal > 0 ? item.current / item.goal : 0;
    bar(context, x + 18, top + 50, w - 36, amount * deal(DEAL.first + index * DEAL.step + 0.15, DEAL.fill), hue, tone);
    say(context, `${item.current.toLocaleString("en-US")} / ${item.goal.toLocaleString("en-US")}`, x + 18, top + 80, {
      size: 13,
      color: tone.muted,
    });
    canvas.restore();
  }

  return function dailies(
    items: readonly DailyChallengeView[],
    x: number,
    w: number,
    tone: Tone,
    deal: Deal,
  ): ScrollBlock {
    const shown = items.slice(0, 3),
      cardW = (w - 2 * CARD_GAP) / 3;
    return {
      height: DAILY_H + 8,
      draw: (y: number) => {
        shown.forEach((item, index) => {
          daily(item, x + index * (cardW + CARD_GAP), y + 4, cardW, tone, deal, index);
        });
      },
    };
  };
}

function createCards(context: ScreenRenderContext, motion: SheetMotion) {
  /** A legendary card's slow light sweeping across it. */
  function shimmer(x: number, y: number, w: number, phase: number): void {
    const { canvas } = context,
      at = x - w * 0.3 + phase * w * 1.6,
      light = canvas.createLinearGradient(at - 80, 0, at + 80, 0);
    light.addColorStop(0, "rgba(255, 255, 255, 0)");
    light.addColorStop(0.5, "rgba(255, 255, 255, 0.45)");
    light.addColorStop(1, "rgba(255, 255, 255, 0)");
    canvas.save();
    roundRect(canvas, x, y, w, CARD_H, 16);
    canvas.clip();
    canvas.fillStyle = light;
    canvas.fillRect(x, y, w, CARD_H);
    canvas.restore();
  }

  /**
   * The card's seal in its rarity's colour. Earned: filled, breathing a soft glow, with glints
   * circling an epic or legendary one. Still to earn: a dashed ring with the progress drawn round it.
   */
  function seal(card: CardView, cx: number, cy: number, progress: number, lift: number, tone: Tone): void {
    const { canvas } = context,
      unlocked = card.locked !== true,
      hue = card.rarityColor ?? card.accent ?? tone.muted,
      rgb = channels(card.rarityColor, "88, 104, 98"),
      still = context.reducedMotion,
      breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(context.time * 2.2 + phaseOf(card.id) * Math.PI * 2),
      radius = 26 * (1 + lift * 0.08);
    canvas.save();
    if (unlocked) {
      halo(canvas, cx, cy, radius + 16 + breath * 6, rgb, 0.28 + breath * 0.12);
      canvas.beginPath();
      canvas.arc(cx, cy, radius, 0, Math.PI * 2);
      const fill = canvas.createLinearGradient(cx, cy - radius, cx, cy + radius);
      fill.addColorStop(0, `rgba(${rgb}, 0.82)`);
      fill.addColorStop(1, hue);
      canvas.fillStyle = fill;
      canvas.fill();
      canvas.lineWidth = 2;
      canvas.strokeStyle = "rgba(255, 255, 255, 0.85)";
      canvas.stroke();
      if (card.rarity === "epic" || card.rarity === "legendary") {
        const count = card.rarity === "legendary" ? 3 : 2;
        for (let index = 0; index < count; index += 1) {
          const angle = (still ? 0 : context.time * 0.7) + (index * Math.PI * 2) / count + phaseOf(card.id) * 6,
            twinkle = still ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(context.time * 1.8 + index * 1.7));
          glint(canvas, cx + Math.cos(angle) * (radius + 9), cy + Math.sin(angle) * (radius + 9), 4.5, hue, twinkle);
        }
      }
    } else {
      canvas.beginPath();
      canvas.arc(cx, cy, radius, 0, Math.PI * 2);
      canvas.fillStyle = `rgba(${rgb}, 0.07)`;
      canvas.fill();
      canvas.setLineDash([3, 5]);
      canvas.strokeStyle = `rgba(${rgb}, 0.55)`;
      canvas.lineWidth = 1.5;
      canvas.stroke();
      if (progress > 0.002) {
        canvas.setLineDash([]);
        canvas.beginPath();
        canvas.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
        canvas.lineWidth = 3;
        canvas.lineCap = "round";
        canvas.strokeStyle = hue;
        canvas.stroke();
      }
    }
    canvas.restore();
    say(context, card.glyph ?? "★", cx, cy + 8, {
      size: 22 * (1 + lift * 0.08),
      weight: 700,
      color: unlocked ? "#ffffff" : hue,
      alpha: unlocked ? 1 : 0.7,
      align: "center",
    });
  }

  function card(
    item: CardView,
    x: number,
    y: number,
    w: number,
    tone: Tone,
    view: ScrollView,
    landed: number,
    filled: number,
  ) {
    const { canvas } = context,
      unlocked = item.locked !== true,
      hue = item.rarityColor ?? item.accent ?? tone.muted,
      lift = motion.lift(context, `achievement:${item.id}`, hovered(context, x, y, w, CARD_H)),
      top = y - lift * 4 + (1 - landed) * 18;
    canvas.save();
    canvas.globalAlpha *= landed;
    drawRaised(canvas, { x, y: top, w, h: CARD_H }, context.pixelScale, {
      radius: 16,
      fill: unlocked ? "rgba(255, 255, 255, 0.96)" : "rgba(255, 255, 255, 0.62)",
      shadow: SHADE,
      alpha: (unlocked ? 0.13 : 0.06) + lift * 0.12,
      blur: 14 + lift * 14,
      offsetY: 4 + lift * 6,
      stroke: "rgba(255, 255, 255, 1)",
    });
    // The rarity's colour down the card's left edge, widening under the pointer.
    canvas.save();
    roundRect(canvas, x, top, w, CARD_H, 16);
    canvas.clip();
    canvas.globalAlpha *= unlocked ? 1 : 0.5;
    canvas.fillStyle = hue;
    canvas.fillRect(x, top, 5 + lift * 3, CARD_H);
    canvas.restore();
    if (unlocked && item.shimmer !== undefined && !context.reducedMotion) shimmer(x, top, w, item.shimmer);
    const progress = (item.progress ?? 0) * filled;
    seal(item, x + 50, top + 50, progress, lift, tone);
    const textX = x + 96,
      rewardsW = 140,
      textW = w - (textX - x) - rewardsW - 16,
      alpha = unlocked ? 1 : 0.78;
    say(context, item.label, textX, top + 34, { size: 18, weight: 700, color: tone.ink, max: textW, alpha });
    if (item.badge)
      say(context, item.badge, textX, top + 54, {
        size: 12,
        weight: 700,
        color: hue,
        alpha: unlocked ? 1 : 0.8,
        track: 1.5,
      });
    if (item.description)
      say(context, item.description, textX, top + 74, {
        size: 13,
        color: tone.muted,
        max: w - (textX - x) - 18,
        alpha,
      });
    bar(context, textX, top + 86, w - (textX - x) - 120, progress, hue, tone);
    if (item.progressLabel)
      say(context, item.progressLabel, textX, top + 108, { size: 12, weight: 700, color: unlocked ? hue : tone.muted });
    const right = x + w - 18;
    if (item.rewardPrimary)
      say(context, item.rewardPrimary, right, top + 34, {
        size: 13,
        weight: 700,
        color: unlocked ? SHARD : tone.muted,
        align: "right",
      });
    if (item.rewardSecondary)
      say(context, item.rewardSecondary, right, top + 54, {
        size: 13,
        weight: 700,
        color: unlocked ? COIN : tone.muted,
        align: "right",
      });
    if (item.footer)
      say(context, `✓ ${item.footer}`, right, top + 108, { size: 12, weight: 700, color: hue, align: "right" });
    canvas.restore();
    view.enqueue({
      x,
      y,
      w,
      h: CARD_H,
      label: "",
      hiddenBox: true,
      action: { type: "achievements.inspect", id: item.id },
    });
  }

  /** The achievements two to a row, each row landing a beat after the one above. */
  return function rows(
    cards: readonly CardView[],
    x: number,
    w: number,
    tone: Tone,
    deal: Deal,
    after: number,
  ): ScrollBlock[] {
    const cardW = (w - CARD_GAP) / 2,
      out: ScrollBlock[] = [];
    for (let index = 0; index < cards.length; index += 2) {
      const pair = cards.slice(index, index + 2),
        delay = after + Math.min(8, index / 2) * DEAL.step;
      out.push({
        height: CARD_H + CARD_GAP,
        draw: (y: number, view: ScrollView) => {
          const landed = deal(delay),
            filled = deal(delay + 0.18, DEAL.fill);
          pair.forEach((item, column) => {
            card(item, x + column * (cardW + CARD_GAP), y + 4, cardW, tone, view, landed, filled);
          });
        },
      });
    }
    return out;
  };
}

/**
 * ACHIEVEMENTS on the floating sheet (the menu screens redesign, step 3): the categories are the
 * rail, each in its own colour, and the page takes on the chosen category's colour (ALL keeps the
 * page's old gold). The header names the category beside a ring of how much of it is earned, and
 * the Shards balance counts up as the page opens. Then the day's three challenges and the
 * achievements two to a row, each in its rarity's colour, dealt in row by row with their bars
 * filling as they land. The page owns its scroll extent. Touch layouts keep the compact page
 * (`compact-profile.ts`).
 */
export function createAchievementsSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, railBox: sheetRailBox, footerBack } = createSheetFrame(context, motion),
    dailies = createDailies(context, motion),
    rows = createCards(context, motion),
    papers = new Map<string, SheetPalette>();
  let shownCategory: string | null = null,
    pageAge = 0;

  function paperFor(accent: string | undefined): SheetPalette {
    if (accent === undefined) return NEUTRAL_PALETTE;
    let paper = papers.get(accent);
    if (!paper) {
      const rgb = hexRgb(accent);
      paper = rgb ? tintedPaper(rgb) : NEUTRAL_PALETTE;
      papers.set(accent, paper);
    }
    return paper;
  }

  /** The category's ring: how much of it is earned, sweeping round as the page opens. */
  function ring(cx: number, cy: number, earned: number, of: number, sweep: number, tone: Tone): void {
    const { canvas } = context,
      radius = 38,
      amount = of > 0 ? (earned / of) * sweep : 0,
      start = -Math.PI / 2,
      end = start + amount * Math.PI * 2;
    canvas.save();
    canvas.lineWidth = 7;
    canvas.lineCap = "round";
    canvas.beginPath();
    canvas.arc(cx, cy, radius, 0, Math.PI * 2);
    canvas.strokeStyle = tone.line;
    canvas.stroke();
    if (amount > 0.001) {
      halo(canvas, cx + Math.cos(end) * radius, cy + Math.sin(end) * radius, 9, accentChannels(tone), 0.35);
      canvas.beginPath();
      canvas.arc(cx, cy, radius, start, end);
      canvas.strokeStyle = tone.accent;
      canvas.stroke();
    }
    canvas.restore();
    const percent = of > 0 ? Math.round((earned / of) * 100 * sweep) : 0;
    say(context, `${String(percent)}%`, cx, cy + 5, { size: 20, weight: 700, color: tone.ink, align: "center" });
    say(context, `${String(Math.round(earned * sweep))}/${String(of)}`, cx, cy + 22, {
      size: 11,
      color: tone.muted,
      align: "center",
    });
  }

  function header(view: AchievementsScreenView, x: number, right: number, top: number, tone: Tone, deal: Deal): void {
    const selected = view.categories.find((category) => category.selected === true),
      [earned, of] = counted(selected?.label ?? ""),
      // The balance is the same in every category: it counts up once, as the screen opens.
      count = context.reducedMotion ? 1 : easeOut(clamp01((context.enterSeconds - 0.05) / 0.9));
    say(context, "ACHIEVEMENTS  ·  MASTER THE BLADE", x, top + 46, {
      size: 13,
      weight: 700,
      color: tone.muted,
      track: 2,
    });
    say(context, titled(selected?.label ?? "All"), x, top + 96, { size: 40, weight: 700, color: tone.ink });
    ring(right - 40, top + 74, earned, of, deal(0.1, 0.9), tone);
    const textRight = right - 104,
      shards = Math.round((view.shards ?? 0) * count),
      glimmer = context.reducedMotion ? 0 : Math.max(0, Math.sin(context.time * 1.3) - 0.92) / 0.08,
      shardW = say(context, shards.toLocaleString("en-US"), textRight, top + 70, {
        size: 30,
        weight: 700,
        color: SHARD,
        align: "right",
      });
    const diamondX = textRight - shardW - 18;
    say(context, "◆", diamondX, top + 68, { size: 22, color: SHARD, align: "center" });
    glint(context.canvas, diamondX + 6, top + 50, 5, "#ffffff", glimmer);
    say(context, "SHARDS", textRight, top + 92, { size: 12, weight: 700, color: tone.muted, align: "right", track: 2 });
    say(context, `${String(view.unlocked)} / ${String(view.total)} UNLOCKED`, textRight, top + 112, {
      size: 12,
      color: tone.muted,
      align: "right",
    });
  }

  function nextUp(view: AchievementsScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock {
    return {
      height: 46,
      draw: (y) => {
        const { canvas } = context,
          landed = deal(DEAL.first + 3 * DEAL.step);
        canvas.save();
        canvas.globalAlpha *= landed;
        roundRect(canvas, x, y + 8, w, 32, 8);
        canvas.fillStyle = tone.wash;
        canvas.fill();
        canvas.fillStyle = tone.accent;
        canvas.fillRect(x, y + 8, 3, 32);
        say(context, "NEXT UP ▸", x + 16, y + 29, { size: 13, weight: 700, color: tone.accent, track: 1 });
        say(context, view.nextUp ?? "", x + 120, y + 29, { size: 13, color: tone.ink, max: w - 136 });
        canvas.restore();
      },
    };
  }

  function body(view: AchievementsScreenView, x: number, right: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const w = right - x,
      blocks: ScrollBlock[] = [];
    let after = DEAL.first;
    if (view.dailies && view.dailies.length > 0) {
      blocks.push(
        heading(context, tone, "DAILY CHALLENGES", x, right, view.resetsIn ? `Resets in ${view.resetsIn}` : undefined),
      );
      blocks.push(dailies(view.dailies, x, w, tone, deal));
      after += 3 * DEAL.step;
    }
    if (view.nextUp) {
      blocks.push(nextUp(view, x, w, tone, deal));
      after += DEAL.step;
    }
    blocks.push(heading(context, tone, "ACHIEVEMENTS", x, right));
    return [...blocks, ...rows(view.cards, x, w, tone, deal, after)];
  }

  return function achievements(view: AchievementsScreenView): void {
    const facts = screenFloatingSheet("achievements") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      selected = view.categories.find((category) => category.selected === true),
      { settle, palette } = motion.frame(context, `achievements:${view.category}`, paperFor(selected?.accent)),
      tone = toneOf(palette);
    if (view.category !== shownCategory) {
      shownCategory = view.category;
      pageAge = 0;
    } else pageAge += Math.min(0.1, Math.max(0, context.deltaSeconds));
    // A new category, or coming back to the screen, deals the page in again.
    const age = Math.min(pageAge, context.enterSeconds),
      deal: Deal = (delay, span = DEAL.rise) => (context.reducedMotion ? 1 : easeOut(clamp01((age - delay) / span)));
    surface(sheet, palette, undefined);
    const railBox = sheetRailBox(sheet);
    const entries: SheetRailEntry[] = view.categories.map((category) => ({
      id: category.id,
      label: category.label,
      group: "achievements",
      selected: category.selected === true,
      glyph: category.glyph ?? "★",
      ...(category.accent === undefined
        ? {}
        : { accent: css(readableOn(hexRgb(category.accent) ?? palette.accent, palette.bottom)) }),
      action: { type: "achievements.selectCategory", id: category.id },
    }));
    rail(railBox, tone, entries, {});
    const x = railBox.x + railBox.w + 40,
      right = sheet.x + sheet.w - 48;
    const { transportY } = footerBack({ type: "navigate.back" }, sheet);
    const { canvas } = context;
    // The page eases in as MUSIC's pages do; its controls sit at their resting places from the first frame.
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    header(view, x, right, sheet.y, tone, deal);
    kit.scroll(
      { left: x, width: right - x, top: sheet.y + 128, bottom: transportY - 12 },
      body(view, x, right, tone, deal),
      0,
    );
    canvas.restore();
  };
}
