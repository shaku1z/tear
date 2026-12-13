import type {
  MusicChannelView,
  MusicCollectionView,
  MusicSongView,
  ScreenAction,
  ScreenRenderContext,
  SettingRowView,
} from "../contracts";
import type { ScrollBlock, ScrollView } from "../compact-page";
import { css } from "../../music-palette";
import { soundtrackSource } from "../../music-soundtrack-pages";
import { drawRoundCover } from "./draw";
import { pageTitle, playSong, songCount, songRow, songTally, type MusicMetrics } from "./shelf";
import { hovered, pill, roundButton, roundRect, say, into } from "./style";

/** A small secondary button beside Play on a collection's page (a playlist's Rename, for example). */
export type CollectionTool = Readonly<{ label: string; action: ScreenAction; confirm?: boolean }>;
/** A compact control at the right end of one track row (a playlist's ↑ ↓ ×). */
export type RowControl = Readonly<{ label: string; action: ScreenAction; enabled: boolean }>;

export interface CollectionExtras {
  readonly tools?: readonly CollectionTool[];
  readonly rowControls?: (song: MusicSongView, index: number) => readonly RowControl[];
  /** Shown under the header when the collection holds no songs. */
  readonly empty?: string;
}

/** Round controls at a row's right end, centred on the row; returns the width they take. */
export function rowChips(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: ScrollView,
  controls: readonly RowControl[],
  right: number,
  y: number,
  rowH: number,
): number {
  const r = m.compact ? context.ui.t.metric.minTarget / 2 : 17,
    gap = 6;
  const width = controls.length * r * 2 + Math.max(0, controls.length - 1) * gap;
  controls.forEach((control, index) => {
    roundButton(context, into(view), m.tone, {
      cx: right - width + index * (r * 2 + gap) + r,
      cy: y + rowH / 2,
      r,
      glyph: control.label,
      action: control.action,
      enabled: control.enabled,
      chip: true,
    });
  });
  return width;
}

/** Play (or Stop) and Shuffle for a set of songs: the found ones, in order or shuffled. */
function playActions(songs: readonly MusicSongView[]) {
  const found = songs.filter((song) => song.unlockHint === undefined);
  const previewing = songs.some((song) => song.previewing);
  const first = found[0];
  const play: ScreenAction | null = previewing ? { type: "music.stopPreview" } : first ? playSong(first, songs) : null;
  const shuffle: ScreenAction | null =
    first && found.length > 1
      ? { type: "music.preview", id: first.id, queue: found.map((song) => song.id), shuffle: true }
      : null;
  return { play, shuffle, playLabel: previewing ? "■  Stop" : "▶  Play" };
}

/**
 * A collection's page, the one album page for the whole soundtrack, a stage, the boss themes and a
 * player's playlist: the large rounded cover, kicker, title and tally, ▶ Play, Shuffle and any `tools`,
 * then the numbered track list with each loop's length and any `rowControls` at its right end. The
 * page's surface is tinted from this cover (see index.ts).
 */
export function collectionBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  collection: MusicCollectionView,
  crumb: Readonly<{ label: string; action: ScreenAction }> | null,
  extras: CollectionExtras = {},
): ScrollBlock[] {
  const { tone } = m,
    tools = extras.tools ?? [];
  const { play, shuffle, playLabel } = playActions(collection.songs);
  const cover = m.compact ? Math.round(84 * m.k) : 270,
    pillH = m.compact ? context.ui.t.metric.minTarget : 44;
  const blocks: ScrollBlock[] = [];
  const buttons = (view: ScrollView, x: number, y: number): void => {
    let at = x;
    at +=
      pill(context, into(view), tone, {
        x: at,
        y,
        h: pillH,
        label: playLabel,
        action: play,
        kind: "solid",
        hero: true,
      }) + 12;
    if (shuffle)
      at +=
        pill(context, into(view), tone, {
          x: at,
          y,
          h: pillH,
          label: "⤮  Shuffle",
          action: shuffle,
          kind: "outline",
        }) + 12;
    for (const tool of tools)
      at +=
        pill(context, into(view), tone, {
          x: at,
          y,
          h: pillH,
          label: tool.label,
          action: tool.action,
          kind: "outline",
          ...(tool.confirm ? { confirm: true } : {}),
        }) + 12;
  };
  if (crumb)
    blocks.push({
      height: 40,
      draw: (y, view) => {
        pill(context, into(view), tone, {
          x: m.x,
          y: y + 4,
          h: 30,
          label: crumb.label,
          action: crumb.action,
          kind: "quiet",
          size: m.fs(17),
        });
      },
    });
  const minutes = Math.round(collection.seconds / 60);
  const tally = `${songTally(collection.songs)}${minutes > 0 ? ` · ${String(minutes)} min` : ""}`;
  blocks.push({
    height: m.compact ? cover + 8 : cover + 24,
    draw: (y, view) => {
      const { canvas } = context,
        top = y + (m.compact ? 0 : 4),
        lift = m.motion.lift(context, `cover:${collection.id}`, hovered(context, m.x, top, cover, cover));
      canvas.save();
      canvas.shadowColor = tone.dark ? css(tone.palette.bottom, 0.8) : "rgba(8, 12, 16, 0.22)";
      canvas.shadowBlur = m.compact ? Math.round(10 * m.k) : 34 + lift * 10;
      canvas.shadowOffsetY = m.compact ? Math.round(4 * m.k) : 14;
      roundRect(canvas, m.x, top, cover, cover, m.compact ? Math.round(8 * m.k) : 14);
      canvas.fillStyle = "#1c2326";
      canvas.fill();
      canvas.restore();
      drawRoundCover(
        context,
        collection.cover,
        { x: m.x, y: top, w: cover, h: cover },
        m.compact ? Math.round(8 * m.k) : 14,
        1 + lift * 0.03,
      );
      const textX = m.x + cover + (m.compact ? Math.round(16 * m.k) : 40),
        textW = m.x + m.w - textX;
      if (m.compact) {
        // Play at the right; with no tools, Shuffle beside it, so the list starts one row higher.
        const playW = pill(context, into(view), tone, {
          x: m.x + m.w,
          y: top + (cover - pillH) / 2,
          h: pillH,
          label: playLabel,
          action: play,
          kind: "solid",
          hero: true,
          align: "right",
        });
        const shuffleW =
          shuffle && tools.length === 0
            ? pill(context, into(view), tone, {
                x: m.x + m.w - playW - 8,
                y: top + (cover - pillH) / 2,
                h: pillH,
                label: "⤮",
                action: shuffle,
                kind: "outline",
                align: "right",
              }) + 8
            : 0;
        const textMax = textW - playW - shuffleW - Math.round(12 * m.k);
        say(context, collection.kicker.toUpperCase(), textX, top + Math.round(18 * m.k), {
          size: m.fs(11),
          weight: 700,
          color: tone.muted,
          mono: true,
          track: 1.5,
        });
        say(context, collection.title, textX, top + Math.round(44 * m.k), {
          size: m.fs(22),
          weight: 800,
          color: tone.ink,
          max: textMax,
        });
        say(context, tally, textX, top + Math.round(66 * m.k), { size: m.fs(13), color: tone.muted, max: textMax });
        return;
      }
      say(context, collection.kicker.toUpperCase(), textX, top + 46, {
        size: m.fs(13),
        weight: 700,
        color: tone.muted,
        mono: true,
        track: 2.5,
      });
      say(context, collection.title, textX, top + 108, { size: m.fs(54), weight: 800, color: tone.ink, max: textW });
      say(context, tally, textX, top + 146, { size: m.fs(18), color: tone.muted, max: textW });
      buttons(view, textX, top + cover - pillH - 18);
    },
  });
  if (m.compact && tools.length > 0)
    blocks.push({
      height: pillH + 12,
      draw: (y, view) => {
        let at = m.x;
        if (shuffle)
          at +=
            pill(context, into(view), tone, {
              x: at,
              y,
              h: pillH,
              label: "⤮  Shuffle",
              action: shuffle,
              kind: "outline",
            }) + 10;
        for (const tool of tools)
          at +=
            pill(context, into(view), tone, {
              x: at,
              y,
              h: pillH,
              label: tool.label,
              action: tool.action,
              kind: "outline",
              ...(tool.confirm ? { confirm: true } : {}),
            }) + 10;
      },
    });
  if (!m.compact)
    blocks.push({
      height: 40,
      draw: (y) => {
        const base = y + 26;
        say(context, "#", m.x + 20, base, {
          size: m.fs(12),
          weight: 700,
          color: tone.muted,
          mono: true,
          align: "right",
        });
        say(context, "TITLE", m.x + 34, base, { size: m.fs(12), weight: 700, color: tone.muted, mono: true, track: 2 });
        say(context, "TIME", m.x + m.w - 4, base, {
          size: m.fs(12),
          weight: 700,
          color: tone.muted,
          mono: true,
          track: 2,
          align: "right",
        });
        context.canvas.save();
        context.canvas.fillStyle = tone.line;
        context.canvas.fillRect(m.x - 8, y + 38, m.w + 16, 1);
        context.canvas.restore();
      },
    });
  if (collection.songs.length === 0)
    blocks.push({
      height: 56,
      draw: (y) => {
        say(context, extras.empty ?? "No songs here yet.", m.x, y + 34, {
          size: m.fs(16),
          color: tone.muted,
          max: m.w,
        });
      },
    });
  collection.songs.forEach((song, index) =>
    blocks.push({
      height: m.rowH,
      draw: (y, view) => {
        const controls = extras.rowControls?.(song, index) ?? [];
        const used = controls.length > 0 ? rowChips(context, m, view, controls, m.x + m.w, y, m.rowH) + 20 : 0;
        songRow(context, m, view, song, collection.songs, {
          x: m.x,
          y,
          w: m.w - used,
          h: m.rowH,
          cover: m.cover,
          number: index + 1,
          time: !m.compact,
        });
      },
    }),
  );
  return blocks;
}

/**
 * The Radio: one card per channel the player can tune to, three to a row (a list on a phone): the
 * channel's art, name and description, ▶ Listen (preview its songs here) and, apart from it, Play in
 * Tear, which opens the channel's Soundtrack page (where it plays). Listening never changes what plays in Tear.
 */
export function radioBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  channels: readonly MusicChannelView[],
): ScrollBlock[] {
  const { tone } = m;
  const listen = (channel: MusicChannelView): ScreenAction | null =>
    channel.queue[0] ? { type: "music.preview", id: channel.queue[0], queue: channel.queue } : null;
  // Where a channel plays is chosen on its Soundtrack page, like any source.
  const pick = (channel: MusicChannelView): ScreenAction => soundtrackSource(`channel:${channel.id}`);
  const pickLabel = (channel: MusicChannelView): string => (channel.picked ? "✓  Plays in Tear" : "Play in Tear");
  const title = pageTitle(context, m, "Radio", songCount(channels.length).replace("song", "channel"));
  if (m.compact)
    return channels.map((channel): ScrollBlock => ({
      height: m.rowH + 8,
      draw: (y, view) => {
        const h = m.rowH + 8;
        drawRoundCover(context, channel.cover, { x: m.x, y: y + (h - m.cover) / 2, w: m.cover, h: m.cover }, 6);
        const textX = m.x + m.cover + 12,
          right = m.x + m.w;
        const pickW = pill(context, into(view), tone, {
          x: right,
          y: y + (h - context.ui.t.metric.minTarget) / 2,
          h: 36,
          label: channel.picked ? "✓ In Tear" : "In Tear",
          action: pick(channel),
          kind: "outline",
          size: m.fs(13),
          align: "right",
        });
        const listenW = pill(context, into(view), tone, {
          x: right - pickW - 8,
          y: y + (h - context.ui.t.metric.minTarget) / 2,
          h: 36,
          label: "▶",
          action: listen(channel),
          kind: "solid",
          size: m.fs(14),
          align: "right",
        });
        const textW = right - pickW - listenW - 20 - textX;
        say(context, channel.name, textX, y + h / 2 - Math.round(2 * m.k), {
          size: m.fs(15),
          weight: 600,
          color: tone.ink,
          max: textW,
        });
        say(context, songCount(channel.songs), textX, y + h / 2 + Math.round(16 * m.k), {
          size: m.fs(12),
          color: tone.muted,
          max: textW,
        });
      },
    }));
  const perRow = 3,
    gap = 22,
    w = Math.floor((m.w - gap * (perRow - 1)) / perRow),
    artH = Math.round(w * 0.5),
    cardH = artH + 128;
  const blocks: ScrollBlock[] = [...title];
  for (let start = 0; start < channels.length; start += perRow) {
    const row = channels.slice(start, start + perRow);
    blocks.push({
      height: cardH + 14,
      draw: (y, view) => {
        row.forEach((channel, index) => {
          const x = m.x + index * (w + gap),
            lift = m.motion.lift(context, `channel:${channel.id}`, hovered(context, x, y, w, artH)),
            top = y - lift * 4,
            { canvas } = context;
          canvas.save();
          canvas.shadowColor = `rgba(8, 12, 16, ${String(0.14 + lift * 0.14)})`;
          canvas.shadowBlur = 10 + lift * 14;
          canvas.shadowOffsetY = 4 + lift * 6;
          roundRect(canvas, x, top, w, artH, 14);
          canvas.fillStyle = "#1c2326";
          canvas.fill();
          canvas.restore();
          drawRoundCover(context, channel.cover, { x, y: top, w, h: artH }, 14, 1 + lift * 0.05);
          if (channel.picked) {
            canvas.save();
            roundRect(canvas, x + 1, top + 1, w - 2, artH - 2, 14);
            canvas.strokeStyle = tone.accent;
            canvas.lineWidth = 3;
            canvas.stroke();
            canvas.restore();
          }
          const textY = y + artH + 28;
          say(context, channel.name, x, textY, { size: m.fs(18), weight: 700, color: tone.ink, max: w });
          const note = [channel.description, songCount(channel.songs)].filter(Boolean).join(" · ");
          say(context, note, x, textY + 22, { size: m.fs(14), color: tone.muted, max: w });
          const action = listen(channel);
          const listenW = pill(context, into(view), tone, {
            x,
            y: textY + 40,
            h: 40,
            label: "▶  Listen",
            action,
            kind: "outline",
            size: m.fs(15),
          });
          pill(context, into(view), tone, {
            x: x + listenW + 14,
            y: textY + 46,
            h: 28,
            label: pickLabel(channel),
            action: pick(channel),
            kind: "quiet",
            size: m.fs(15),
          });
          if (action) view.enqueue({ x, y, w, h: artH, label: "", hiddenBox: true, action });
        });
      },
    });
  }
  return blocks;
}

/** Playback & mix: one row each (what plays on the menu, how the soundtrack behaves), the value as a pill that cycles it. */
export function settingsBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  rows: readonly SettingRowView[],
): ScrollBlock[] {
  const { tone } = m,
    pillH = m.compact ? context.ui.t.metric.minTarget : 42,
    labelSize = m.fs(m.compact ? 15 : 19),
    noteSize = m.fs(m.compact ? 12 : 14);
  // A phone row starts flush at its top (label, note under it, the pill beside); a desktop row centres both.
  const rowH = m.compact ? Math.max(pillH, labelSize + Math.round(noteSize * 1.6)) + Math.round(12 * m.k) : 84;
  return [
    ...pageTitle(context, m, "Playback & mix"),
    ...rows.map((row): ScrollBlock => ({
      height: rowH,
      draw: (y, view) => {
        const valueW = pill(context, into(view), tone, {
          x: m.x + m.w,
          y: m.compact ? y : y + (rowH - pillH) / 2,
          h: pillH,
          label: `${row.value}  ↻`,
          action: { type: "settings.activate", key: row.key },
          kind: "outline",
          size: m.fs(m.compact ? 13 : 15),
          align: "right",
        });
        const textW = m.w - valueW - 24,
          labelY = m.compact ? y + labelSize : y + rowH / 2 - (row.note ? 4 : -6);
        say(context, row.label, m.x, labelY, { size: labelSize, weight: 600, color: tone.ink, max: textW });
        if (row.note)
          say(context, row.note, m.x, labelY + Math.round(noteSize * (m.compact ? 1.5 : 1.6)), {
            size: noteSize,
            color: tone.muted,
            max: textW,
          });
        context.canvas.save();
        context.canvas.fillStyle = tone.line;
        context.canvas.fillRect(m.x, y + rowH - 1, m.w, 1);
        context.canvas.restore();
      },
    })),
  ];
}
