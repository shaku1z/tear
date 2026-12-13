import type {
  MusicChannelView,
  MusicCollectionView,
  MusicSongView,
  ScreenAction,
  ScreenRenderContext,
  SettingRowView,
} from "../contracts";
import type { ScrollBlock, ScrollView } from "../compact-page";
import { drawCover, highlight, textWidth, twoLines } from "./draw";
import { heading, playSong, songCount, songRow, songTally, type MusicMetrics } from "./shelf";

/** A small secondary button beside PLAY on a collection's page (a playlist's Rename, for example). */
export type CollectionTool = Readonly<{ label: string; action: ScreenAction; confirm?: boolean }>;
/** A compact control at the right end of one track row (a playlist's ↑ ↓ ×). */
export type RowControl = Readonly<{ label: string; action: ScreenAction; enabled: boolean }>;

export interface CollectionExtras {
  readonly tools?: readonly CollectionTool[];
  readonly rowControls?: (song: MusicSongView, index: number) => readonly RowControl[];
}

/** Square chips at a row's right end, centred on the row; returns the width they take. */
export function rowChips(
  context: ScreenRenderContext,
  view: ScrollView,
  controls: readonly RowControl[],
  right: number,
  y: number,
  rowH: number,
): number {
  const t = context.ui.t,
    size = Math.min(t.metric.minTarget, rowH - t.space.sm),
    gap = t.space.xs;
  const width = controls.length * size + Math.max(0, controls.length - 1) * gap;
  controls.forEach((control, index) => {
    view.enqueue({
      ...control,
      x: right - width + index * (size + gap),
      y: y + (rowH - size) / 2,
      w: size,
      h: size,
      size: t.type.label,
      chip: true,
    });
  });
  return width;
}

/**
 * A collection's page, the one album page for the whole soundtrack, a stage, the boss themes and
 * a player's playlist: cover, kicker, title, the song tally, ▶ PLAY (the collection in order,
 * through the transport) and any `tools` beside it, then the numbered track list, each row with
 * any `rowControls` at its right end.
 */
export function collectionBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  collection: MusicCollectionView,
  crumb: Readonly<{ label: string; action: ScreenAction }> | null,
  extras: CollectionExtras = {},
): ScrollBlock[] {
  const { ui } = context,
    t = ui.t,
    tools = extras.tools ?? [];
  const cover = m.compact ? 72 : 180,
    playH = m.compact ? t.metric.minTarget : t.metric.btnH;
  const first = collection.songs.find((song) => song.unlockHint === undefined);
  const previewing = collection.songs.some((song) => song.previewing);
  const play: ScreenAction | null = previewing
    ? { type: "music.stopPreview" }
    : first
      ? playSong(first, collection.songs)
      : null;
  const playLabel = previewing ? "■  STOP" : "▶  PLAY";
  // The text column (kicker, title, count) can run taller than a phone's small cover.
  const textH = t.type.micro + t.space.md + t.type.title + t.type.caption + t.space.sm;
  const headerH = m.compact ? Math.max(cover, textH) : cover;
  const blocks: ScrollBlock[] = [];
  /** The tools as plain outlined buttons in one line from `x`, each as wide as its label. */
  const toolRow = (view: ScrollView, x: number, y: number, h: number): void => {
    let toolX = x;
    for (const tool of tools) {
      const w = textWidth(context, tool.label, t.type.label) + t.space.lg * 2;
      view.enqueue({ ...tool, x: toolX, y, w, h, size: t.type.label });
      toolX += w + t.space.sm;
    }
  };
  if (crumb)
    blocks.push({
      height: t.metric.minTarget,
      draw: (y, view) => {
        // A plain text link, like the rail: the page's one button is PLAY.
        const w = textWidth(context, crumb.label, t.type.label) + t.space.md,
          h = t.metric.minTarget;
        ui.textBox(context.canvas, crumb.label, m.x, y + h / 2 + Math.round(t.type.label * 0.35), w, {
          size: t.type.label,
          color: ui.readable(t.color.accent),
          maxLines: 1,
        });
        view.enqueue({ x: m.x, y, w, h, label: "", hiddenBox: true, action: crumb.action });
      },
    });
  blocks.push({
    height: headerH,
    draw: (y, view) => {
      drawCover(context, collection.cover, m.x, y, cover, cover);
      // On a phone PLAY sits at the header's right edge, so the track list starts sooner.
      const playW = textWidth(context, playLabel, t.type.label) + t.space.xl * 2;
      const textX = m.x + cover + t.space.lg,
        textW = (m.compact && play ? m.x + m.w - playW - t.space.lg : m.x + m.w) - textX;
      const kickerY = y + t.type.micro + (m.compact ? 0 : t.space.lg);
      ui.textBox(context.canvas, collection.kicker.toUpperCase(), textX, kickerY, textW, {
        size: t.type.micro,
        color: t.color.muted,
      });
      const titleSize = m.compact ? t.type.title : t.type.h1;
      ui.displayText(context.canvas, collection.title, textX, kickerY + t.space.sm + titleSize, titleSize, "left");
      const total = songTally(collection.songs);
      ui.textBox(context.canvas, total, textX, kickerY + t.space.md + titleSize + t.type.caption, textW, {
        size: t.type.caption,
        color: t.color.muted,
      });
      // On a desktop the tools follow PLAY on its line, outlined where PLAY is filled.
      if (!m.compact) toolRow(view, play ? textX + playW + t.space.md : textX, y + cover - playH, playH);
      if (!play) return;
      if (m.compact) {
        view.enqueue({
          x: m.x + m.w - playW,
          y: y + (headerH - playH) / 2,
          w: playW,
          h: playH,
          label: playLabel,
          size: t.type.label,
          hero: true,
          action: play,
        });
        return;
      }
      view.enqueue({
        x: textX,
        y: y + cover - playH,
        w: playW,
        h: playH,
        label: playLabel,
        size: t.type.label,
        hero: true,
        action: play,
      });
    },
  });
  // On a phone the tools get their own line under the header.
  if (m.compact && tools.length > 0)
    blocks.push({
      height: t.metric.minTarget + t.space.sm,
      draw: (y, view) => {
        toolRow(view, m.x, y + t.space.sm, t.metric.minTarget);
      },
    });
  blocks.push({ height: t.space.md, draw: () => undefined });
  collection.songs.forEach((song, index) =>
    blocks.push({
      height: m.rowH,
      draw: (y, view) => {
        const controls = extras.rowControls?.(song, index) ?? [];
        const used = controls.length > 0 ? rowChips(context, view, controls, m.x + m.w, y, m.rowH) + t.space.lg : 0;
        songRow(context, view, song, collection.songs, {
          x: m.x,
          y,
          w: m.w - used,
          h: m.rowH,
          cover: m.cover,
          number: index + 1,
        });
        ui.divider(context.canvas, m.x, y + m.rowH, m.w, 0.12);
      },
    }),
  );
  return blocks;
}

/**
 * The Radio: one row per channel the player can tune to (cover, name over "description · N songs")
 * and ▶ PLAY, which makes it the music pick, so it plays in menus and runs; the picked channel's
 * button is ■ STOP, back to the default music.
 */
export function radioBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  channels: readonly MusicChannelView[],
): ScrollBlock[] {
  const { ui } = context,
    t = ui.t;
  const label = (channel: MusicChannelView): string => (channel.picked ? "■  STOP" : "▶  PLAY");
  const buttonW =
    Math.max(...channels.map((channel) => textWidth(context, label(channel), t.type.label))) + t.space.xl * 2;
  const buttonH = m.compact ? t.metric.minTarget : t.metric.settingsControlH;
  const rowH = m.compact ? m.rowH : t.metric.settingsRowH + t.space.sm;
  // On a desktop each rail page opens under its own name; the phone header already names it.
  const title = m.compact ? [] : [heading(context, m, "Radio")];
  return [
    ...title,
    ...channels.map((channel): ScrollBlock => ({
      height: rowH,
      draw: (y, view) => {
        if (channel.picked) highlight(context, m.x - t.space.sm, y + 1, m.w + t.space.sm * 2, rowH - 2);
        drawCover(context, channel.cover, m.x, y + (rowH - m.cover) / 2, m.cover, m.cover);
        const textX = m.x + m.cover + t.space.md,
          buttonX = m.x + m.w - buttonW;
        const detail = [channel.description, songCount(channel.songs)].filter(Boolean).join(" · ");
        twoLines(context, channel.name, detail, textX, y, rowH, buttonX - t.space.lg - textX, t.type.label);
        view.enqueue({
          x: buttonX,
          y: y + (rowH - buttonH) / 2,
          w: buttonW,
          h: buttonH,
          label: label(channel),
          size: t.type.label,
          action: { type: "music.pick", value: channel.picked ? "default" : `channel:${channel.id}` },
        });
        ui.divider(context.canvas, m.x, y + rowH, m.w, 0.12);
      },
    })),
  ];
}

/** The playback settings: one cycling row each. */
export function settingsBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  rows: readonly SettingRowView[],
): ScrollBlock[] {
  const { ui } = context,
    t = ui.t;
  const widest = Math.max(...rows.map((row) => textWidth(context, row.value, t.type.label)));
  const controlW = m.compact ? Math.min(m.w * 0.42, widest + t.space.lg * 2) : t.metric.settingsControlW;
  const controlH = m.compact ? t.metric.minTarget : t.metric.settingsControlH;
  const rowH = m.compact ? m.rowH : t.metric.settingsRowH + t.space.sm;
  const title = m.compact ? [] : [heading(context, m, "Settings")];
  return [
    ...title,
    ...rows.map((row): ScrollBlock => ({
      height: rowH,
      draw: (y, view) => {
        const controlX = m.x + m.w - controlW;
        twoLines(
          context,
          row.label,
          row.note ?? "",
          m.x,
          y,
          rowH,
          controlX - m.x - t.space.lg,
          m.compact ? t.type.label : t.type.body,
        );
        view.enqueue({
          x: controlX,
          y: y + (rowH - controlH) / 2,
          w: controlW,
          h: controlH,
          label: row.value,
          size: t.type.label,
          action: { type: "settings.activate", key: row.key },
        });
        ui.divider(context.canvas, m.x, y + rowH, m.w, 0.12);
      },
    })),
  ];
}
