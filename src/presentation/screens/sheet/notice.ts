import type { ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollBlock, ScrollView } from "../compact-page";
import { drawRaised, pill, roundRect, say, sayLines, SHADE, type Tone } from "./style";
import { accentChannels, halo, type Deal } from "./juice";

/** A notice card's height: glyph, line, detail and an optional action. */
export const NOTICE_H = 268;

/** What a notice says: an empty list, a board that needs an account, a feed still loading. */
export interface Notice {
  readonly glyph: string;
  readonly line: string;
  readonly detail?: string | undefined;
  readonly cta?: Readonly<{ label: string; action: ScreenAction }> | undefined;
  /** The glyph turns (waiting on the network) instead of bobbing. */
  readonly busy?: boolean;
}

/**
 * A raised card centred on the page standing in for a list that has nothing to show: a glyph in a
 * soft glow of the page's colour, bobbing (or turning while something loads), its line and detail,
 * and the one action that would fill it. It lands with the page.
 */
export function noticeBlock(
  context: ScreenRenderContext,
  notice: Notice,
  x: number,
  w: number,
  tone: Tone,
  deal: Deal,
): ScrollBlock {
  return {
    height: NOTICE_H,
    draw: (y: number, view: ScrollView) => {
      const { canvas } = context,
        landed = deal(0.08, 0.5),
        cardW = Math.min(w, 640),
        cardX = x + (w - cardW) / 2,
        top = y + (1 - landed) * 18,
        centre = cardX + cardW / 2,
        motionOn = !context.reducedMotion;
      canvas.save();
      canvas.globalAlpha *= landed;
      drawRaised(canvas, { x: cardX, y: top, w: cardW, h: NOTICE_H - 8 }, context.pixelScale, {
        radius: 18,
        fill: "rgba(255, 255, 255, 0.9)",
        shadow: SHADE,
        alpha: 0.08,
        blur: 18,
        offsetY: 5,
        stroke: "rgba(255, 255, 255, 1)",
      });
      const glyphY = top + 66 + (motionOn && notice.busy !== true ? Math.sin(context.time * 2.2) * 3 : 0);
      halo(canvas, centre, glyphY, 54, accentChannels(tone), 0.22);
      canvas.save();
      roundRect(canvas, centre - 30, glyphY - 30, 60, 60, 30);
      canvas.fillStyle = "rgba(255, 255, 255, 0.9)";
      canvas.fill();
      canvas.restore();
      canvas.save();
      canvas.translate(centre, glyphY);
      if (notice.busy === true && motionOn) canvas.rotate(context.time * 3);
      say(context, notice.glyph, 0, 9, { size: 26, color: tone.accent, align: "center" });
      canvas.restore();
      say(context, notice.line, centre, top + 136, {
        size: 21,
        weight: 700,
        color: tone.ink,
        align: "center",
        max: cardW - 48,
      });
      if (notice.detail)
        sayLines(context, notice.detail, centre, top + 164, cardW - 80, {
          size: 13,
          color: tone.muted,
          align: "center",
          lineHeight: 19,
          maxLines: 2,
        });
      if (notice.cta)
        pill(
          context,
          (control) => {
            view.enqueue(control);
          },
          tone,
          {
            x: centre - 140,
            y: top + NOTICE_H - 76,
            w: 280,
            h: 46,
            label: notice.cta.label,
            action: notice.cta.action,
            kind: "solid",
            size: 15,
          },
        );
      canvas.restore();
    },
  };
}
