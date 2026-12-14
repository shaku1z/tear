import type { ScreenRenderContext } from "./contracts";
import { say } from "./sheet/style";
import { channels, clamp01 } from "./sheet/juice";

type Box = Readonly<{ x: number; y: number; w: number; h: number }>;
type Point = Readonly<{ x: number; y: number }>;

/** A repeatable 0..1 from an integer, so particles keep their places from frame to frame. */
const unit = (n: number): number => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43_758.5453;
  return v - Math.floor(v);
};

const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

/**
 * The Shop's own moments, kept by the sheet: when an entry's level or state moves up, its moment
 * starts, and `age` says how long ago (Infinity when there is none running).
 */
export function createMoments() {
  const seen = new Map<string, number>(),
    started = new Map<string, number>();
  return {
    /** Notes `value` for `key`; a rise starts a moment. The first sighting never does. */
    note(context: ScreenRenderContext, key: string, value: number): void {
      const before = seen.get(key);
      if (before !== undefined && value > before) started.set(key, context.time);
      seen.set(key, value);
    },
    age(context: ScreenRenderContext, key: string): number {
      const at = started.get(key);
      return at === undefined ? Number.POSITIVE_INFINITY : context.time - at;
    },
  };
}
export type Moments = ReturnType<typeof createMoments>;

/**
 * A purchase's coins: `count` small coins leaving `from` in a spray and arcing into `to` over the
 * moment's first second (`age` in seconds). Nothing under reduced motion.
 */
export function coinFlight(
  context: ScreenRenderContext,
  from: Point,
  to: Point,
  age: number,
  hue: string,
  glyph: string,
  count = 14,
): void {
  if (context.reducedMotion || age > 1.3) return;
  const { canvas } = context;
  for (let index = 0; index < count; index += 1) {
    const t = clamp01((age - index * 0.035) / 0.85);
    if (t <= 0 || t >= 1) continue;
    const spray = (unit(index * 17) - 0.5) * 220,
      lift = 120 + unit(index * 23) * 140,
      e = easeOut(t),
      x = from.x + (to.x - from.x) * e + spray * Math.sin(Math.PI * t),
      y = from.y + (to.y - from.y) * e - lift * Math.sin(Math.PI * t),
      r = 7 * (1 - t * 0.4);
    canvas.save();
    canvas.globalAlpha = Math.min(1, (1 - t) * 3);
    canvas.shadowColor = `rgba(${channels(hue, "224, 163, 38")}, 0.9)`;
    canvas.shadowBlur = 10;
    canvas.fillStyle = hue;
    canvas.beginPath();
    canvas.arc(x, y, r, 0, Math.PI * 2);
    canvas.fill();
    canvas.restore();
    say(context, glyph, x, y + r * 0.4, { size: r * 1.2, weight: 700, color: "#ffffff", align: "center" });
  }
}

/** A ring bursting out from a box's centre as a moment begins. */
export function burstRing(context: ScreenRenderContext, box: Box, age: number, hue: string): void {
  if (context.reducedMotion || age > 0.7) return;
  const { canvas } = context,
    t = age / 0.7,
    cx = box.x + box.w / 2,
    cy = box.y + box.h / 2;
  canvas.save();
  canvas.strokeStyle = `rgba(${channels(hue, "224, 163, 38")}, ${String(1 - t)})`;
  canvas.lineWidth = 4 * (1 - t) + 1;
  canvas.beginPath();
  canvas.ellipse(cx, cy, (box.w / 2) * (0.6 + t * 0.7), (box.h / 2) * (0.6 + t * 0.9), 0, 0, Math.PI * 2);
  canvas.stroke();
  for (let spark = 0; spark < 10; spark += 1) {
    const a = (spark / 10) * Math.PI * 2 + unit(spark) * 0.4,
      d = 20 + easeOut(t) * (box.w * 0.55),
      x = cx + Math.cos(a) * d,
      y = cy + Math.sin(a) * d * 0.6;
    canvas.fillStyle = `rgba(${channels(hue, "224, 163, 38")}, ${String(1 - t)})`;
    canvas.beginPath();
    canvas.arc(x, y, 2.5 * (1 - t) + 0.5, 0, Math.PI * 2);
    canvas.fill();
  }
  canvas.restore();
}

/** Words rising and fading over a point as a moment plays ("+1 RANK", "UNLOCKED"). */
export function popText(context: ScreenRenderContext, text: string, at: Point, age: number, colour: string): void {
  if (age > 1.4) return;
  const t = age / 1.4,
    rise = context.reducedMotion ? 0 : easeOut(t) * 46,
    scale = context.reducedMotion ? 1 : 1 + 0.4 * Math.max(0, 1 - age / 0.18);
  const { canvas } = context;
  canvas.save();
  canvas.globalAlpha *= t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
  canvas.translate(at.x, at.y - rise);
  canvas.scale(scale, scale);
  canvas.shadowColor = colour;
  canvas.shadowBlur = 16;
  say(context, text, 0, 0, { size: 22, weight: 700, color: colour, align: "center", track: 2 });
  canvas.restore();
}

/** A rank as a row of flat segments: lit ones in the colour, the next one breathing gold when it can be bought. */
export function segments(
  context: ScreenRenderContext,
  box: Box,
  count: number,
  lit: number,
  colour: string,
  o: Readonly<{ next?: boolean; gold: string }>,
): void {
  const { canvas } = context,
    gap = 3,
    step = (box.w + gap) / Math.max(1, count),
    w = step - gap,
    breath = context.reducedMotion ? 0.6 : 0.5 + 0.5 * Math.sin(context.time * 3.4);
  for (let index = 0; index < count; index += 1) {
    const x = box.x + step * index,
      part = clamp01(lit - index),
      next = o.next === true && index === Math.floor(lit) && part === 0;
    canvas.save();
    canvas.fillStyle = "rgba(0, 0, 0, 0.1)";
    canvas.fillRect(x, box.y, w, box.h);
    if (part > 0) {
      canvas.fillStyle = colour;
      canvas.fillRect(x, box.y, w * part, box.h);
    } else if (next) {
      canvas.globalAlpha = 0.35 + 0.65 * breath;
      canvas.fillStyle = o.gold;
      canvas.fillRect(x, box.y, w, box.h);
    }
    canvas.restore();
  }
}
