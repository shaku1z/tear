import type { ReplayView, ScreenRenderContext } from "../contracts";
import type { ScrollView } from "../compact-page";
import type { SheetMotion } from "./motion";
import { COVER_PLATE, drawRaised, hovered, roundRect, say, SHADE, type Tone } from "./style";
import { channels, halo } from "./juice";

/** A replay card's height: the Profile's REPLAYS rows and the Leaderboards feed. */
export const REPLAY_CARD_H = 84;

const THUMB = { x: 12, y: 10, w: 112, h: 64 } as const;

/**
 * One run as a raised card on the sheet: a dark thumbnail whose play mark swells under the pointer,
 * the run's title, detail and time, and a stripe in the card's colour down its left edge. The
 * caller draws the card's actions in the `reserve` px kept free at its right. Returns the card's top
 * (it rises as it lands and lifts under the pointer), for placing those actions.
 */
export function createReplayCards(context: ScreenRenderContext, motion: SheetMotion) {
  return function card(
    replay: ReplayView,
    x: number,
    y: number,
    w: number,
    o: Readonly<{ tone: Tone; color: string; landed: number; reserve: number; view: ScrollView }>,
  ): number {
    const { canvas } = context,
      h = REPLAY_CARD_H,
      lift = motion.lift(context, `replay:${replay.id}`, hovered(context, x, y, w, h)),
      top = y - lift * 3 + (1 - o.landed) * 16,
      playable = replay.available !== false;
    drawRaised(canvas, { x, y: top, w, h }, context.pixelScale, {
      radius: 14,
      fill: "rgba(255, 255, 255, 0.92)",
      shadow: SHADE,
      alpha: 0.09 + lift * 0.1,
      blur: 12 + lift * 12,
      offsetY: 3 + lift * 5,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    roundRect(canvas, x, top, w, h, 14);
    canvas.clip();
    canvas.fillStyle = o.color;
    canvas.fillRect(x, top, 4 + lift * 3, h);
    canvas.restore();
    // The thumbnail: a dark plate washed in the card's colour, its play mark swelling under the pointer.
    const tx = x + THUMB.x,
      ty = top + THUMB.y,
      rgb = channels(o.color, "50, 142, 145");
    canvas.save();
    roundRect(canvas, tx, ty, THUMB.w, THUMB.h, 10);
    canvas.clip();
    canvas.fillStyle = COVER_PLATE;
    canvas.fillRect(tx, ty, THUMB.w, THUMB.h);
    const wash = canvas.createLinearGradient(tx, ty, tx + THUMB.w, ty + THUMB.h);
    wash.addColorStop(0, `rgba(${rgb}, 0.55)`);
    wash.addColorStop(1, `rgba(${rgb}, 0.05)`);
    canvas.fillStyle = wash;
    canvas.fillRect(tx, ty, THUMB.w, THUMB.h);
    if (playable) halo(canvas, tx + THUMB.w / 2, ty + THUMB.h / 2, 26 + lift * 10, "255, 255, 255", 0.1 + lift * 0.2);
    canvas.restore();
    say(context, playable ? "▶" : "■", tx + THUMB.w / 2, ty + THUMB.h / 2 + 8 + lift, {
      size: Math.round(22 + lift * 6),
      color: "#ffffff",
      align: "center",
      alpha: playable ? 0.92 : 0.45,
    });
    if (replay.badge)
      say(context, replay.badge.toUpperCase(), tx + 8, ty + THUMB.h - 8, {
        size: 10,
        weight: 700,
        color: "#ffffff",
        track: 1,
        max: THUMB.w - 16,
      });
    const textX = tx + THUMB.w + 18,
      textW = x + w - o.reserve - textX;
    say(context, replay.title, textX, top + 32, { size: 18, weight: 700, color: o.tone.ink, max: textW });
    say(context, replay.detail, textX, top + 54, { size: 13, color: o.tone.muted, max: textW });
    if (replay.timestamp)
      say(context, replay.timestamp, textX, top + 72, { size: 11, color: o.tone.muted, max: textW, alpha: 0.8 });
    return top;
  };
}
