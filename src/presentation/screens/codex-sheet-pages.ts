import type { CodexScreenView, ScreenRenderContext } from "./contracts";
import type { ScrollBlock } from "./compact-page";
import { STORY_ENTRY_PITCH } from "../codex-snapshots";
import type { SheetMotion } from "./sheet/motion";
import { inkOn } from "./sheet/palette";
import { drawRaised, hovered, roundRect, say, sayLines, SHADE, type Tone } from "./sheet/style";
import { bar, channels, glint, halo, type Deal } from "./sheet/juice";
import type { Box } from "./codex-inspectors";

type Story = NonNullable<CodexScreenView["story"]>;
type Guide = NonNullable<CodexScreenView["guide"]>;

/** Gold for the trick meter's big numbers and the ladder's top rungs. */
const GOLD = "#e0a326";
const STORY_GAP = 10;

/**
 * The Codex's reading pages on the sheet. STORY: each page of the Adventure a raised card in its
 * chapter's colour, dealt in one after another. GUIDE: two panels, the controls as key caps beside
 * the controller line, then the trick meter and the ladder, whose bars fill rung by rung.
 */
export function createCodexPages(context: ScreenRenderContext, motion: SheetMotion) {
  const storyHeight = STORY_ENTRY_PITCH - STORY_GAP;

  function story(entries: Story, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    return entries.map((entry, index) => ({
      height: storyHeight,
      draw: (y: number) => {
        const { canvas } = context,
          landed = deal(0.06 + Math.min(7, index) * 0.05),
          lift = motion.lift(context, `story:${String(index)}`, hovered(context, x, y, w, storyHeight)),
          top = y - lift * 2 + (1 - landed) * 14,
          ink = inkOn(entry.color, tone.palette.bottom, tone.accent);
        canvas.save();
        canvas.globalAlpha *= landed;
        drawRaised(canvas, { x, y: top, w, h: storyHeight }, context.pixelScale, {
          radius: 14,
          fill: "rgba(255, 255, 255, 0.9)",
          shadow: SHADE,
          alpha: 0.08 + lift * 0.08,
          blur: 12 + lift * 10,
          offsetY: 3 + lift * 4,
          stroke: "rgba(255, 255, 255, 1)",
        });
        canvas.save();
        roundRect(canvas, x, top, w, storyHeight, 14);
        canvas.clip();
        // The chapter's colour washing in from the left edge.
        const wash = canvas.createLinearGradient(x, 0, x + w * 0.45, 0),
          rgb = channels(entry.color, "50, 142, 145");
        wash.addColorStop(0, `rgba(${rgb}, 0.1)`);
        wash.addColorStop(1, `rgba(${rgb}, 0)`);
        canvas.fillStyle = wash;
        canvas.fillRect(x, top, w * 0.45, storyHeight);
        canvas.fillStyle = ink;
        canvas.fillRect(x, top, 5, storyHeight);
        canvas.restore();
        const chapterW = say(context, entry.chapter, x + 24, top + 28, { size: 12, weight: 700, color: ink, track: 1 });
        say(context, `·  ${entry.label}`, x + 36 + chapterW, top + 28, {
          size: 12,
          weight: 700,
          color: tone.muted,
          track: 1,
        });
        sayLines(context, entry.text, x + 24, top + 54, w - 48, {
          size: 14,
          color: tone.ink,
          lineHeight: 19,
          maxLines: 2,
        });
        canvas.restore();
      },
    }));
  }

  function panel(box: Box, deal: Deal, delay: number): number {
    const landed = deal(delay);
    drawRaised(context.canvas, { ...box, y: box.y + (1 - landed) * 16 }, context.pixelScale, {
      radius: 18,
      fill: "rgba(255, 255, 255, 0.92)",
      shadow: SHADE,
      alpha: 0.12,
      blur: 22,
      offsetY: 6,
      stroke: "rgba(255, 255, 255, 1)",
    });
    return landed;
  }

  function title(text: string, x: number, y: number, tone: Tone): void {
    context.canvas.fillStyle = tone.accent;
    context.canvas.fillRect(x, y - 11, 3, 12);
    say(context, text, x + 12, y, { size: 13, weight: 700, color: tone.muted, track: 2 });
  }

  /** A key cap: the binding in a rounded, outlined box; returns its width. */
  function keycap(text: string, x: number, y: number, tone: Tone): number {
    const { canvas } = context;
    canvas.save();
    canvas.font = `700 12px ${context.ui.t.font.brand}`;
    const w = canvas.measureText(text).width + 18;
    roundRect(canvas, x, y - 17, w, 24, 6);
    canvas.fillStyle = tone.wash;
    canvas.fill();
    canvas.strokeStyle = tone.accent;
    canvas.globalAlpha *= 0.6;
    canvas.lineWidth = 1;
    canvas.stroke();
    canvas.restore();
    say(context, text, x + w / 2, y, { size: 12, weight: 700, color: tone.accent, align: "center" });
    return w;
  }

  function controls(view: Guide, box: Box, tone: Tone): void {
    const left = box.x + 28,
      width = box.w - 56,
      keysW = Math.round(width * 0.38);
    title("CONTROLS", left, box.y + 40, tone);
    let y = box.y + 82;
    for (const row of view.controls) {
      keycap(row.keys.join(" + "), left, y, tone);
      sayLines(context, row.description, left + keysW, y, width - keysW, {
        size: 13,
        color: tone.ink,
        lineHeight: 17,
        maxLines: 2,
      });
      y += 40;
    }
    context.canvas.fillStyle = tone.line;
    context.canvas.fillRect(left, y - 12, width, 1);
    title("CONTROLLER", left, y + 18, tone);
    let line = y + 44;
    for (const text of view.controller)
      line += sayLines(context, text, left, line, width, { size: 12, color: tone.muted, lineHeight: 17, maxLines: 2 });
  }

  function tricks(view: Guide, box: Box, tone: Tone, deal: Deal): void {
    const { canvas } = context,
      left = box.x + 28,
      width = box.w - 56,
      gold = inkOn(GOLD, tone.palette.bottom, tone.accent);
    title("THE TRICK METER", left, box.y + 40, tone);
    let y = box.y + 76;
    view.tricks.forEach((trick) => {
      say(context, trick.glyph, left + 8, y, { size: 15, color: tone.accent, align: "center" });
      say(context, trick.name, left + 28, y, { size: 13, weight: 700, color: tone.ink });
      say(context, trick.description, left + 160, y, { size: 12, color: tone.muted, max: width - 220 });
      say(context, `+${String(trick.points)}`, left + width, y, {
        size: 14,
        weight: 700,
        color: trick.points >= 10 ? gold : tone.accent,
        align: "right",
      });
      y += 29;
    });
    title("THE LADDER", left, y + 16, tone);
    y += 50;
    const barW = Math.round(width * 0.42);
    view.ladder.forEach((tier, index) => {
      const top = tier.multiplier >= 4,
        fill = deal(0.25 + index * 0.08, 0.6);
      bar(context, left, y - 9, barW, tier.fraction * fill, top ? gold : tone.accent, tone, 8);
      say(context, tier.name, left + barW + 16, y, { size: 13, weight: 700, color: tone.ink });
      say(context, `×${String(tier.multiplier)}`, left + width, y, {
        size: 14,
        weight: 700,
        color: top ? gold : tone.muted,
        align: "right",
      });
      if (index === view.ladder.length - 1 && !context.reducedMotion) {
        halo(canvas, left + barW, y - 5, 18, channels(GOLD, "224, 163, 38"), 0.35 * fill);
        glint(canvas, left + barW - 4, y - 12, 5, "#ffffff", Math.max(0, Math.sin(context.time * 2.1)) * fill);
      }
      y += 27;
    });
    sayLines(context, view.variety, left, y + 14, width, { size: 12, color: tone.muted, lineHeight: 17, maxLines: 2 });
  }

  /** The guide's two panels, side by side under the header. */
  function guide(view: Guide, box: Box, tone: Tone, deal: Deal): void {
    const { canvas } = context,
      leftW = Math.round((box.w - 24) * 0.46),
      leftBox = { x: box.x, y: box.y + 4, w: leftW, h: box.h - 8 },
      rightBox = { x: box.x + leftW + 24, y: box.y + 4, w: box.w - leftW - 24, h: box.h - 8 };
    const parts: readonly (readonly [Box, number, () => void])[] = [
      [
        leftBox,
        0.05,
        () => {
          controls(view, leftBox, tone);
        },
      ],
      [
        rightBox,
        0.12,
        () => {
          tricks(view, rightBox, tone, deal);
        },
      ],
    ];
    for (const [part, delay, draw] of parts) {
      const landed = panel(part, deal, delay);
      canvas.save();
      canvas.globalAlpha *= landed;
      canvas.translate(0, (1 - landed) * 16);
      draw();
      canvas.restore();
    }
  }

  return { story, guide, storyHeight };
}
