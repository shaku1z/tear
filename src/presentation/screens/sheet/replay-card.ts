import type { ReplayView, ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollView } from "../compact-page";
import type { SheetMotion } from "./motion";
import { drawRaised, hovered, roundRect, say, SHADE, type Tone } from "./style";
import { drawReplayPreview } from "./replay-preview";

/** A replay card's height: the Profile's REPLAYS rows and the Leaderboards feed. */
export const REPLAY_CARD_H = 128;

const THUMB = { x: 12, y: 12, w: 186, h: 104 } as const;

/**
 * One run as a raised card on the sheet: a moving preview (`replay-preview.ts`) that plays the run when clicked,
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
    // The preview: the run as a small moving scene; the card's own WATCH plays it.
    const tx = x + THUMB.x,
      ty = top + THUMB.y;
    drawReplayPreview(
      context,
      { x: tx, y: ty, w: THUMB.w, h: THUMB.h },
      {
        id: replay.id,
        color: o.color,
        lift,
        playable,
        wave: replay.wave ? `WAVE ${replay.wave}` : undefined,
        time: replay.time,
      },
    );
    const textX = tx + THUMB.w + 18,
      textW = x + w - o.reserve - textX;
    say(context, replay.title, textX, top + 44, { size: 18, weight: 700, color: o.tone.ink, max: textW });
    say(context, replay.detail, textX, top + 68, { size: 13, color: o.tone.muted, max: textW });
    if (replay.timestamp)
      say(context, replay.timestamp, textX, top + 90, { size: 11, color: o.tone.muted, max: textW, alpha: 0.8 });
    return top;
  };
}

/** A feed tile's height: the preview across the top, the run's title and WATCH below. */
export const REPLAY_TILE_H = 304;
const TILE_PREVIEW_H = 200;

/**
 * One published run as a tile in the feed's grid, the preview the tile's hero: it spans the tile and wears a crown
 * chip when the run is a leaderboard run. Below it the title, detail and time, and WATCH. The tile is one control:
 * clicking anywhere on it plays the run.
 */
export function createReplayTiles(context: ScreenRenderContext, motion: SheetMotion) {
  return function tile(
    replay: ReplayView,
    x: number,
    y: number,
    w: number,
    o: Readonly<{
      tone: Tone;
      color: string;
      badgeColor: string;
      landed: number;
      view: ScrollView;
      watch: ScreenAction;
    }>,
  ): void {
    const { canvas } = context,
      h = REPLAY_TILE_H,
      lift = motion.lift(context, `tile:${replay.id}`, hovered(context, x, y, w, h)),
      top = y - lift * 5 + (1 - o.landed) * 22,
      playable = replay.available !== false;
    drawRaised(canvas, { x, y: top, w, h }, context.pixelScale, {
      radius: 18,
      fill: "rgba(255, 255, 255, 0.94)",
      shadow: SHADE,
      alpha: 0.1 + lift * 0.12,
      blur: 14 + lift * 16,
      offsetY: 4 + lift * 7,
      stroke: "rgba(255, 255, 255, 1)",
    });
    const px = x + 10,
      py = top + 10,
      pw = w - 20;
    drawReplayPreview(
      context,
      { x: px, y: py, w: pw, h: TILE_PREVIEW_H },
      {
        id: replay.id,
        color: o.color,
        lift,
        playable,
        wave: replay.wave ? `WAVE ${replay.wave}` : undefined,
        time: replay.time,
        radius: 12,
      },
    );
    if (replay.badge) {
      const label = `♛  ${replay.badge.toUpperCase()}`,
        cw = label.length * 7.4 + 22;
      roundRect(canvas, px + pw - cw - 10, py + 10, cw, 24, 12);
      canvas.fillStyle = o.badgeColor;
      canvas.fill();
      say(context, label, px + pw - 10 - cw / 2, py + 27, {
        size: 11,
        weight: 700,
        color: "#ffffff",
        align: "center",
        track: 1,
      });
    }
    // The whole tile is the one control that plays the run: it lifts, and its scrub bar fills, under focus too.
    if (playable) o.view.enqueue({ x, y, w, h, label: `Watch ${replay.title}`, action: o.watch, hiddenBox: true });
    const textX = x + 22,
      textW = w - 22 - 160,
      infoY = top + 10 + TILE_PREVIEW_H;
    if (playable) {
      // WATCH, drawn on the tile (the tile is the control), filling with the run's colour under the pointer.
      const bw = 132,
        bx = x + w - 18 - bw,
        by = infoY + 26;
      roundRect(canvas, bx, by, bw, 40, 20);
      canvas.fillStyle = lift > 0.05 ? o.color : o.tone.ink;
      canvas.fill();
      say(context, "▶  WATCH", bx + bw / 2, by + 26, {
        size: 13,
        weight: 700,
        color: "#ffffff",
        align: "center",
        track: 1,
      });
    }
    say(context, replay.title, textX, infoY + 34, { size: 18, weight: 700, color: o.tone.ink, max: textW });
    say(context, replay.detail, textX, infoY + 58, { size: 13, color: o.tone.muted, max: textW });
    if (replay.timestamp)
      say(context, replay.timestamp, textX, infoY + 78, { size: 11, color: o.tone.muted, max: textW, alpha: 0.8 });
  };
}
