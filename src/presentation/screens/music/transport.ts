import type { MusicScreenView, ScreenAction, ScreenControl, ScreenRenderContext } from "../contracts";
import { css } from "../../music-palette";
import { drawCover } from "./draw";
import { clock, hovered, roundButton, roundRect, say, type Tone } from "./style";

/**
 * What ▶/■ and ▶▶ do, for the mini-player and the full Now Playing view alike: ■ stops a preview,
 * ▶ previews what plays (or the soundtrack's first song); ▶▶ moves the Radio on, else steps the queue.
 */
export function transportActions(view: MusicScreenView): Readonly<{ play: ScreenAction | null; next: ScreenAction }> {
  const now = view.nowPlaying,
    playing = view.songs.find((song) => song.playing);
  const play: ScreenAction | null = now?.previewing
    ? { type: "music.stopPreview" }
    : playing && view.start
      ? { type: "music.preview", id: playing.id, queue: view.start.queue }
      : view.start
        ? { type: "music.preview", id: view.start.id, queue: view.start.queue }
        : null;
  return { play, next: view.radioNext ? { type: "music.next" } : { type: "music.step", delta: 1 } };
}

/**
 * The mini-player: one floating panel under the page, the same on every page, so moving around
 * MUSIC never moves it. On desktop it is the sheet's footer row and parts around `gap`, where the game's
 * own BACK sits centred as on every page: what plays to its left, the controls to its right. Cover,
 * title over where it plays, ◀◀ ▶/■ ▶▶ over the queue the preview
 * started from, and the loop's position as a line with its time (a position, not a seek bar: the
 * engine loops and does not scrub). While something sounds, a soft ring breathes around ▶/■. On a
 * phone ◀◀ and the time are dropped for width and the position runs along the top edge.
 */
export function drawTransport(
  context: ScreenRenderContext,
  view: MusicScreenView,
  box: Readonly<{ x: number; y: number; w: number; h: number; compact: boolean; gap?: { x: number; w: number } }>,
  tone: Tone,
  enqueue: (control: ScreenControl) => void,
): void {
  const { canvas } = context,
    now = view.nowPlaying;
  const { x, y, w, h } = box,
    radius = box.compact ? 12 : 16,
    split = box.compact ? undefined : box.gap,
    leftEnd = split ? split.x - 14 : x + w,
    rightX = split ? split.x + split.w + 14 : x;
  const panel = (left: number, right: number): void => {
    canvas.save();
    canvas.shadowColor = "rgba(8, 12, 16, 0.18)";
    canvas.shadowBlur = 24;
    canvas.shadowOffsetY = 8;
    roundRect(canvas, left, y, right - left, h, radius);
    canvas.fillStyle = tone.dark ? css(tone.palette.bottom, 0.72) : "rgba(255, 255, 255, 0.9)";
    canvas.fill();
    canvas.shadowColor = "transparent";
    canvas.strokeStyle = tone.dark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,1)";
    canvas.lineWidth = 1;
    canvas.stroke();
    canvas.restore();
  };
  if (split) {
    panel(x, leftEnd);
    panel(rightX, x + w);
  } else panel(x, x + w);

  const pad = box.compact ? 6 : 12,
    cover = h - pad * 2;
  canvas.save();
  roundRect(canvas, x + pad, y + pad, cover, cover, 8);
  canvas.clip();
  drawCover(context, now?.art ?? null, x + pad, y + pad, cover, cover);
  canvas.restore();

  const { play, next } = transportActions(view);

  const r = box.compact ? Math.ceil(context.ui.t.metric.minTarget / 2) : 22,
    small = box.compact ? r : 18,
    gap = box.compact ? 10 : 26;
  // Desktop: the controls open the right panel (or sit a little right of centre), the position line after them.
  const playX = box.compact
      ? x + w - pad - small * 2 - gap - r
      : split
        ? rightX + 18 + small + gap + r
        : x + Math.round(w * 0.56),
    cy = y + h / 2;
  // What plays opens the full Now Playing view: the left panel on a desktop, the text on a phone.
  const openRight = split ? leftEnd : playX - r - 8;
  if (now) {
    if (split && hovered(context, x, y, openRight - x, h)) {
      canvas.save();
      roundRect(canvas, x, y, openRight - x, h, radius);
      canvas.fillStyle = tone.wash;
      canvas.fill();
      canvas.restore();
      say(context, "⌃", openRight - 22, y + h / 2 + 8, { size: 20, color: tone.muted, align: "center" });
    }
    enqueue({
      x,
      y,
      w: openRight - x,
      h,
      label: "Open Now Playing",
      hiddenBox: true,
      action: { type: "music.player", tab: "next" },
    });
  }
  if (!box.compact)
    roundButton(context, enqueue, tone, {
      cx: playX - r - gap,
      cy,
      r: small,
      glyph: "◀◀",
      action: { type: "music.step", delta: -1 },
      enabled: view.canStep,
    });
  // The breathing ring: the player is sounding something.
  if (now && !context.reducedMotion) {
    const breath = 0.5 + 0.5 * Math.sin(context.time * 2.2);
    canvas.save();
    canvas.beginPath();
    canvas.arc(playX, cy, r + 3 + breath * 3, 0, Math.PI * 2);
    canvas.strokeStyle = css(tone.palette.accent, 0.25 + breath * 0.2);
    canvas.lineWidth = 2;
    canvas.stroke();
    canvas.restore();
  }
  roundButton(context, enqueue, tone, {
    cx: playX,
    cy,
    r,
    glyph: now?.previewing ? "■" : "▶",
    action: play,
    solid: true,
  });
  roundButton(context, enqueue, tone, {
    cx: playX + r + gap + small - (box.compact ? 0 : small),
    cy,
    r: small,
    glyph: "▶▶",
    action: next,
    enabled: view.radioNext || view.canStep,
  });

  const progress = now?.progress ?? null,
    seconds = now?.seconds ?? null;
  if (box.compact) {
    if (progress !== null) {
      canvas.save();
      canvas.fillStyle = tone.accent;
      roundRect(canvas, x + radius, y, Math.max(0, (w - radius * 2) * Math.min(1, progress)), 3, 1.5);
      canvas.fill();
      canvas.restore();
    }
  } else {
    const lineX = playX + r + gap + small + 30,
      timeW = 96,
      lineW = x + w - 24 - timeW - lineX;
    if (lineW > 40) {
      canvas.save();
      canvas.fillStyle = tone.line;
      roundRect(canvas, lineX, cy - 1.5, lineW, 3, 1.5);
      canvas.fill();
      if (progress !== null) {
        const at = lineW * Math.min(1, Math.max(0, progress));
        canvas.fillStyle = tone.accent;
        roundRect(canvas, lineX, cy - 1.5, at, 3, 1.5);
        canvas.fill();
        canvas.beginPath();
        canvas.arc(lineX + at, cy, 6, 0, Math.PI * 2);
        canvas.fill();
      }
      canvas.restore();
      const time = progress !== null && seconds ? `${clock(progress * seconds)} / ${clock(seconds)}` : "–:––";
      say(context, time, x + w - 24, cy + 5, { size: 14, color: tone.muted, mono: true, align: "right" });
    }
  }

  const textX = x + pad * 2 + cover,
    textRight = box.compact ? playX - r - 14 : split ? leftEnd - 40 : playX - r - gap - small - 30;
  const where = now
    ? now.previewing
      ? `Preview · ${now.where || "Tear soundtrack"}`
      : now.channel
        ? `Radio · ${now.channel}`
        : now.where || "Plays on the menu"
    : "Press ▶ to start the soundtrack";
  say(context, now ? now.title : "Nothing playing", textX, cy - (box.compact ? 2 : 3), {
    size: box.compact ? context.ui.t.type.label : 17,
    weight: 600,
    color: tone.ink,
    max: textRight - textX,
  });
  say(context, where, textX, cy + (box.compact ? Math.round(context.ui.t.type.micro * 1.15) : 17), {
    size: box.compact ? context.ui.t.type.micro : 13,
    color: tone.muted,
    max: textRight - textX,
  });
}
