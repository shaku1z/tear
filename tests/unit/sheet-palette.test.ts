import { describe, expect, it } from "vitest";
import {
  blendPalette,
  contrast,
  coverPalette,
  NEUTRAL_PALETTE,
  paletteFromColour,
  type Rgb,
} from "../../src/presentation/screens/sheet/palette";
import { shuffledQueue } from "../../src/audio/music/preview";

describe("MUSIC palettes", () => {
  it("keeps the text readable on a tinted page at every hue and lightness of artwork", () => {
    for (let hue = 0; hue < 360; hue += 15)
      for (const light of [0.1, 0.5, 0.9]) {
        const rgb: Rgb = [
          Math.round(255 * light * (1 + Math.cos((hue * Math.PI) / 180)) * 0.5),
          Math.round(255 * light * (1 + Math.cos(((hue - 120) * Math.PI) / 180)) * 0.5),
          Math.round(255 * light * (1 + Math.cos(((hue + 120) * Math.PI) / 180)) * 0.5),
        ];
        const palette = paletteFromColour(rgb);
        expect(contrast(palette.ink, palette.bottom)).toBeGreaterThanOrEqual(7);
        expect(contrast(palette.ink, palette.top)).toBeGreaterThanOrEqual(3);
        expect(contrast(palette.muted, palette.bottom)).toBeGreaterThanOrEqual(4.5);
      }
    expect(contrast(NEUTRAL_PALETTE.ink, NEUTRAL_PALETTE.bottom)).toBeGreaterThanOrEqual(7);
    expect(contrast(NEUTRAL_PALETTE.muted, NEUTRAL_PALETTE.bottom)).toBeGreaterThanOrEqual(4.5);
  });

  it("tints a cover from its hue until its painting is read, and never tints a locked or missing cover", () => {
    expect(coverPalette(null)).toBe(NEUTRAL_PALETTE);
    expect(coverPalette({ hues: ["#8b3bd6"], glyph: "◇", locked: true })).toBe(NEUTRAL_PALETTE);
    const violet = coverPalette({ hues: ["#8b3bd6"], glyph: "◇" });
    expect(violet.dark).toBe(true);
    expect(violet.bottom[2]).toBeGreaterThan(violet.bottom[1]);
  });

  it("crosses from one page's surface to the next and lands exactly on it", () => {
    const violet = paletteFromColour([139, 59, 214]);
    expect(blendPalette(NEUTRAL_PALETTE, violet, 0)).toBe(NEUTRAL_PALETTE);
    expect(blendPalette(NEUTRAL_PALETTE, violet, 1)).toBe(violet);
    const half = blendPalette(NEUTRAL_PALETTE, violet, 0.5);
    expect(half.top[0]).toBeCloseTo((NEUTRAL_PALETTE.top[0] + violet.top[0]) / 2);
  });
});

describe("Shuffle", () => {
  it("plays every song of the queue once, in the order the random source gives", () => {
    const ids = ["a", "b", "c", "d", "e"];
    let seed = 7;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return (seed - 1) / 2_147_483_646;
    };
    const order = shuffledQueue(ids, random);
    expect([...order].sort()).toEqual(ids);
    expect(order).not.toEqual(ids);
    expect(shuffledQueue(ids, () => 0.999_999)).toEqual(ids);
  });
});
