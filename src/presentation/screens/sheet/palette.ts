import { coverPainting } from "../../music-cover-art";
import { createSceneCanvas } from "../../scenes/scene-bitmap";
import type { SceneBitmap } from "../../scenes/scene-renderer";
import type { MusicCoverView } from "../contracts";

/** An sRGB colour as three 0..255 channels, so palettes can be blended frame by frame. */
export type Rgb = readonly [number, number, number];

/**
 * The surface a MUSIC page sits on: a vertical gradient (`top` to `bottom`), the text drawn on it and
 * an accent for the current line and the progress. Home and the pages without artwork use NEUTRAL; an
 * album page is tinted from its cover, so Verdant reads green and the Voidspire violet.
 */
export interface SheetPalette {
  readonly top: Rgb;
  readonly bottom: Rgb;
  readonly ink: Rgb;
  readonly muted: Rgb;
  readonly accent: Rgb;
  /** True for a dark tinted surface (light text); false for the neutral paper. */
  readonly dark: boolean;
}

/** The Shards colour, as on the main menu, in Achievements and in the Shop. */
export const SHARD_HUE = "#0f9fb0";
/** Coins: the game's gold for fills and glows, and its deeper ink for figures on paper. */
export const COIN_GOLD = "#e0a326";
export const COIN_INK = "#b9821a";

/** The approved neutral paper: #fcfcfa to #e5eae8, ink #253332, accent #328e91. */
export const NEUTRAL_PALETTE: SheetPalette = Object.freeze<SheetPalette>({
  top: [252, 252, 250],
  bottom: [229, 234, 232],
  ink: [37, 51, 50],
  muted: [88, 104, 98],
  accent: [50, 142, 145],
  dark: false,
});

export const css = (rgb: Rgb, alpha = 1): string =>
  `rgba(${String(Math.round(rgb[0]))}, ${String(Math.round(rgb[1]))}, ${String(Math.round(rgb[2]))}, ${String(alpha)})`;

export function hexRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/iu.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function hsl(rgb: Rgb): readonly [number, number, number] {
  const [r, g, b] = rgb.map((channel) => channel / 255) as [number, number, number];
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    light = (max + min) / 2,
    range = max - min;
  if (range === 0) return [0, 0, light];
  const saturation = range / (1 - Math.abs(2 * light - 1));
  const hue = max === r ? ((g - b) / range) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [(hue * 60 + 360) % 360, saturation, light];
}

function fromHsl(hue: number, saturation: number, light: number): Rgb {
  const chroma = (1 - Math.abs(2 * light - 1)) * saturation,
    x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1)),
    m = light - chroma / 2;
  const [r, g, b] =
    hue < 60
      ? [chroma, x, 0]
      : hue < 120
        ? [x, chroma, 0]
        : hue < 180
          ? [0, chroma, x]
          : hue < 240
            ? [0, x, chroma]
            : hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/**
 * The tinted palette for an artwork whose average colour is `rgb`: a mid-tone top over a deep bottom
 * in the artwork's hue, saturation held in a calm band so a loud painting never shouts behind text,
 * and near-white ink, which keeps at least 7:1 on the bottom and 3:1 on the top at any hue.
 */
export function paletteFromColour(rgb: Rgb): SheetPalette {
  const [hue, saturation] = hsl(rgb);
  return {
    top: fromHsl(hue, clamp(saturation * 0.6, 0.1, 0.3), 0.4),
    bottom: fromHsl(hue, clamp(saturation * 0.7, 0.14, 0.34), 0.17),
    ink: [246, 247, 243],
    muted: fromHsl(hue, 0.18, 0.82),
    accent: fromHsl(hue, 0.42, 0.78),
    dark: true,
  };
}

/** WCAG relative luminance contrast between two colours. */
export function contrast(a: Rgb, b: Rgb): number {
  const luminance = (rgb: Rgb): number => {
    const [r, g, b2] = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** The average colour of a painting, read once from an 8 x 8 copy; null where no canvas can be made. */
function averageColour(painting: SceneBitmap): Rgb | null {
  try {
    const sample = createSceneCanvas(8, 8),
      context = sample.getContext("2d") as CanvasRenderingContext2D | null;
    if (!context) return null;
    context.drawImage(painting, 0, 0, 8, 8);
    const { data } = context.getImageData(0, 0, 8, 8);
    let r = 0,
      g = 0,
      b = 0;
    for (let index = 0; index < data.length; index += 4) {
      r += data[index] ?? 0;
      g += data[index + 1] ?? 0;
      b += data[index + 2] ?? 0;
    }
    const count = data.length / 4;
    return [r / count, g / count, b / count];
  } catch {
    return null;
  }
}

/** Palettes read from paintings, by painting id: each painting is sampled once. */
const sampled = new Map<string, SheetPalette>();

/**
 * A cover's palette. A painted cover is sampled from its painting (the first one of a mixed cover)
 * once it has loaded; until then, and for a cover without a painting, its first hue stands in. A
 * locked or missing cover is neutral.
 */
export function coverPalette(cover: MusicCoverView): SheetPalette {
  if (!cover || cover.locked) return NEUTRAL_PALETTE;
  const paintingId = cover.art?.[0];
  if (paintingId !== undefined) {
    const known = sampled.get(paintingId);
    if (known) return known;
    const painting = coverPainting(paintingId, 1);
    const average = painting ? averageColour(painting) : null;
    if (average) {
      const palette = paletteFromColour(average);
      sampled.set(paintingId, palette);
      return palette;
    }
  }
  const hue = cover.hues[0] === undefined ? null : hexRgb(cover.hues[0]);
  return hue ? paletteFromColour(hue) : NEUTRAL_PALETTE;
}

const mix = (a: Rgb, b: Rgb, amount: number): Rgb => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount,
];

/** `rgb` moved `amount` of the way toward white. */
export const brighter = (rgb: Rgb, amount: number): Rgb => mix(rgb, [255, 255, 255], amount);

/** `rgb` deepened in its own hue until it keeps at least `ratio`:1 on `paper` (a colour used as text). */
export function readableOn(rgb: Rgb, paper: Rgb, ratio = 3.2): Rgb {
  let out = rgb;
  for (let step = 0; step < 16 && contrast(out, paper) < ratio; step += 1) out = mix(out, [0, 0, 0], 0.1);
  return out;
}

/**
 * The neutral paper washed with a colour: a page that belongs to something (an achievement
 * category) keeps the light sheet and its ink, takes a faint tint of the colour toward the foot, and
 * uses the colour itself, darkened until it reads, as its accent.
 */
export function tintedPaper(rgb: Rgb): SheetPalette {
  const top = mix(NEUTRAL_PALETTE.top, rgb, 0.03),
    bottom = mix(NEUTRAL_PALETTE.bottom, rgb, 0.1);
  return {
    top,
    bottom,
    ink: NEUTRAL_PALETTE.ink,
    muted: NEUTRAL_PALETTE.muted,
    accent: readableOn(rgb, bottom),
    dark: false,
  };
}

const papers = new Map<string, SheetPalette>();

/** The tinted paper for a page's colour (hex), kept once made; the neutral paper for none. */
export function paperFor(accent: string | undefined): SheetPalette {
  if (accent === undefined) return NEUTRAL_PALETTE;
  let paper = papers.get(accent);
  if (!paper) {
    const rgb = hexRgb(accent);
    paper = rgb ? tintedPaper(rgb) : NEUTRAL_PALETTE;
    papers.set(accent, paper);
  }
  return paper;
}

/** A colour (hex) deepened until it reads as text on `paper`; `fallback` when it is not a colour. */
export function inkOn(hex: string | undefined, paper: Rgb, fallback: string): string {
  const rgb = hex === undefined ? null : hexRgb(hex);
  return rgb ? css(readableOn(rgb, paper)) : fallback;
}

/** `from` blended `amount` (0..1) of the way to `to`: the crossfade between two pages' surfaces. */
export function blendPalette(from: SheetPalette, to: SheetPalette, amount: number): SheetPalette {
  if (amount >= 1) return to;
  if (amount <= 0) return from;
  return {
    top: mix(from.top, to.top, amount),
    bottom: mix(from.bottom, to.bottom, amount),
    ink: mix(from.ink, to.ink, amount),
    muted: mix(from.muted, to.muted, amount),
    accent: mix(from.accent, to.accent, amount),
    dark: amount < 0.5 ? from.dark : to.dark,
  };
}

/** Forgets sampled palettes (tests). */
export function resetCoverPalettes(): void {
  sampled.clear();
}

/**
 * A deep, dark page in `rgb` (the Shop's treasury): near-black in its hue, light ink, and the colour
 * itself as the accent, so gold and colour glow out of it.
 */
export function deepPalette(rgb: Rgb): SheetPalette {
  return {
    top: mix(rgb, [8, 8, 10], 0.7),
    bottom: mix(rgb, [6, 6, 8], 0.88),
    ink: [246, 244, 238],
    muted: mix(rgb, [236, 234, 228], 0.72),
    accent: rgb,
    dark: true,
  };
}

/** `hex` lifted toward white to glow as text or light on a dark page; `fallback` when it is not a colour. */
export function litOn(hex: string, fallback = "#ffffff"): string {
  const rgb = hexRgb(hex);
  return rgb ? css(brighter(rgb, 0.42)) : fallback;
}
