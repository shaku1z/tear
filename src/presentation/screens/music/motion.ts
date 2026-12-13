import type { ScreenRenderContext } from "../contracts";
import { blendPalette, type MusicPalette } from "../../music-palette";
import { easeOut } from "./style";

/** How long a page takes to settle in, and the palette to cross over, in seconds. */
const PAGE_IN = 0.32;
const PALETTE_FADE = 0.45;

const sameRgb = (a: readonly number[], b: readonly number[]): boolean =>
  a.every((channel, index) => Math.abs(channel - (b[index] ?? 0)) < 0.5);
const samePalette = (a: MusicPalette, b: MusicPalette): boolean =>
  a.dark === b.dark && sameRgb(a.top, b.top) && sameRgb(a.bottom, b.bottom);

/**
 * The MUSIC screen's motion, kept by its renderer between frames: a new page eases up into place,
 * the surface colour crosses over from the last page's, the rail highlight slides to its new entry
 * and each card or row lifts smoothly under the pointer. Every value is driven by the UI frame
 * delta, so it runs at the same speed at any frame rate, and under reduced motion every value is at
 * rest from the first frame.
 */
export function createMusicMotion() {
  let page: string | null = null,
    pageAge = PAGE_IN,
    from: MusicPalette | null = null,
    shown: MusicPalette | null = null,
    target: MusicPalette | null = null,
    fade = 1,
    railY: number | null = null;
  const lifts = new Map<string, number>(),
    levels = new Map<string, number>();

  return {
    /**
     * Call once a frame with the page key and its palette: returns how far the page has settled
     * (0..1, eased) and the palette to paint this frame.
     */
    frame(context: ScreenRenderContext, key: string, palette: MusicPalette) {
      const dt = Math.min(0.1, Math.max(0, context.deltaSeconds));
      if (key !== page) {
        // The first page of a visit arrives with the screen's own entrance; later pages ease in.
        pageAge = page === null || context.reducedMotion ? PAGE_IN : 0;
        page = key;
      } else pageAge += dt;
      if (!target || !samePalette(target, palette)) {
        from = shown ?? palette;
        target = palette;
        fade = context.reducedMotion || shown === null ? 1 : 0;
      } else fade = Math.min(1, fade + dt / PALETTE_FADE);
      shown = from ? blendPalette(from, palette, easeOut(fade)) : palette;
      return { settle: easeOut(pageAge / PAGE_IN), palette: shown };
    },
    /** The rail highlight's y, sliding toward `y` (jumping there under reduced motion). */
    rail(context: ScreenRenderContext, y: number): number {
      railY =
        railY === null || context.reducedMotion ? y : railY + (y - railY) * Math.min(1, 14 * context.deltaSeconds);
      return railY;
    },
    /** `value` reached smoothly for `key` (a level bar easing to a new tier); at once under reduced motion. */
    toward(context: ScreenRenderContext, key: string, value: number): number {
      const now = levels.get(key),
        next =
          now === undefined || context.reducedMotion
            ? value
            : now + (value - now) * Math.min(1, 8 * context.deltaSeconds);
      levels.set(key, next);
      return next;
    },
    /** A 0..1 lift for the element `key`, rising while `on` and falling after. */
    lift(context: ScreenRenderContext, key: string, on: boolean): number {
      const now = lifts.get(key) ?? 0,
        next = context.reducedMotion
          ? on
            ? 1
            : 0
          : now + ((on ? 1 : 0) - now) * Math.min(1, 12 * context.deltaSeconds);
      if (next < 0.001 && !on) lifts.delete(key);
      else lifts.set(key, next);
      return next;
    },
  };
}

export type MusicMotion = ReturnType<typeof createMusicMotion>;
