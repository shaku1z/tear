import type {
  MusicCollectionView,
  MusicCoverView,
  MusicFeatureView,
  MusicScreenView,
  MusicShelfView,
  MusicSongView,
  ScreenAction,
  ScreenRenderContext,
} from "../contracts";
import type { ScrollBlock, ScrollView } from "../compact-page";
import { coverPalette } from "../../music-palette";
import { drawRoundCover } from "./draw";
import type { MusicMotion } from "./motion";
import { clock, hovered, pill, playingBars, roundRect, say, toneOf, type Tone, into } from "./style";

/** Sizes one density hands the pages: the column, the tile/row measures, the palette and the motion. */
export interface MusicMetrics {
  readonly x: number;
  readonly w: number;
  readonly compact: boolean;
  /** Largest and smallest square tile; tiles wrap into rows rather than scroll sideways. */
  readonly tileMax: number;
  readonly tileMin: number;
  readonly rowH: number;
  readonly cover: number;
  readonly columns: number;
  readonly rowsDeep: number;
  readonly gap: number;
  readonly tone: Tone;
  readonly motion: MusicMotion;
  /** How much larger than the desktop this density draws (1 on a desktop; type and touch targets grow on a phone). */
  readonly k: number;
  /** A text size given in desktop px, at this density and never under the legibility floor. */
  readonly fs: (px: number) => number;
}

/** The metrics' type scale from the live tokens: `k` follows the micro role, which density raises on a phone. */
export function musicType(context: ScreenRenderContext): Pick<MusicMetrics, "k" | "fs"> {
  const floor = context.ui.t.type.micro,
    k = floor / 13;
  return { k, fs: (px) => Math.max(floor, Math.round(px * k)) };
}

export const openCollection = (id: string): ScreenAction => ({
  type: "navigate",
  to: "music",
  tab: `collection:${id}`,
});

/** Preview a song with the songs it was listed among as the queue; a second press stops it. */
export const playSong = (song: MusicSongView, queue: readonly MusicSongView[]): ScreenAction =>
  song.previewing
    ? { type: "music.stopPreview" }
    : {
        type: "music.preview",
        id: song.id,
        queue: queue.filter((entry) => entry.unlockHint === undefined).map((entry) => entry.id),
      };

export const songCount = (count: number): string => `${String(count)} ${count === 1 ? "song" : "songs"}`;

/** "5 songs", or "3 of 5 songs" while some are still to be found ("3 of 5" when `short`, for a tile). */
export function songTally(songs: readonly MusicSongView[], short = false): string {
  const found = songs.filter((song) => song.unlockHint === undefined).length;
  if (found === songs.length) return songCount(songs.length);
  return short ? `${String(found)} of ${String(songs.length)}` : `${String(found)} of ${songCount(songs.length)}`;
}

/** A Music page's own tab: "collection:<id>" pages are opened with `openCollection`, the rest by name. */
export const musicPage = (tab: string): ScreenAction => ({ type: "navigate", to: "music", tab });

/** The locked cover: paper grey with the lock glyph, the same at every size. */
const LOCKED_COVER: MusicCoverView = { hues: [], glyph: "⚿", locked: true };

/**
 * One song row: its number (three moving bars while it sounds), a rounded cover, title over where it
 * plays and, with `time`, its loop length at the right. The whole row is the target; the pointer lays
 * a soft wash over it. A locked song keeps its place: number, the locked cover and what finds it.
 */
export function songRow(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: ScrollView,
  song: MusicSongView,
  queue: readonly MusicSongView[],
  box: Readonly<{ x: number; y: number; w: number; h: number; cover: number; number?: number; time?: boolean }>,
): void {
  const { canvas } = context,
    { tone } = m,
    lit = song.previewing || song.playing,
    locked = song.unlockHint !== undefined;
  const over = !locked && hovered(context, box.x, box.y, box.w, box.h),
    lift = m.motion.lift(context, `row:${song.id}:${String(Math.round(box.x))}`, over);
  if (lit || lift > 0.01) {
    canvas.save();
    canvas.globalAlpha = lit ? 1 : lift;
    roundRect(canvas, box.x - 8, box.y + 2, box.w + 16, box.h - 4, 10);
    canvas.fillStyle = tone.wash;
    canvas.fill();
    canvas.restore();
  }
  let x = box.x;
  const middle = box.y + box.h / 2,
    small = m.fs(m.compact ? 12 : 14);
  if (box.number !== undefined) {
    if (lit) playingBars(context, x + 4, middle + Math.round(7 * m.k), 14, tone.accent);
    else
      say(context, String(box.number), x + 20, middle + Math.round(5 * m.k), {
        size: small,
        color: tone.muted,
        align: "right",
        mono: true,
      });
    x += Math.round(34 * m.k);
  }
  const coverBox = { x, y: box.y + (box.h - box.cover) / 2, w: box.cover, h: box.cover };
  drawRoundCover(context, locked ? LOCKED_COVER : song.art, coverBox, 6);
  const textX = x + box.cover + Math.round(14 * m.k),
    right = box.x + box.w;
  if (locked) {
    say(context, song.unlockHint, textX, middle + Math.round(5 * m.k), {
      size: small + 1,
      color: tone.muted,
      max: right - textX,
    });
    return;
  }
  const timeW = box.time && song.seconds ? 64 : 0;
  if (timeW > 0 && song.seconds)
    say(context, clock(song.seconds), right - 4, middle + Math.round(5 * m.k), {
      size: small,
      color: tone.muted,
      align: "right",
      mono: true,
    });
  const textW = right - timeW - 16 - textX,
    size = m.fs(m.compact ? 15 : 17);
  say(context, song.title, textX, song.where ? middle - Math.round(3 * m.k) : middle + Math.round(6 * m.k), {
    size,
    weight: 600,
    color: lit ? tone.accent : tone.ink,
    max: textW,
  });
  if (song.where)
    say(context, song.where, textX, middle + Math.round(16 * m.k), { size: small, color: tone.muted, max: textW });
  view.enqueue({ x: box.x, y: box.y, w: box.w, h: box.h, label: "", hiddenBox: true, action: playSong(song, queue) });
}

/**
 * A shelf heading, the one size every Music shelf uses; with `open` a "See all ›" link at its right end
 * goes there.
 */
export function heading(context: ScreenRenderContext, m: MusicMetrics, text: string, open?: ScreenAction): ScrollBlock {
  // A heading with a link is at least one touch target tall, so the link is one too.
  const size = m.fs(m.compact ? 20 : 26),
    linkH = m.compact ? context.ui.t.metric.minTarget : size + 4,
    height = Math.max(size + (m.compact ? Math.round(18 * m.k) : 24), open ? linkH : 0);
  return {
    height,
    draw: (y, view) => {
      say(context, text, m.x, y + height - 10, { size, weight: 700, color: m.tone.ink, max: m.w - 120 });
      if (!open) return;
      pill(context, into(view), m.tone, {
        x: m.x + m.w,
        y: y + height - linkH,
        h: linkH,
        label: "See all ›",
        action: open,
        kind: "quiet",
        size: m.fs(16),
        align: "right",
      });
    },
  };
}

/** A page's own title (desktop): the page name large, a small tracked note at the right. */
export function pageTitle(context: ScreenRenderContext, m: MusicMetrics, title: string, note = ""): ScrollBlock[] {
  if (m.compact) return [];
  return [
    {
      height: 72,
      draw: (y) => {
        say(context, title, m.x, y + 52, { size: m.fs(50), weight: 800, color: m.tone.ink, max: m.w * 0.62 });
        if (note)
          say(context, note.toUpperCase(), m.x + m.w, y + 46, {
            size: m.fs(13),
            weight: 700,
            color: m.tone.muted,
            mono: true,
            track: 2,
            align: "right",
          });
      },
    },
  ];
}

/**
 * Home's featured cards, side by side (stacked on a phone): the painting fills each card and drifts
 * slowly; a dark fall-off under the text; the kicker, the title, a line, and ▶ Play or ▶ Listen. The
 * card itself opens the collection (or the Radio). Under the pointer it lifts and the art leans in.
 */
function features(context: ScreenRenderContext, m: MusicMetrics, list: readonly MusicFeatureView[]): ScrollBlock[] {
  const cardH = m.compact ? Math.round(150 * m.k) : 222,
    gap = m.compact ? m.gap : 20;
  const widths = m.compact || list.length < 2 ? list.map(() => m.w) : [(m.w - gap) * 0.587, (m.w - gap) * 0.413];
  const card = (feature: MusicFeatureView, x: number, y: number, w: number, view: ScrollView): void => {
    const { canvas } = context;
    const cover = feature.kind === "collection" ? feature.collection.cover : feature.channel.cover;
    const over = hovered(context, x, y, w, cardH),
      lift = m.motion.lift(context, `feature:${feature.kind}`, over);
    const top = y - lift * 4,
      drift = context.reducedMotion ? 0 : Math.sin(context.time * 0.05 + (feature.kind === "channel" ? 2 : 0)) * 0.02;
    canvas.save();
    canvas.shadowColor = "rgba(8, 12, 16, 0.28)";
    canvas.shadowBlur = 16 + lift * 18;
    canvas.shadowOffsetY = 6 + lift * 8;
    roundRect(canvas, x, top, w, cardH, 16);
    canvas.fillStyle = "#1c2326";
    canvas.fill();
    canvas.restore();
    drawRoundCover(context, cover, { x, y: top, w, h: cardH }, 16, 1.08 + lift * 0.04, drift);
    canvas.save();
    roundRect(canvas, x, top, w, cardH, 16);
    const fall = canvas.createLinearGradient(0, top, 0, top + cardH);
    fall.addColorStop(0, "rgba(10, 14, 18, 0.18)");
    fall.addColorStop(0.45, "rgba(10, 14, 18, 0.1)");
    fall.addColorStop(1, "rgba(10, 14, 18, 0.78)");
    canvas.fillStyle = fall;
    canvas.fill();
    canvas.restore();
    const pad = m.compact ? Math.round(18 * m.k) : 26,
      white = "rgba(255, 255, 255, 0.96)";
    say(context, feature.kicker.toUpperCase(), x + pad, top + pad + 10, {
      size: m.fs(12),
      weight: 700,
      color: "rgba(255,255,255,0.86)",
      mono: true,
      track: 2,
    });
    const title = feature.kind === "collection" ? feature.collection.title : feature.channel.name;
    const line = feature.kind === "collection" ? feature.line : feature.channel.description;
    const pillH = m.compact ? context.ui.t.metric.minTarget : 38,
      pillY = top + cardH - pad - pillH;
    const titleSize = m.fs(m.compact ? 26 : w > 600 ? 44 : 38);
    say(
      context,
      title,
      x + pad,
      pillY - (line ? m.fs(m.compact ? 13 : 16) + Math.round(22 * m.k) : Math.round(14 * m.k)),
      {
        size: titleSize,
        weight: 800,
        color: white,
        max: w - pad * 2,
      },
    );
    if (line)
      say(context, line, x + pad, pillY - Math.round(12 * m.k), {
        size: m.fs(m.compact ? 13 : 16),
        color: "rgba(255,255,255,0.82)",
        max: w - pad * 2,
      });
    const songs = feature.kind === "collection" ? feature.collection.songs : [];
    const first = songs.find((song) => song.unlockHint === undefined);
    const sounding = songs.some((song) => song.previewing);
    const queue = feature.kind === "channel" ? feature.channel.queue : [];
    const action: ScreenAction | null =
      feature.kind === "collection"
        ? sounding
          ? { type: "music.stopPreview" }
          : first
            ? playSong(first, songs)
            : null
        : queue[0]
          ? { type: "music.preview", id: queue[0], queue }
          : null;
    const label = sounding ? "■  Stop" : feature.kind === "collection" ? "▶  Play" : "▶  Listen";
    const pillW = pill(context, into(view), toneOf(coverPalette(cover)), {
      x: x + pad,
      y: pillY,
      h: pillH,
      label,
      action,
      kind: "solid",
      size: m.fs(16),
    });
    const open = feature.kind === "collection" ? openCollection(feature.collection.id) : musicPage("radio");
    // The card opens its page everywhere but the pill's line, so the two never overlap.
    view.enqueue({ x, y, w, h: pillY - y - 6, label: "", hiddenBox: true, action: open });
    const restX = x + pad + pillW + 8;
    view.enqueue({
      x: restX,
      y: pillY - 6,
      w: x + w - restX,
      h: y + cardH - pillY + 6,
      label: "",
      hiddenBox: true,
      action: open,
    });
  };
  if (m.compact || list.length < 2)
    return list.map((feature) => ({
      height: cardH + gap,
      draw: (y, view) => {
        card(feature, m.x, y, m.w, view);
      },
    }));
  return [
    {
      height: cardH + 14,
      draw: (y, view) => {
        let x = m.x;
        list.forEach((feature, index) => {
          const w = widths[index] ?? 0;
          card(feature, x, y, w, view);
          x += w + gap;
        });
      },
    },
  ];
}

/** One tile: rounded art (`aspect` = height / width) that lifts under the pointer, title, then a small line. */
function tile(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: ScrollView,
  entry: MusicCollectionView,
  box: Readonly<{ x: number; y: number; w: number; artH: number; h: number }>,
): void {
  const { canvas } = context,
    over = hovered(context, box.x, box.y, box.w, box.h),
    lift = m.motion.lift(context, `tile:${entry.id}`, over),
    top = box.y - lift * 4;
  canvas.save();
  canvas.shadowColor = `rgba(8, 12, 16, ${String(0.12 + lift * 0.16)})`;
  canvas.shadowBlur = 8 + lift * 14;
  canvas.shadowOffsetY = 3 + lift * 6;
  roundRect(canvas, box.x, top, box.w, box.artH, 12);
  canvas.fillStyle = "#1c2326";
  canvas.fill();
  canvas.restore();
  drawRoundCover(context, entry.cover, { x: box.x, y: top, w: box.w, h: box.artH }, 12, 1 + lift * 0.05);
  const titleY = box.y + box.artH + (m.compact ? Math.round(20 * m.k) : 24);
  say(context, entry.title, box.x, titleY, {
    size: m.fs(m.compact ? 14 : 17),
    weight: 600,
    color: m.tone.ink,
    max: box.w,
  });
  const line = m.compact ? songTally(entry.songs, true) : `${entry.kicker} · ${songTally(entry.songs, true)}`;
  say(context, line, box.x, titleY + (m.compact ? Math.round(17 * m.k) : 21), {
    size: m.fs(m.compact ? 12 : 14),
    color: m.tone.muted,
    max: box.w,
  });
  view.enqueue({
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    label: "",
    hiddenBox: true,
    action: openCollection(entry.id),
  });
}

/** Square tiles wrapped into balanced rows (playlists, and the stages on a phone). */
export function tiles(
  context: ScreenRenderContext,
  m: MusicMetrics,
  collections: readonly MusicCollectionView[],
): ScrollBlock[] {
  const fits = Math.max(1, Math.min(collections.length, Math.floor((m.w + m.gap) / (m.tileMin + m.gap))));
  // Balanced rows: six stages that do not fit one row become two rows of three, not five and one.
  const perRow = Math.ceil(collections.length / Math.ceil(collections.length / fits));
  const size = Math.floor(Math.min(m.tileMax, (m.w - m.gap * (perRow - 1)) / perRow));
  return rowsOf(context, m, collections, perRow, size, size);
}

/** The stages as landscape cards, four to a row (desktop). */
function stageCards(context: ScreenRenderContext, m: MusicMetrics, stages: readonly MusicCollectionView[]) {
  if (m.compact) return tiles(context, m, stages);
  const perRow = 4,
    w = Math.floor((m.w - m.gap * (perRow - 1)) / perRow);
  return rowsOf(context, m, stages, perRow, w, Math.round(w * 0.62));
}

function rowsOf(
  context: ScreenRenderContext,
  m: MusicMetrics,
  collections: readonly MusicCollectionView[],
  perRow: number,
  w: number,
  artH: number,
): ScrollBlock[] {
  const h = artH + (m.compact ? Math.round(50 * m.k) : 54),
    blocks: ScrollBlock[] = [];
  for (let start = 0; start < collections.length; start += perRow) {
    const row = collections.slice(start, start + perRow);
    blocks.push({
      height: h + 8,
      draw: (y, view) => {
        row.forEach((entry, index) => {
          tile(context, m, view, entry, { x: m.x + index * (w + m.gap), y, w, artH, h });
        });
      },
    });
  }
  return blocks;
}

/** Small song rows in `columns` columns, `rowsDeep` deep. */
function rows(context: ScreenRenderContext, m: MusicMetrics, songs: readonly MusicSongView[]): ScrollBlock[] {
  const shown = songs.slice(0, m.columns * m.rowsDeep);
  const columnW = (m.w - m.gap * 2 * (m.columns - 1)) / m.columns;
  const blocks: ScrollBlock[] = [];
  for (let start = 0; start < shown.length; start += m.columns) {
    const line = shown.slice(start, start + m.columns);
    blocks.push({
      height: m.rowH,
      draw: (y, view) => {
        line.forEach((song, index) => {
          const x = m.x + index * (columnW + m.gap * 2);
          songRow(context, m, view, song, songs, { x, y, w: columnW, h: m.rowH, cover: m.cover - 6 });
        });
      },
    });
  }
  return blocks;
}

/** Home's last row: the whole soundtrack, opening its page. */
function soundtrackRow(context: ScreenRenderContext, m: MusicMetrics, all: MusicCollectionView): ScrollBlock {
  const cover = m.compact ? Math.round(48 * m.k) : 60,
    height = cover + Math.round(24 * m.k);
  return {
    height: height + 12,
    draw: (y, view) => {
      const { canvas } = context,
        top = y,
        over = hovered(context, m.x, top, m.w, height),
        lift = m.motion.lift(context, "soundtrack", over);
      canvas.save();
      roundRect(canvas, m.x, top, m.w, height, 14);
      canvas.fillStyle = m.tone.wash;
      canvas.globalAlpha = 0.7 + lift * 0.3;
      canvas.fill();
      canvas.restore();
      drawRoundCover(context, all.cover, { x: m.x + 12, y: top + 12, w: cover, h: cover }, 8);
      const textX = m.x + 28 + cover,
        minutes = Math.round(all.seconds / 60);
      say(context, "The whole soundtrack", textX, top + height / 2 - Math.round(2 * m.k), {
        size: m.fs(18),
        weight: 700,
        color: m.tone.ink,
        max: m.w - 120,
      });
      const note = `${all.title} · ${songTally(all.songs)}${minutes > 0 ? ` · ${String(minutes)} min` : ""}`;
      say(context, note, textX, top + height / 2 + Math.round(18 * m.k), {
        size: m.fs(14),
        color: m.tone.muted,
        max: m.w - 120,
      });
      say(context, "›", m.x + m.w - 20 + lift * 4, top + height / 2 + Math.round(10 * m.k), {
        size: m.fs(30),
        color: m.tone.muted,
        align: "right",
      });
      view.enqueue({ x: m.x, y: top, w: m.w, h: height, label: "", hiddenBox: true, action: openCollection(all.id) });
    },
  };
}

/** Home: its title, the featured cards, the stages, playlists and song shelves, then the whole soundtrack. */
export function homeBlocks(context: ScreenRenderContext, m: MusicMetrics, view: MusicScreenView): ScrollBlock[] {
  const found = view.songs.filter((song) => song.unlockHint === undefined).length;
  const note = view.songs.length > 0 ? `${String(found)} of ${songCount(view.songs.length)} found` : "";
  const blocks: ScrollBlock[] = [...pageTitle(context, m, "Home", note)];
  const shelf = (entry: MusicShelfView): void => {
    if (entry.layout === "features") {
      blocks.push(...features(context, m, entry.features));
      return;
    }
    if (entry.layout === "tiles") {
      const open = entry.open === undefined ? undefined : musicPage(entry.open);
      blocks.push(heading(context, m, entry.heading, open));
      blocks.push(
        ...(entry.open === undefined
          ? stageCards(context, m, entry.collections)
          : tiles(context, m, entry.collections)),
      );
      return;
    }
    blocks.push(heading(context, m, entry.heading, openCollection(entry.open)), ...rows(context, m, entry.songs));
  };
  view.shelves.forEach(shelf);
  if (view.soundtrack) blocks.push(soundtrackRow(context, m, view.soundtrack));
  if (view.loading)
    blocks.push({
      height: 40,
      draw: (y) => {
        say(context, "Loading the songs…", m.x, y + 24, { size: m.fs(16), color: m.tone.muted });
      },
    });
  return blocks;
}
