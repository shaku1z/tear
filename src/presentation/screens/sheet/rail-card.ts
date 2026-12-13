import type { ScreenRenderContext } from "../contracts";
import type { Box } from "./frame";
import { drawRaised, say, SHADE, type Tone } from "./style";
import { channels, clamp01, glint, halo } from "./juice";

/** What a screen shows at the foot of its rail: a figure of its own, so a short rail is not a blank column. */
export interface RailCard {
  readonly kicker: string;
  readonly glyph: string;
  /** The figure: a whole number counts up from zero as the page arrives; text is shown as it is. */
  readonly value: number | string;
  readonly label: string;
  /** Up to three short lines under the figure. */
  readonly lines?: readonly string[];
  /** 0..1: a ring round the emblem fills to it. */
  readonly progress?: number;
  readonly accent: string;
}

const MIN_H = 200,
  MAX_H = 300;

/**
 * Draws a rail card into the free space under the rail's entries, resting on the rail's foot: an emblem in a
 * breathing halo with a slow glint (and a ring that fills, when the card has progress), the figure counting up,
 * its label and lines. Under reduced motion it rests at once. Skipped when the space is too short.
 */
export function drawRailCard(context: ScreenRenderContext, free: Box, tone: Tone, card: RailCard, age: number): void {
  if (free.h < MIN_H) return;
  const { canvas } = context,
    h = Math.min(MAX_H, free.h),
    x = free.x,
    w = free.w,
    landed = context.reducedMotion ? 1 : clamp01((age - 0.25) / 0.5),
    y = free.y + free.h - h + (1 - landed) * 16,
    rgb = channels(card.accent, "50, 142, 145"),
    t = context.reducedMotion ? 0 : context.time,
    grow = context.reducedMotion ? 1 : 1 - Math.pow(1 - clamp01((age - 0.35) / 0.9), 3);
  canvas.save();
  canvas.globalAlpha *= landed;
  drawRaised(canvas, { x, y, w, h }, context.pixelScale, {
    radius: 12,
    fill: tone.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.9)",
    shadow: SHADE,
    alpha: 0.08,
    blur: 12,
    offsetY: 3,
  });
  canvas.fillStyle = card.accent;
  canvas.fillRect(x, y, w, 4);
  const cx = x + w / 2;
  say(context, card.kicker, cx, y + 30, {
    size: 11,
    weight: 700,
    color: tone.muted,
    align: "center",
    track: 2,
    max: w - 24,
  });
  // The emblem.
  const ey = y + 84,
    r = 30;
  halo(canvas, cx, ey, r * 2.4, rgb, 0.22 + Math.sin(t * 1.4) * 0.06);
  canvas.beginPath();
  canvas.arc(cx, ey, r, 0, Math.PI * 2);
  canvas.fillStyle = `rgba(${rgb}, 0.14)`;
  canvas.fill();
  if (card.progress !== undefined) {
    canvas.lineWidth = 5;
    canvas.strokeStyle = `rgba(${rgb}, 0.18)`;
    canvas.beginPath();
    canvas.arc(cx, ey, r + 7, 0, Math.PI * 2);
    canvas.stroke();
    canvas.strokeStyle = card.accent;
    canvas.lineCap = "round";
    canvas.beginPath();
    canvas.arc(cx, ey, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(card.progress) * grow);
    canvas.stroke();
  }
  say(context, card.glyph, cx, ey + 10, { size: 28, color: card.accent, align: "center" });
  if (t > 0) glint(canvas, cx + r * 0.7, ey - r * 0.7, 5, "#ffffff", Math.max(0, Math.sin(t * 1.2)));
  const figure = typeof card.value === "number" ? Math.round(card.value * grow).toLocaleString("en-US") : card.value;
  say(context, figure, cx, ey + r + 52, { size: 30, weight: 700, color: tone.ink, align: "center", max: w - 24 });
  say(context, card.label, cx, ey + r + 74, {
    size: 11,
    weight: 700,
    color: card.accent,
    align: "center",
    track: 1.5,
    max: w - 24,
  });
  (card.lines ?? []).slice(0, 3).forEach((line, index) => {
    const ly = ey + r + 100 + index * 20;
    if (ly < y + h - 10) say(context, line, cx, ly, { size: 12, color: tone.muted, align: "center", max: w - 24 });
  });
  canvas.restore();
}
