import type { ScreenAction, ScreenControl, ScreenRenderContext } from "../contracts";
import { css, type SheetPalette } from "./palette";
import { drawRaised, roundRect } from "../../layer-cache";

export { drawRaised, roundRect };

/** The dark plate under every cover, and the shadow colour under raised things. */
export const COVER_PLATE = "#1c2326";
export const SHADE = "8, 12, 16";

/**
 * MUSIC's own type and controls. Tear's mono carries every title, name, tab, button and number (the
 * owner, 2026-12-13: the sans made the screen feel like a different game). The clean sans is kept
 * only for running text a caller asks for with `body`. Every control is drawn here in the page's palette and queued with `hiddenBox`, so the shared
 * layer adds only its focus ring: one look on paper and on a tinted album page.
 */

/** The palette as the strings a frame draws with, made once per frame. */
export interface Tone {
  readonly ink: string;
  readonly muted: string;
  readonly accent: string;
  /** Hairlines and dividers. */
  readonly line: string;
  /** A soft wash for hovered and selected rows. */
  readonly wash: string;
  readonly dark: boolean;
  readonly palette: SheetPalette;
}

export function toneOf(palette: SheetPalette): Tone {
  return {
    ink: css(palette.ink),
    muted: css(palette.muted),
    accent: css(palette.accent),
    line: css(palette.ink, palette.dark ? 0.16 : 0.12),
    wash: css(palette.dark ? [255, 255, 255] : palette.accent, palette.dark ? 0.08 : 0.1),
    dark: palette.dark,
    palette,
  };
}

type Say = Readonly<{
  size: number;
  color: string;
  weight?: number;
  max?: number;
  align?: CanvasTextAlign;
  /** Running text (a paragraph or a note): the sans. Everything else is Tear's mono. */
  body?: boolean;
  /** Letter spacing in px (kickers). */
  track?: number;
  alpha?: number;
}>;

/** A line as drawn: its text after shortening, its width, and each glyph's x when it is tracked. */
interface Laid {
  readonly line: string;
  readonly width: number;
  readonly glyphs: readonly number[] | null;
}

const laid = new Map<string, Laid>();

/** The width of `text` with `track` px after every glyph (Tear's hand tracking, as `ui.trackedText`). */
function trackedWidth(canvas: CanvasRenderingContext2D, text: string, track: number): number {
  let width = 0;
  for (const glyph of text) width += canvas.measureText(glyph).width + track;
  return width;
}

/**
 * Lays a line out once per font, tracking, width limit and text. Tracking is drawn glyph by glyph:
 * the canvas `letterSpacing` property is never set, because Chrome rasterises text drawn with it
 * far more slowly (the Music screen fell to a few frames a second with it).
 */
function layOut(
  canvas: CanvasRenderingContext2D,
  font: string,
  text: string,
  track: number,
  max: number | undefined,
): Laid {
  // Keyed by the font as `say` wrote it: reading `canvas.font` back re-serialises it on every call.
  const key = `${font}|${String(track)}|${String(Math.round(max ?? 0))}|${text}`;
  const known = laid.get(key);
  if (known !== undefined) return known;
  const width = (value: string) => (track === 0 ? canvas.measureText(value).width : trackedWidth(canvas, value, track));
  let line = text;
  if (max !== undefined && max > 0 && width(line) > max) {
    while (line.length > 1 && width(`${line}…`) > max) line = line.slice(0, -1);
    line = `${line.trimEnd()}…`;
  }
  let glyphs: number[] | null = null;
  if (track !== 0) {
    glyphs = [];
    let at = 0;
    for (const glyph of line) {
      glyphs.push(at);
      at += canvas.measureText(glyph).width + track;
    }
  }
  const result: Laid = { line, width: width(line), glyphs };
  if (laid.size > 2_048) laid.clear();
  laid.set(key, result);
  return result;
}

/** Draws one line of text at baseline `y`, shortened with … to `max`; returns the width drawn. */
export function say(context: ScreenRenderContext, text: string, x: number, y: number, o: Say): number {
  const { canvas } = context;
  const font = `${String(o.weight ?? 400)} ${String(Math.round(o.size))}px ${o.body === true ? context.ui.t.font.sans : context.ui.t.font.brand}`;
  canvas.save();
  canvas.font = font;
  const { line, width, glyphs } = layOut(canvas, font, text, o.track ?? 0, o.max);
  canvas.fillStyle = o.color;
  canvas.globalAlpha *= o.alpha ?? 1;
  canvas.textBaseline = "alphabetic";
  if (glyphs === null) {
    canvas.textAlign = o.align ?? "left";
    canvas.fillText(line, x, y);
  } else {
    const align = o.align ?? "left",
      start = align === "center" ? x - width / 2 : align === "right" || align === "end" ? x - width : x;
    canvas.textAlign = "left";
    let index = 0;
    for (const glyph of line) canvas.fillText(glyph, start + (glyphs[index++] ?? 0), y);
  }
  canvas.restore();
  return width;
}

/** Wrapped layouts by text, width and font: a page wraps the same copy every frame. */
const wraps = new Map<string, readonly string[]>();
const WRAP_CACHE = 600;

function wrapped(
  context: ScreenRenderContext,
  text: string,
  width: number,
  size: number,
  weight: number,
  body: boolean,
): readonly string[] {
  const key = `${String(Math.round(width))}|${String(size)}|${String(weight)}|${String(body)}|${text}`,
    known = wraps.get(key);
  if (known) return known;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/u).filter((part) => part.length > 0)) {
    const next = line === "" ? word : `${line} ${word}`;
    if (line !== "" && measure(context, next, size, weight, body) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line !== "") lines.push(line);
  if (wraps.size >= WRAP_CACHE) wraps.clear();
  wraps.set(key, lines);
  return lines;
}

/**
 * Draws `text` wrapped to `width`, first baseline at `y`, `lineHeight` apart; the last line allowed
 * is shortened with … when the text runs on. Returns the height the lines take.
 */
export function sayLines(
  context: ScreenRenderContext,
  text: string,
  x: number,
  y: number,
  width: number,
  o: Say & Readonly<{ lineHeight: number; maxLines?: number }>,
): number {
  const lines = wrapped(context, text, width, o.size, o.weight ?? 400, o.body === true);
  const limit = o.maxLines ?? lines.length,
    shown = lines.slice(0, limit);
  if (lines.length > limit && shown.length > 0) shown[shown.length - 1] = lines.slice(limit - 1).join(" ");
  shown.forEach((text, index) => {
    say(context, text, x, y + index * o.lineHeight, { ...o, max: width });
  });
  return shown.length * o.lineHeight;
}

/** The width `text` takes in Tear's mono (or the sans, for `body` text) at `size`. */
export function measure(context: ScreenRenderContext, text: string, size: number, weight = 600, body = false): number {
  const { canvas } = context;
  canvas.save();
  canvas.font = `${String(weight)} ${String(Math.round(size))}px ${body ? context.ui.t.font.sans : context.ui.t.font.brand}`;
  const width = canvas.measureText(text).width;
  canvas.restore();
  return width;
}

/** The pointer is over the box (never on touch, where nothing hovers). */
export function hovered(context: ScreenRenderContext, x: number, y: number, w: number, h: number): boolean {
  if (context.touch) return false;
  const { mouse } = context;
  return mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
}

export type Enqueue = (control: ScreenControl) => void;

export type PillKind = "solid" | "outline" | "quiet";

/**
 * A rounded pill button: `solid` is the page's one main action (ink-filled on paper, paper-filled on
 * a tinted page), `outline` a secondary one, `quiet` a text link. Returns the width it took.
 */
export function pill(
  context: ScreenRenderContext,
  enqueue: Enqueue,
  tone: Tone,
  o: Readonly<{
    x: number;
    y: number;
    h: number;
    label: string;
    action: ScreenAction | null;
    kind: PillKind;
    size?: number;
    enabled?: boolean;
    confirm?: boolean;
    hero?: boolean;
    align?: "left" | "right";
    /** A fixed width (a row's action slot); the label's own width otherwise. */
    w?: number;
  }>,
): number {
  const { canvas } = context,
    size = o.size ?? Math.round(o.h * 0.38),
    pad = o.kind === "quiet" ? 4 : Math.round(o.h * 0.55);
  const w = o.w ?? Math.round(measure(context, o.label, size, 600) + pad * 2),
    x = o.align === "right" ? o.x - w : o.x;
  const enabled = o.enabled !== false && o.action !== null,
    over = enabled && hovered(context, x, o.y, w, o.h);
  const danger = o.confirm ? "#c2453a" : null;
  canvas.save();
  canvas.globalAlpha = enabled ? 1 : 0.4;
  if (o.kind === "solid") {
    roundRect(canvas, x, o.y, w, o.h, o.h / 2);
    canvas.fillStyle = danger ?? (tone.dark ? css(tone.palette.ink) : css(tone.palette.ink));
    canvas.fill();
    if (over) {
      canvas.fillStyle = tone.dark ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)";
      canvas.fill();
    }
  } else if (o.kind === "outline") {
    roundRect(canvas, x + 0.5, o.y + 0.5, w - 1, o.h - 1, o.h / 2);
    canvas.fillStyle = over ? tone.wash : tone.dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.5)";
    canvas.fill();
    canvas.strokeStyle = danger ?? css(tone.palette.ink, over ? 0.5 : 0.28);
    canvas.lineWidth = 1;
    canvas.stroke();
  }
  canvas.restore();
  const textColor =
    o.kind === "solid"
      ? danger
        ? "#fff"
        : tone.dark
          ? css(tone.palette.bottom)
          : css(tone.palette.top)
      : o.kind === "quiet"
        ? tone.accent
        : (danger ?? tone.ink);
  say(context, o.label, x + w / 2, o.y + o.h / 2 + size * 0.36, {
    size,
    weight: 600,
    color: textColor,
    align: "center",
    alpha: enabled ? 1 : 0.45,
  });
  if (o.action)
    enqueue({
      x,
      y: o.y,
      w,
      h: o.h,
      label: o.label,
      hiddenBox: true,
      enabled,
      action: o.action,
      ...(o.hero ? { hero: true } : {}),
      ...(o.confirm ? { confirm: true } : {}),
    });
  return w;
}

/** A round glyph button (transport, a row's ↑ ↓ × +); `solid` fills it. */
export function roundButton(
  context: ScreenRenderContext,
  enqueue: Enqueue,
  tone: Tone,
  o: Readonly<{
    cx: number;
    cy: number;
    r: number;
    glyph: string;
    action: ScreenAction | null;
    solid?: boolean;
    enabled?: boolean;
    label?: string;
    chip?: boolean;
  }>,
): void {
  const { canvas } = context,
    enabled = o.enabled !== false && o.action !== null,
    over = enabled && hovered(context, o.cx - o.r, o.cy - o.r, o.r * 2, o.r * 2);
  canvas.save();
  canvas.globalAlpha = enabled ? 1 : 0.35;
  canvas.beginPath();
  canvas.arc(o.cx, o.cy, over && !o.solid ? o.r : o.r - 0.5, 0, Math.PI * 2);
  if (o.solid) {
    canvas.fillStyle = tone.ink;
    canvas.fill();
  } else if (over) {
    canvas.fillStyle = tone.wash;
    canvas.fill();
  }
  canvas.restore();
  const size = Math.round(o.r * 0.9);
  say(context, o.glyph, o.cx, o.cy + size * 0.36, {
    size,
    weight: 700,
    color: o.solid ? (tone.dark ? css(tone.palette.bottom) : css(tone.palette.top)) : tone.ink,
    align: "center",
    alpha: enabled ? 1 : 0.4,
  });
  if (o.action)
    enqueue({
      x: o.cx - o.r,
      y: o.cy - o.r,
      w: o.r * 2,
      h: o.r * 2,
      label: o.label ?? o.glyph,
      hiddenBox: true,
      enabled,
      action: o.action,
      ...(o.chip ? { chip: true } : {}),
    });
}

/**
 * Three bars rising and falling beside the song that is sounding: the one moving mark on a still
 * page. Under reduced motion they stand at rest heights.
 */
export function playingBars(context: ScreenRenderContext, x: number, baseline: number, h: number, color: string): void {
  const { canvas } = context,
    w = Math.max(2, Math.round(h / 5)),
    gap = Math.max(2, Math.round(w * 0.6));
  canvas.save();
  canvas.fillStyle = color;
  for (let bar = 0; bar < 3; bar += 1) {
    const phase = context.reducedMotion
      ? 0.6 + bar * 0.15
      : 0.5 + 0.5 * Math.sin(context.time * (5 + bar * 1.7) + bar * 2.1);
    const height = Math.max(2, h * (0.25 + 0.75 * phase));
    roundRect(canvas, x + bar * (w + gap), baseline - height, w, height, w / 2);
    canvas.fill();
  }
  canvas.restore();
}

/** "3:07" for a loop length or position in seconds. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, "0")}`;
}

/** Ease-out cubic: fast start, soft landing (page arrivals, card lifts). */
export const easeOut = (amount: number): number => 1 - (1 - Math.min(1, Math.max(0, amount))) ** 3;

/** A scroll view's enqueue as a plain function, for the controls above. */
export const into =
  (view: Readonly<{ enqueue: (control: ScreenControl) => void }>): Enqueue =>
  (control) => {
    view.enqueue(control);
  };
