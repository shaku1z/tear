import type { ScreenRenderContext } from "../contracts";
import type { ScrollBlock } from "../compact-page";
import { hexRgb } from "./palette";
import { easeOut, roundRect, say, type Tone } from "./style";

/**
 * The sheet's juice, shared by every screen on it: pages that deal in, bars that fill with a bright
 * bead, glints and glows on what is prized, and section headings with an accent tick. Every motion
 * runs from the page's own age, so it plays at any frame rate and rests at once under reduced motion.
 */

/** A section heading's height. */
export const SHEET_HEADING_H = 40;

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** A colour as "r, g, b" for rgba(): the rarity and category colours arrive as hex. */
export function channels(hex: string | undefined, fallback: string): string {
  const rgb = hex === undefined ? null : hexRgb(hex);
  return rgb ? rgb.map((value) => String(Math.round(value))).join(", ") : fallback;
}

/** The page accent as "r, g, b". */
export const accentChannels = (tone: Tone): string =>
  tone.palette.accent.map((value) => String(Math.round(value))).join(", ");

/** A stable 0..1 phase for an id, so neighbouring seals do not pulse in step. */
export function phaseOf(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) % 997;
  return hash / 997;
}

/** Where the page is in its deal-in: `delay` seconds after the page arrived, eased over `span`. */
export type Deal = (delay: number, span?: number) => number;

/**
 * The deal-in clock for a page: `delay` seconds after the page arrived, eased over `span`. A page's
 * age is the shorter of its own (a new tab or category) and the screen's (coming back to it).
 */
export function dealer(context: ScreenRenderContext, age: number): Deal {
  return (delay, span = 0.42) => (context.reducedMotion ? 1 : easeOut(clamp01((age - delay) / span)));
}

/** A page's age, restarting whenever its key changes. */
export function createPageClock() {
  let key: string | null = null,
    age = 0;
  return (context: ScreenRenderContext, next: string): number => {
    if (next !== key) {
      key = next;
      age = 0;
    } else age += Math.min(0.1, Math.max(0, context.deltaSeconds));
    return Math.min(age, context.enterSeconds);
  };
}

export function bar(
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
export function glint(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
) {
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
export function halo(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  strength: number,
) {
  const light = canvas.createRadialGradient(x, y, radius * 0.2, x, y, radius);
  light.addColorStop(0, `rgba(${rgb}, ${String(strength)})`);
  light.addColorStop(1, `rgba(${rgb}, 0)`);
  canvas.fillStyle = light;
  canvas.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** A heading over a part of the page, with an optional note at its right. */
export function heading(
  context: ScreenRenderContext,
  tone: Tone,
  label: string,
  x: number,
  right: number,
  note?: string,
) {
  return {
    height: SHEET_HEADING_H,
    draw: (y: number) => {
      const { canvas } = context;
      canvas.save();
      canvas.fillStyle = tone.accent;
      canvas.fillRect(x, y + SHEET_HEADING_H - 22, 3, 12);
      canvas.restore();
      say(context, label, x + 12, y + SHEET_HEADING_H - 12, { size: 13, weight: 700, color: tone.muted, track: 2 });
      if (note) say(context, note, right, y + SHEET_HEADING_H - 12, { size: 13, color: tone.muted, align: "right" });
    },
  } satisfies ScrollBlock;
}
