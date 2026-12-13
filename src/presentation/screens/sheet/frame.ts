import type { ScreenAction, ScreenRenderContext } from "../contracts";
import { coverPainting } from "../../music-cover-art";
import { createLayerCache, type LayerContext } from "../../layer-cache";
import { css, type SheetPalette, brighter } from "./palette";
import type { SheetMotion } from "./motion";
import { hovered, roundRect, say, toneOf, type Tone } from "./style";

export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

/** One rail row: a page, a tab or a collection. */
export interface SheetRailEntry {
  readonly id: string;
  readonly label: string;
  /** The rail group it sits in; a new group starts with its title. */
  readonly group: string;
  readonly selected?: boolean;
  readonly action: ScreenAction;
  /** A glyph in the icon column, or `icon` to paint one (a cover); neither leaves it empty. */
  readonly glyph?: string;
  /** The glyph's own colour (an achievement category's); the page accent otherwise. */
  readonly accent?: string;
  readonly icon?: (x: number, y: number, size: number) => void;
}

/**
 * The sheet's own corners are square, as the menu's frame was before the MUSIC screen (owner,
 * 2026-12-13); what sits on the sheet (cards, pills, covers, the rail) keeps its rounding.
 */
const SHEET_CORNER = 0;

/** How much brighter than the sheet's accent its top band is (owner, 2026-12-13: "slightly brighter"). */
const BAND_LIFT = 0.22;

/** Room around the sheet for its shadow (blur 48, offset 18). */
const SURFACE_SHADOW = 72;

/**
 * The sheet's layers: under and over the painting, and the painting, for the page shown and, while
 * a page change blends palettes, the one before.
 */
const surfaces = createLayerCache(6);

/**
 * The floating sheet every menu screen sits on (the owner's direction from the MUSIC screen,
 * 2026-12-13): a rounded surface over the live scene with a soft shadow, the palette's gradient, an
 * optional drifting painting and a hairline edge; a rail of pages or tabs with a sliding highlight;
 * the game's own BACK centred at the foot. Text is Tear's mono (`say`).
 */
export function createSheetFrame(context: ScreenRenderContext, motion: SheetMotion) {
  const { ui } = context;

  /**
   * The surface: a soft shadow, the palette's gradient, the drifting painting and a hairline edge,
   * as three layers each painted once. The shadow and gradient sit under the painting; the veil,
   * the accent light and the edge over it. The painting is its own layer, scaled once, and slides
   * under the sheet's edges at its exact drift each frame.
   */
  function surface(sheet: Box, palette: SheetPalette, paintingId: string | undefined): void {
    const { canvas } = context,
      radius = SHEET_CORNER,
      painting = paintingId === undefined || !palette.dark ? null : coverPainting(paintingId, 1),
      look = [css(palette.top), css(palette.bottom), css(palette.accent), String(palette.dark), String(radius)].join(
        "|",
      );
    const under = (layer: LayerContext, w: number, h: number): void => {
      layer.save();
      layer.shadowColor = "rgba(8, 12, 16, 0.32)";
      // Shadow sizes are device pixels, as they were when the sheet was drawn straight onto the screen.
      layer.shadowBlur = 48;
      layer.shadowOffsetY = 18;
      roundRect(layer, 0, 0, w, h, radius);
      const fill = layer.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, css(palette.top));
      fill.addColorStop(1, css(palette.bottom));
      layer.fillStyle = fill;
      layer.fill();
      layer.restore();
    };
    const over = (layer: LayerContext, w: number, h: number): void => {
      layer.save();
      roundRect(layer, 0, 0, w, h, radius);
      layer.clip();
      if (painting) {
        const veil = layer.createLinearGradient(0, 0, 0, h);
        veil.addColorStop(0, css(palette.top, 0.62));
        veil.addColorStop(0.55, css(palette.bottom, 0.82));
        veil.addColorStop(1, css(palette.bottom, 0.94));
        layer.fillStyle = veil;
        layer.fillRect(0, 0, w, h);
      }
      // A low light from the top left, in the accent: the sheet reads lit rather than flat.
      const glow = layer.createRadialGradient(0, 0, 0, 0, 0, w * 0.7);
      glow.addColorStop(0, css(palette.accent, palette.dark ? 0.16 : 0.07));
      glow.addColorStop(1, css(palette.accent, 0));
      layer.fillStyle = glow;
      layer.fillRect(0, 0, w, h);
      layer.restore();
      roundRect(layer, 0.5, 0.5, w - 1, h - 1, radius);
      layer.strokeStyle = palette.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.7)";
      layer.lineWidth = 1;
      layer.stroke();
    };
    // A sheet with no painting is one layer; with one, the painting slides between the two.
    if (painting === null) {
      surfaces.draw(
        canvas,
        `whole|${look}`,
        sheet,
        context.pixelScale,
        (layer, w, h) => {
          under(layer, w, h);
          over(layer, w, h);
        },
        SURFACE_SHADOW,
      );
    } else {
      surfaces.draw(canvas, `under|${look}`, sheet, context.pixelScale, under, SURFACE_SHADOW);
      const drift = context.reducedMotion ? 0 : Math.sin(context.time * 0.07) * 0.03,
        w = sheet.w * 1.25,
        h = Math.max(sheet.h * 1.25, (w * painting.height) / painting.width);
      canvas.save();
      roundRect(canvas, sheet.x, sheet.y, sheet.w, sheet.h, radius);
      canvas.clip();
      canvas.globalAlpha *= 0.55;
      // The smallest painting stretched over the sheet: the upscale itself is the blur.
      surfaces.draw(
        canvas,
        `painting|${paintingId ?? ""}@${String(painting.width)}`,
        { x: sheet.x - (w - sheet.w) * (0.5 + drift), y: sheet.y - (h - sheet.h) * 0.4, w, h },
        context.pixelScale,
        (layer, lw, lh) => {
          layer.imageSmoothingEnabled = true;
          layer.drawImage(painting, 0, 0, lw, lh);
        },
        0,
        // It drifts on every frame and is all blur (the upscale is the blur): painted once, it glides.
        true,
      );
      canvas.restore();
      surfaces.draw(canvas, `over|${look}`, sheet, context.pixelScale, over);
    }
    // Tear's own sheet marks, as on every page sheet: the top edge in the sheet's accent, the crosses.
    ui.sheetMarks(
      canvas,
      sheet.x,
      sheet.y,
      sheet.w,
      sheet.h,
      css(brighter(palette.accent, BAND_LIFT)),
      toneOf(palette).ink,
    );
  }

  /** The rail's box: clear of the sheet's crosses and foot rule. */
  function railBox(sheet: Box): Box {
    return { x: sheet.x + 18, y: sheet.y + 38, w: Math.round(sheet.w * 0.187), h: sheet.h - 76 };
  }

  function railEntry(entry: SheetRailEntry, box: Box, tone: Tone): void {
    const { x, y, w, h } = box,
      over = entry.selected !== true && hovered(context, x, y, w, h),
      lift = motion.lift(context, `rail:${entry.id}`, over);
    if (lift > 0.01) {
      context.canvas.save();
      context.canvas.globalAlpha = lift;
      roundRect(context.canvas, x, y, w, h, 10);
      context.canvas.fillStyle = tone.wash;
      context.canvas.fill();
      context.canvas.restore();
    }
    const iconX = x + 14,
      middle = y + h / 2;
    if (entry.icon !== undefined) entry.icon(iconX - 2, middle - 12, 24);
    else if (entry.glyph !== undefined)
      say(context, entry.glyph, iconX + 10, middle + 7, {
        size: 19,
        color: entry.accent ?? (tone.dark ? tone.ink : tone.accent),
        align: "center",
      });
    say(context, entry.label, iconX + 36 + lift * 2, middle + 6, {
      size: 17,
      weight: entry.selected === true ? 700 : 500,
      color: tone.ink,
      max: x + w - iconX - 44,
    });
    context.enqueue({
      x,
      y,
      w,
      h,
      label: "",
      hiddenBox: true,
      selected: entry.selected === true,
      action: entry.action,
    });
  }

  /**
   * The rail: its entries in groups, each group after the first under its title, and a sliding highlight. Returns
   * the free space under the entries (for `rail-card.ts`).
   */
  function rail(box: Box, tone: Tone, entries: readonly SheetRailEntry[], titles: Readonly<Record<string, string>>) {
    const { canvas } = context;
    canvas.save();
    roundRect(canvas, box.x, box.y, box.w, box.h, 16);
    canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.58)";
    canvas.fill();
    canvas.strokeStyle = tone.dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.9)";
    canvas.stroke();
    canvas.restore();
    const x = box.x + 24;
    const rowH = 42,
      bottom = box.y + box.h - 12;
    let rowY = box.y + 22,
      group = entries[0]?.group ?? "",
      selectedY: number | null = null;
    const rows: { entry: SheetRailEntry; y: number }[] = [];
    for (const entry of entries) {
      if (entry.group !== group) {
        group = entry.group;
        rowY += 22;
        if (rowY + 18 + rowH > bottom) break;
        say(context, titles[group] ?? "", x, rowY + 8, { size: 13, weight: 700, color: tone.muted, track: 2 });
        rowY += 18;
      }
      if (rowY + rowH > bottom) break;
      if (entry.selected === true) selectedY = rowY;
      rows.push({ entry, y: rowY });
      rowY += rowH;
    }
    // The highlight slides from the last selected entry to this one.
    if (selectedY !== null) {
      const y = motion.rail(context, selectedY);
      canvas.save();
      roundRect(canvas, box.x + 12, y, box.w - 24, rowH - 2, 10);
      // On paper, the accent washed out: teal on the neutral sheet, the category's own colour on a tinted one.
      canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.16)" : css(brighter(tone.palette.accent, 0.7));
      canvas.fill();
      canvas.restore();
    }
    for (const row of rows) railEntry(row.entry, { x: box.x + 12, y: row.y, w: box.w - 24, h: rowH - 2 }, tone);
    // The space left under the entries, for a screen's rail card.
    const freeY = rowY + 18;
    return { x: box.x + 12, y: freeY, w: box.w - 24, h: Math.max(0, bottom - freeY) };
  }

  /**
   * The footer row's BACK: the game's own button, centred on the sheet as on every other screen.
   * Escape presses it (its label carries BACK).
   */
  function footerBack(back: ScreenAction, sheet: Box) {
    const { metric } = ui.t,
      transportH = 64,
      transportY = sheet.y + sheet.h - 16 - transportH,
      button = { x: Math.round(sheet.x + sheet.w / 2 - metric.backW / 2), w: metric.backW };
    context.enqueue({
      x: button.x,
      y: transportY + Math.round((transportH - metric.btnH) / 2),
      w: button.w,
      h: metric.btnH,
      label: "‹  BACK",
      action: back,
    });
    return { transportH, transportY, back: button };
  }

  return { surface, rail, railBox, footerBack };
}
