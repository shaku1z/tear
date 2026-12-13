import type { MusicPlayerTab, MusicPlayerView, MusicScreenView, ScreenAction, ScreenRenderContext } from "../contracts";
import { css } from "../sheet/palette";
import { drawCover } from "./draw";
import type { SheetMotion } from "../sheet/motion";
import { transportActions } from "./transport";
import {
  drawRaised,
  clock,
  hovered,
  pill,
  playingBars,
  roundButton,
  roundRect,
  say,
  type Enqueue,
  type Tone,
} from "../sheet/style";

type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

/** The three tabs, in order; the header strip (phone) and the segmented control (desktop) both use them. */
export const PLAYER_TABS: readonly (readonly [MusicPlayerTab, string])[] = [
  ["next", "Up Next"],
  ["layers", "Mix & Layers"],
  ["details", "Details"],
];
export const playerTab = (tab: MusicPlayerTab | null): ScreenAction => ({ type: "music.player", tab });

/** Sizes for one density: `fs` scales desktop px; `row` is a list row's height. */
type Scale = Readonly<{ fs: (px: number) => number; row: number; compact: boolean }>;

/** What plays, in the mini-player's words: a preview, a Radio channel, or where the song plays. */
export function nowPlayingLine(view: MusicScreenView): string {
  const now = view.nowPlaying;
  if (!now) return "Press ▶ to start the soundtrack";
  if (now.previewing) return `Preview · ${now.where || "Tear soundtrack"}`;
  return now.channel ? `Radio · ${now.channel}` : now.where || "Plays on the menu";
}

/** A downward chevron drawn as two strokes (the system fonts have no reliable glyph for it). */
function chevron(context: ScreenRenderContext, cx: number, cy: number, half: number, color: string): void {
  const { canvas } = context;
  canvas.save();
  canvas.beginPath();
  canvas.moveTo(cx - half, cy - half / 2);
  canvas.lineTo(cx, cy + half / 2);
  canvas.lineTo(cx + half, cy - half / 2);
  canvas.strokeStyle = color;
  canvas.lineWidth = 2.5;
  canvas.lineCap = "round";
  canvas.lineJoin = "round";
  canvas.stroke();
  canvas.restore();
}

/** The large cover: it settles in with the view, and while something sounds a soft accent glow breathes under it. */
function art(context: ScreenRenderContext, view: MusicScreenView, box: Box, tone: Tone, settle: number): void {
  const { canvas } = context,
    scale = 0.94 + 0.06 * settle,
    w = box.w * scale,
    x = box.x + (box.w - w) / 2,
    y = box.y + (box.h - w) / 2,
    radius = Math.round(box.w * 0.04);
  const breath = view.nowPlaying && !context.reducedMotion ? 0.5 + 0.5 * Math.sin(context.time * 1.4) : 0.5;
  drawRaised(canvas, { x, y, w, h: w }, context.pixelScale, {
    radius,
    fill: css(tone.palette.bottom),
    shadow: tone.palette.accent.join(", "),
    alpha: view.nowPlaying ? 0.28 + breath * 0.14 : 0.16,
    // The breath moves in steps of 4 px, so a slow pulse reuses a few painted layers.
    blur: Math.round((box.w * (0.1 + breath * 0.04)) / 4) * 4,
    offsetY: Math.round(box.w * 0.04),
  });
  canvas.save();
  roundRect(canvas, x, y, w, w, radius);
  canvas.clip();
  drawCover(context, view.nowPlaying?.art ?? null, x, y, w, w);
  canvas.restore();
}

/** Title, where it plays, the loop position (elapsed left, length right) and ◀◀ ▶/■ ▶▶, centred on `x..x+w`. */
function controls(
  context: ScreenRenderContext,
  view: MusicScreenView,
  box: Box,
  tone: Tone,
  enqueue: Enqueue,
  s: Scale,
): void {
  const now = view.nowPlaying,
    { x, y, w } = box;
  const titleSize = s.fs(s.compact ? 22 : 32);
  const sounding = now !== null;
  const barsW = sounding ? Math.round(titleSize * 0.7) : 0;
  if (sounding) playingBars(context, x, y + titleSize * 0.8, Math.round(titleSize * 0.6), tone.accent);
  say(context, now?.title ?? "Nothing playing", x + barsW, y + titleSize * 0.82, {
    size: titleSize,
    weight: 700,
    color: tone.ink,
    max: w - barsW,
  });
  const lineY = y + titleSize + s.fs(24);
  say(context, nowPlayingLine(view), x, lineY, { size: s.fs(16), color: tone.muted, max: w });
  const progress = now?.progress ?? null,
    seconds = now?.seconds ?? null,
    barY = lineY + s.fs(26);
  const { canvas } = context;
  canvas.save();
  canvas.fillStyle = tone.line;
  roundRect(canvas, x, barY, w, 4, 2);
  canvas.fill();
  if (progress !== null) {
    const at = w * Math.min(1, Math.max(0, progress));
    canvas.fillStyle = tone.accent;
    roundRect(canvas, x, barY, at, 4, 2);
    canvas.fill();
    canvas.beginPath();
    canvas.arc(x + at, barY + 2, 6, 0, Math.PI * 2);
    canvas.fill();
  }
  canvas.restore();
  const timeY = barY + s.fs(22);
  say(context, progress !== null && seconds ? clock(progress * seconds) : "–:––", x, timeY, {
    size: s.fs(13),
    color: tone.muted,
  });
  say(context, seconds ? clock(seconds) : "–:––", x + w, timeY, {
    size: s.fs(13),
    color: tone.muted,
    align: "right",
  });
  const { play, next } = transportActions(view),
    r = s.compact ? Math.ceil(context.ui.t.metric.minTarget / 2) + 2 : 32,
    small = s.compact ? Math.ceil(context.ui.t.metric.minTarget / 2) : 24,
    gap = s.compact ? 18 : 40,
    cx = x + w / 2,
    cy = timeY + s.fs(14) + r;
  roundButton(context, enqueue, tone, {
    cx: cx - r - gap - small,
    cy,
    r: small,
    glyph: "◀◀",
    action: { type: "music.step", delta: -1 },
    enabled: view.canStep,
  });
  roundButton(context, enqueue, tone, { cx, cy, r, glyph: now?.previewing ? "■" : "▶", action: play, solid: true });
  roundButton(context, enqueue, tone, {
    cx: cx + r + gap + small,
    cy,
    r: small,
    glyph: "▶▶",
    action: next,
    enabled: view.radioNext || view.canStep,
  });
}

/** The desktop's segmented control: the selected tab's plate slides between the three. */
function tabStrip(
  context: ScreenRenderContext,
  player: MusicPlayerView,
  box: Box,
  tone: Tone,
  motion: SheetMotion,
  enqueue: Enqueue,
): void {
  const { canvas } = context,
    cell = box.w / PLAYER_TABS.length,
    index = Math.max(
      0,
      PLAYER_TABS.findIndex(([tab]) => tab === player.tab),
    ),
    at = motion.toward(context, "player:tab", index);
  canvas.save();
  roundRect(canvas, box.x, box.y, box.w, box.h, box.h / 2);
  canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.6)";
  canvas.fill();
  roundRect(canvas, box.x + 4 + at * cell, box.y + 4, cell - 8, box.h - 8, (box.h - 8) / 2);
  canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.2)" : css(tone.palette.accent, 0.2);
  canvas.fill();
  canvas.restore();
  PLAYER_TABS.forEach(([tab, label], cellIndex) => {
    const x = box.x + cellIndex * cell,
      selected = tab === player.tab;
    say(context, label, x + cell / 2, box.y + box.h / 2 + 6, {
      size: 16,
      weight: selected ? 700 : 500,
      color: selected ? tone.ink : tone.muted,
      align: "center",
    });
    enqueue({ x, y: box.y, w: cell, h: box.h, label, hiddenBox: true, selected, action: playerTab(tab) });
  });
}

/** Up Next: the songs to come, each one press away; what does not fit is counted. */
function upNext(
  context: ScreenRenderContext,
  view: MusicScreenView,
  box: Box,
  tone: Tone,
  enqueue: Enqueue,
  s: Scale,
): number {
  const player = view.player;
  if (!player) return 0;
  say(context, "Up Next", box.x, box.y + s.fs(26), { size: s.fs(26), weight: 700, color: tone.ink });
  if (player.upNextFrom)
    say(context, player.upNextFrom.toUpperCase(), box.x + box.w, box.y + s.fs(24), {
      size: s.fs(12),
      color: tone.muted,
      track: 2,
      align: "right",
      max: box.w / 2,
    });
  const top = box.y + s.fs(26) + s.fs(18);
  if (player.upNext.length === 0) {
    say(context, "Nothing queued.", box.x, top + s.fs(24), { size: s.fs(17), weight: 600, color: tone.ink });
    say(context, "Play a stage, a playlist or a Radio channel and what comes next shows here.", box.x, top + s.fs(48), {
      size: s.fs(15),
      color: tone.muted,
      max: box.w,
    });
    return top + s.fs(60) - box.y;
  }
  const fits = Math.max(1, Math.floor((box.y + box.h - top) / s.row)),
    shown = player.upNext.length > fits ? fits - 1 : player.upNext.length,
    current = view.songs.find((song) => song.playing)?.id;
  const queue = [...(current ? [current] : []), ...player.upNext.map((song) => song.id)];
  player.upNext.slice(0, shown).forEach((song, index) => {
    const y = top + index * s.row,
      h = s.row - 4,
      cover = h - 12,
      over = hovered(context, box.x, y, box.w, h);
    if (over) {
      context.canvas.save();
      roundRect(context.canvas, box.x - 10, y, box.w + 20, h, 10);
      context.canvas.fillStyle = tone.wash;
      context.canvas.fill();
      context.canvas.restore();
    }
    context.canvas.save();
    roundRect(context.canvas, box.x, y + 6, cover, cover, 6);
    context.canvas.clip();
    drawCover(context, song.art, box.x, y + 6, cover, cover);
    context.canvas.restore();
    const textX = box.x + cover + 14,
      timeW = song.seconds === null ? 0 : 60;
    say(context, song.title, textX, song.where ? y + h / 2 - 2 : y + h / 2 + s.fs(6), {
      size: s.fs(17),
      weight: 600,
      color: tone.ink,
      max: box.w - cover - 14 - timeW,
    });
    say(context, song.where, textX, y + h / 2 + s.fs(17), {
      size: s.fs(13),
      color: tone.muted,
      max: box.w - cover - 14,
    });
    if (song.seconds !== null)
      say(context, clock(song.seconds), box.x + box.w, y + h / 2 + 5, {
        size: s.fs(13),
        color: tone.muted,
        align: "right",
      });
    enqueue({
      x: box.x,
      y,
      w: box.w,
      h,
      label: song.title,
      hiddenBox: true,
      action: { type: "music.preview", id: song.id, queue },
    });
  });
  const rest = player.upNext.length - shown;
  if (rest > 0)
    say(context, `+ ${String(rest)} more`, box.x, top + shown * s.row + s.row / 2 + 5, {
      size: s.fs(14),
      color: tone.muted,
    });
  return top + (shown + (rest > 0 ? 1 : 0)) * s.row - box.y;
}

/** Mix & Layers: soundtrack behavior, the engine's tier now, and the cue's layers at it. */
function layers(
  context: ScreenRenderContext,
  player: MusicPlayerView,
  box: Box,
  tone: Tone,
  motion: SheetMotion,
  enqueue: Enqueue,
  s: Scale,
): number {
  const { canvas } = context;
  let y = box.y + s.fs(24);
  say(context, "Soundtrack behavior", box.x, y, { size: s.fs(24), weight: 700, color: tone.ink });
  y += s.fs(16);
  const pillH = s.compact ? context.ui.t.metric.minTarget : 40;
  let x = box.x;
  for (const behavior of player.behaviors) {
    x +=
      pill(context, enqueue, tone, {
        x,
        y,
        h: pillH,
        label: behavior.label,
        action: { type: "music.behavior", value: behavior.value },
        kind: behavior.selected ? "solid" : "outline",
        size: s.fs(15),
      }) + 10;
  }
  y += pillH + s.fs(22);
  const chosen = player.behaviors.find((behavior) => behavior.selected);
  say(context, chosen?.note ?? "", box.x, y, { size: s.fs(12), color: tone.muted, track: 2, max: box.w });
  y += s.fs(36);
  if (!player.tier) {
    say(context, "This song plays as one recording here: it has no layers to mix.", box.x, y, {
      size: s.fs(15),
      color: tone.muted,
      max: box.w,
    });
    return y + s.fs(12) - box.y;
  }
  say(context, "Intensity now", box.x, y, { size: s.fs(19), weight: 700, color: tone.ink });
  y += s.fs(14);
  const tiers = player.tier.names.length,
    gap = 8,
    cell = (box.w - gap * (tiers - 1)) / tiers,
    reach = motion.toward(context, "player:tier", player.tier.index);
  player.tier.names.forEach((name, index) => {
    const cx = box.x + index * (cell + gap),
      fill = Math.max(0, Math.min(1, reach - index + 1));
    canvas.save();
    roundRect(canvas, cx, y, cell, 8, 4);
    canvas.fillStyle = tone.line;
    canvas.fill();
    if (fill > 0) {
      const here = index === player.tier?.index;
      // The tier sounding now glows softly, breathing; the ones under it are lit but quieter.
      if (here && !context.reducedMotion)
        drawRaised(canvas, { x: cx, y, w: cell * fill, h: 8 }, context.pixelScale, {
          radius: 4,
          fill: css(tone.palette.accent),
          shadow: tone.palette.accent.join(", "),
          alpha: 0.5 + 0.3 * Math.sin(context.time * 2),
          blur: 12,
          offsetY: 0,
        });
      else {
        roundRect(canvas, cx, y, cell * fill, 8, 4);
        canvas.fillStyle = css(tone.palette.accent, here ? 1 : 0.55);
        canvas.fill();
      }
    }
    canvas.restore();
    const here = index === player.tier?.index;
    say(context, name, cx, y + s.fs(28), {
      size: s.fs(13),
      weight: here ? 700 : 500,
      color: here ? tone.ink : tone.muted,
      max: cell,
    });
  });
  say(context, "IN A RUN THE FIGHT SETS THE TIER · MENUS ASK FOR THE WHOLE ARRANGEMENT", box.x, y + s.fs(50), {
    size: s.fs(11),
    color: tone.muted,
    track: 1,
    max: box.w,
  });
  y += s.fs(50) + s.fs(36);
  say(context, "Layers", box.x, y, { size: s.fs(19), weight: 700, color: tone.ink });
  say(context, "LEVEL AT THIS TIER", box.x + box.w, y - 2, {
    size: s.fs(11),
    color: tone.muted,
    track: 2,
    align: "right",
  });
  y += s.fs(12);
  const rowH = s.compact ? s.fs(34) : 36,
    nameW = Math.round(box.w * 0.34),
    valueW = 80,
    barX = box.x + nameW,
    barW = box.w - nameW - valueW - 12;
  for (const layer of player.layers) {
    if (y + rowH > box.y + box.h - s.fs(30)) break;
    const mid = y + rowH / 2;
    say(context, layer.role, box.x, mid + 2, { size: s.fs(16), weight: 600, color: tone.ink, max: nameW * 0.45 });
    say(context, layer.holds, box.x + nameW * 0.45, mid + 2, { size: s.fs(13), color: tone.muted, max: nameW * 0.5 });
    // −30 dB and below draw empty, 0 dB full: the cue's planned balance, not a signal meter.
    const level = layer.db === null ? 0 : Math.max(0.04, Math.min(1, (layer.db + 30) / 30));
    const shown = motion.toward(context, `player:layer:${layer.role}`, level);
    canvas.save();
    roundRect(canvas, barX, mid - 4, barW, 6, 3);
    canvas.fillStyle = tone.line;
    canvas.fill();
    if (shown > 0.005) {
      roundRect(canvas, barX, mid - 4, barW * shown, 6, 3);
      canvas.fillStyle = tone.accent;
      canvas.fill();
    }
    canvas.restore();
    say(context, layer.db === null ? "Silent" : `${layer.db.toFixed(1)} dB`, box.x + box.w, mid + 2, {
      size: s.fs(13),
      color: layer.db === null ? tone.muted : tone.ink,
      align: "right",
    });
    y += rowH;
  }
  y += s.fs(22);
  say(context, "The cue's own mix at this tier, as the engine plays it.", box.x, y, {
    size: s.fs(12),
    color: tone.muted,
    max: box.w,
  });
  return y + s.fs(8) - box.y;
}

/** Details: the catalog's facts for the song, two to a row. */
function details(context: ScreenRenderContext, player: MusicPlayerView, box: Box, tone: Tone, s: Scale): number {
  say(context, "Details", box.x, box.y + s.fs(26), { size: s.fs(26), weight: 700, color: tone.ink });
  if (player.details.length === 0) {
    say(context, "Nothing is playing.", box.x, box.y + s.fs(70), { size: s.fs(16), color: tone.muted });
    return s.fs(80);
  }
  const columns = 2,
    cell = box.w / columns,
    rowH = s.fs(66),
    top = box.y + s.fs(26) + s.fs(30);
  player.details.forEach((fact, index) => {
    const x = box.x + (index % columns) * cell,
      y = top + Math.floor(index / columns) * rowH;
    if (y + rowH > box.y + box.h + 4) return;
    say(context, fact.label.toUpperCase(), x, y + s.fs(14), {
      size: s.fs(11),
      color: tone.muted,
      track: 2,
    });
    say(context, fact.value, x, y + s.fs(40), { size: s.fs(17), weight: 600, color: tone.ink, max: cell - 20 });
  });
  return top + Math.ceil(player.details.length / columns) * rowH - box.y;
}

/** The tab's own content in `box`; returns the height it took (a phone's scroll measures by it). */
export function drawPlayerTab(
  context: ScreenRenderContext,
  view: MusicScreenView,
  box: Box,
  tone: Tone,
  motion: SheetMotion,
  enqueue: Enqueue,
  s: Scale,
): number {
  const player = view.player;
  if (!player) return 0;
  if (player.tab === "layers") return layers(context, player, box, tone, motion, enqueue, s);
  if (player.tab === "details") return details(context, player, box, tone, s);
  return upNext(context, view, box, tone, enqueue, s);
}

/**
 * The full Now Playing view on a desktop, in the sheet above its footer row: ⌄ to close at the top
 * left, the large cover with the title, position and controls under it on the left, and the tabs on
 * a panel to the right. The surface takes the playing cover's colours (set by the caller).
 */
export function drawNowPlaying(
  context: ScreenRenderContext,
  view: MusicScreenView,
  box: Box,
  tone: Tone,
  motion: SheetMotion,
  enqueue: Enqueue,
  settle: number,
): void {
  const player = view.player;
  if (!player) return;
  const headY = box.y + 48;
  roundButton(context, enqueue, tone, {
    cx: box.x + 52,
    cy: headY,
    r: 20,
    glyph: "",
    action: playerTab(null),
    label: "Close Now Playing",
  });
  chevron(context, box.x + 52, headY, 8, tone.ink);
  say(context, "NOW PLAYING", box.x + box.w / 2, headY + 5, {
    size: 13,
    weight: 700,
    color: tone.muted,
    track: 3,
    align: "center",
  });
  const top = box.y + 96,
    height = box.y + box.h - 12 - top,
    size = Math.max(200, Math.min(380, height - 196)),
    left = box.x + 84;
  art(context, view, { x: left, y: top, w: size, h: size }, tone, settle);
  const s: Scale = { fs: (px) => px, row: 62, compact: false };
  controls(context, view, { x: left, y: top + size + 28, w: size, h: 0 }, tone, enqueue, s);
  const panelX = left + size + 64,
    panel = { x: panelX, y: top, w: box.x + box.w - 64 - panelX, h: height };
  const { canvas } = context;
  canvas.save();
  roundRect(canvas, panel.x, panel.y, panel.w, panel.h, 20);
  canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.5)";
  canvas.fill();
  canvas.strokeStyle = tone.dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.9)";
  canvas.lineWidth = 1;
  canvas.stroke();
  canvas.restore();
  tabStrip(context, player, { x: panel.x + 20, y: panel.y + 20, w: panel.w - 40, h: 46 }, tone, motion, enqueue);
  // The tab's content rises a little as it changes, like a page.
  const content = { x: panel.x + 32, y: panel.y + 92, w: panel.w - 64, h: panel.h - 92 - 24 };
  canvas.save();
  canvas.globalAlpha = 0.3 + 0.7 * settle;
  drawPlayerTab(context, view, content, tone, motion, enqueue, s);
  canvas.restore();
}

/** How tall the phone's top row (cover beside title, position and controls) is at these sizes */
function heroHeight(context: ScreenRenderContext, s: Scale): number {
  const r = Math.ceil(context.ui.t.metric.minTarget / 2) + 2;
  return s.fs(22) + s.fs(24) + s.fs(26) + s.fs(22) + s.fs(14) + r * 2;
}

/**
 * The phone's Now Playing body as scroll blocks under the header (whose chip strip holds the tabs): the
 * cover with the title and controls beside it, then the tab's content. Each tab reports the height it
 * drew; `heights` keeps it for the next frame's measure (the first frame of a tab uses the body height).
 */
export function compactNowPlayingBlocks(
  context: ScreenRenderContext,
  view: MusicScreenView,
  width: number,
  left: number,
  tone: Tone,
  motion: SheetMotion,
  enqueue: Enqueue,
  fs: (px: number) => number,
  heights: Map<string, number>,
): readonly Readonly<{ height: number; draw(y: number): void }>[] {
  const t = context.ui.t,
    s: Scale = { fs, row: Math.max(t.metric.minTarget + 8, fs(56)), compact: true },
    hero = heroHeight(context, s),
    tab = view.player?.tab ?? "next";
  return [
    {
      height: hero,
      draw(y) {
        art(context, view, { x: left, y, w: hero, h: hero }, tone, 1);
        const side = left + hero + t.space.md;
        controls(context, view, { x: side, y, w: left + width - side, h: hero }, tone, enqueue, s);
      },
    },
    {
      height: heights.get(tab) ?? hero,
      draw(y) {
        const used = drawPlayerTab(context, view, { x: left, y, w: width, h: 100_000 }, tone, motion, enqueue, s);
        heights.set(tab, Math.max(1, Math.ceil(used)));
      },
    },
  ];
}
