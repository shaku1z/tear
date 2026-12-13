import type { AchievementsScreenView, CardView, DailyChallengeView, ScreenRenderContext } from "./contracts";
import type { ScrollBlock, ScrollView } from "./compact-page";
import { createCompactPage } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { createSheetFrame, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion, type SheetMotion } from "./sheet/motion";
import { NEUTRAL_PALETTE } from "./sheet/palette";
import { drawRaised, hovered, roundRect, say, SHADE, toneOf, type Tone } from "./sheet/style";

/** The Shards colour, as on the main menu and in the Shop. */
const SHARD = "#0f9fb0";
/** Coins, as on the main menu. */
const COIN = "#b9821a";
const DONE = "#2f9e6b";

const CARD_H = 118,
  CARD_GAP = 18,
  DAILY_H = 96,
  HEADING_H = 40;

/** "COMBAT  3/12" as a page title: "Combat". */
const titled = (label: string): string => {
  const name = label.replace(/\s+\d+\/\d+$/u, "").trim();
  return name.charAt(0) + name.slice(1).toLowerCase();
};

function bar(context: ScreenRenderContext, x: number, y: number, w: number, amount: number, color: string, tone: Tone) {
  const { canvas } = context;
  canvas.save();
  roundRect(canvas, x, y, w, 6, 3);
  canvas.fillStyle = tone.line;
  canvas.fill();
  const fill = Math.max(0, Math.min(1, amount)) * w;
  if (fill > 0) {
    roundRect(canvas, x, y, Math.max(6, fill), 6, 3);
    canvas.fillStyle = color;
    canvas.fill();
  }
  canvas.restore();
}

/** A heading over a part of the page, with an optional note at its right. */
function heading(context: ScreenRenderContext, tone: Tone, label: string, x: number, right: number, note?: string) {
  return {
    height: HEADING_H,
    draw: (y: number) => {
      say(context, label, x, y + HEADING_H - 12, { size: 13, weight: 700, color: tone.muted, track: 2 });
      if (note) say(context, note, right, y + HEADING_H - 12, { size: 13, color: tone.muted, align: "right" });
    },
  } satisfies ScrollBlock;
}

function createDailies(context: ScreenRenderContext, motion: SheetMotion) {
  function daily(item: DailyChallengeView, x: number, y: number, w: number, tone: Tone): void {
    const done = item.done === true,
      hue = done ? DONE : tone.accent,
      lift = motion.lift(context, `daily:${item.label}`, hovered(context, x, y, w, DAILY_H)),
      top = y - lift * 3;
    drawRaised(context.canvas, { x, y: top, w, h: DAILY_H }, context.pixelScale, {
      radius: 14,
      fill: "rgba(255, 255, 255, 0.92)",
      shadow: SHADE,
      alpha: 0.1 + lift * 0.1,
      blur: 14 + lift * 10,
      offsetY: 4 + lift * 4,
      stroke: "rgba(255, 255, 255, 1)",
    });
    const reward = done ? "✓ DONE" : item.reward,
      rewardW = say(context, reward, x + w - 18, top + 32, {
        size: 14,
        weight: 700,
        color: done ? DONE : SHARD,
        align: "right",
      });
    say(context, item.label, x + 18, top + 32, { size: 15, weight: 700, color: tone.ink, max: w - 54 - rewardW });
    bar(context, x + 18, top + 50, w - 36, item.goal > 0 ? item.current / item.goal : 0, hue, tone);
    say(context, `${item.current.toLocaleString("en-US")} / ${item.goal.toLocaleString("en-US")}`, x + 18, top + 80, {
      size: 13,
      color: tone.muted,
    });
  }

  return function dailies(items: readonly DailyChallengeView[], x: number, w: number, tone: Tone): ScrollBlock {
    const shown = items.slice(0, 3),
      cardW = (w - 2 * CARD_GAP) / 3;
    return {
      height: DAILY_H + 8,
      draw: (y: number) => {
        shown.forEach((item, index) => {
          daily(item, x + index * (cardW + CARD_GAP), y + 4, cardW, tone);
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

  function seal(card: CardView, cx: number, cy: number, unlocked: boolean, tone: Tone): void {
    const { canvas } = context,
      hue = card.accent ?? tone.muted;
    canvas.save();
    canvas.beginPath();
    canvas.arc(cx, cy, 26, 0, Math.PI * 2);
    if (unlocked) {
      canvas.fillStyle = hue;
      canvas.fill();
    } else {
      canvas.setLineDash([4, 4]);
      canvas.strokeStyle = tone.muted;
      canvas.lineWidth = 1.5;
      canvas.stroke();
    }
    canvas.restore();
    say(context, card.glyph ?? "★", cx, cy + 8, {
      size: 22,
      weight: 700,
      color: unlocked ? "#ffffff" : tone.muted,
      align: "center",
    });
  }

  function card(item: CardView, x: number, y: number, w: number, tone: Tone, view: ScrollView): void {
    const unlocked = item.locked !== true,
      hue = item.accent ?? tone.muted,
      lift = motion.lift(context, `achievement:${item.id}`, hovered(context, x, y, w, CARD_H)),
      top = y - lift * 4;
    drawRaised(context.canvas, { x, y: top, w, h: CARD_H }, context.pixelScale, {
      radius: 16,
      fill: unlocked ? "rgba(255, 255, 255, 0.95)" : "rgba(255, 255, 255, 0.5)",
      shadow: SHADE,
      alpha: (unlocked ? 0.12 : 0.05) + lift * 0.12,
      blur: 14 + lift * 14,
      offsetY: 4 + lift * 6,
      stroke: "rgba(255, 255, 255, 1)",
    });
    if (unlocked && item.shimmer !== undefined && !context.reducedMotion) shimmer(x, top, w, item.shimmer);
    seal(item, x + 48, top + 50, unlocked, tone);
    const textX = x + 92,
      rewardsW = 140,
      textW = w - (textX - x) - rewardsW - 16,
      alpha = unlocked ? 1 : 0.72;
    say(context, item.label, textX, top + 34, { size: 18, weight: 700, color: tone.ink, max: textW, alpha });
    if (item.badge)
      say(context, item.badge, textX, top + 54, {
        size: 12,
        weight: 700,
        color: unlocked ? hue : tone.muted,
        track: 1.5,
      });
    if (item.description)
      say(context, item.description, textX, top + 74, {
        size: 13,
        color: tone.muted,
        max: w - (textX - x) - 18,
        alpha,
      });
    bar(context, textX, top + 86, w - (textX - x) - 120, item.progress ?? 0, unlocked ? hue : tone.accent, tone);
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
    if (item.footer) say(context, item.footer, right, top + 108, { size: 12, weight: 700, color: hue, align: "right" });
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

  /** The achievements two to a row. */
  return function rows(cards: readonly CardView[], x: number, w: number, tone: Tone): ScrollBlock[] {
    const cardW = (w - CARD_GAP) / 2,
      out: ScrollBlock[] = [];
    for (let index = 0; index < cards.length; index += 2) {
      const pair = cards.slice(index, index + 2);
      out.push({
        height: CARD_H + CARD_GAP,
        draw: (y: number, view: ScrollView) => {
          pair.forEach((item, column) => {
            card(item, x + column * (cardW + CARD_GAP), y + 4, cardW, tone, view);
          });
        },
      });
    }
    return out;
  };
}

/**
 * ACHIEVEMENTS on the floating sheet (the menu screens redesign, step 3): the categories are the
 * rail, the page names its category with the Shards balance and how many are unlocked beside it,
 * then the day's three challenges and the achievements two to a row. The page owns its scroll
 * extent. Touch layouts keep the compact page (`compact-profile.ts`).
 */
export function createAchievementsSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, railBox: sheetRailBox, footerBack } = createSheetFrame(context, motion),
    dailies = createDailies(context, motion),
    rows = createCards(context, motion);

  function header(view: AchievementsScreenView, x: number, right: number, top: number, tone: Tone): void {
    const selected = view.categories.find((category) => category.selected === true);
    say(context, "ACHIEVEMENTS", x, top + 46, { size: 13, weight: 700, color: tone.muted, track: 2 });
    say(context, titled(selected?.label ?? "All"), x, top + 96, { size: 40, weight: 700, color: tone.ink });
    say(context, `◆ ${(view.shards ?? 0).toLocaleString("en-US")} SHARDS`, right, top + 62, {
      size: 20,
      weight: 700,
      color: SHARD,
      align: "right",
    });
    const barW = 180;
    bar(context, right - barW, top + 80, barW, view.total > 0 ? view.unlocked / view.total : 0, tone.accent, tone);
    say(context, `${String(view.unlocked)} / ${String(view.total)} UNLOCKED`, right, top + 106, {
      size: 13,
      color: tone.muted,
      align: "right",
      track: 1,
    });
  }

  function body(view: AchievementsScreenView, x: number, right: number, tone: Tone): ScrollBlock[] {
    const w = right - x,
      blocks: ScrollBlock[] = [];
    if (view.dailies && view.dailies.length > 0) {
      blocks.push(
        heading(context, tone, "DAILY CHALLENGES", x, right, view.resetsIn ? `Resets in ${view.resetsIn}` : undefined),
      );
      blocks.push(dailies(view.dailies, x, w, tone));
    }
    if (view.nextUp)
      blocks.push({
        height: 34,
        draw: (y) => {
          say(context, `NEXT UP ▸  ${view.nextUp ?? ""}`, x, y + 24, {
            size: 13,
            weight: 700,
            color: tone.accent,
            max: w,
          });
        },
      });
    blocks.push(heading(context, tone, "ACHIEVEMENTS", x, right));
    return [...blocks, ...rows(view.cards, x, w, tone)];
  }

  return function achievements(view: AchievementsScreenView): void {
    const facts = screenFloatingSheet("achievements") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      { settle, palette } = motion.frame(context, `achievements:${view.category}`, NEUTRAL_PALETTE),
      tone = toneOf(palette);
    surface(sheet, palette, undefined);
    const railBox = sheetRailBox(sheet);
    const entries: SheetRailEntry[] = view.categories.map((category) => ({
      id: category.id,
      label: category.label,
      group: "achievements",
      selected: category.selected === true,
      glyph: category.glyph ?? "★",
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
    header(view, x, right, sheet.y, tone);
    kit.scroll(
      { left: x, width: right - x, top: sheet.y + 128, bottom: transportY - 12 },
      body(view, x, right, tone),
      0,
    );
    canvas.restore();
  };
}
