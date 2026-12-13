import type { MusicScreenView, MusicSongView, ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollBlock } from "../compact-page";
import { collectionBlocks, rowChips, type CollectionTool, type RowControl } from "./pages";
import { heading, songRow, tiles, type MusicMetrics } from "./shelf";

type Edit = Extract<ScreenAction, { type: "music.editPlaylist" }>;

/** + NEW PLAYLIST, under the page heading. */
function newPlaylist(context: ScreenRenderContext, m: MusicMetrics, action: Edit): ScrollBlock {
  const { t } = context.ui;
  const h = m.compact ? t.metric.minTarget : t.metric.settingsControlH;
  return {
    height: h + t.space.lg,
    draw: (y, view) => {
      view.enqueue({ x: m.x, y, w: 200, h, label: "+ NEW PLAYLIST", size: t.type.label, action });
    },
  };
}

/** One song the playlist does not hold yet: the song row (a press previews it) and + at its end. */
function addRow(
  context: ScreenRenderContext,
  m: MusicMetrics,
  song: MusicSongView,
  queue: readonly MusicSongView[],
  add: Edit,
): ScrollBlock {
  const { ui } = context;
  return {
    height: m.rowH,
    draw: (y, view) => {
      const controls: RowControl[] = [{ label: "+", action: add, enabled: true }];
      const used = rowChips(context, view, controls, m.x + m.w, y, m.rowH) + ui.t.space.lg;
      songRow(context, view, song, queue, { x: m.x, y, w: m.w - used, h: m.rowH, cover: m.cover });
      ui.divider(context.canvas, m.x, y + m.rowH, m.w, 0.12);
    },
  };
}

/**
 * PLAYLISTS: the page heading, + NEW PLAYLIST and every playlist as a tile, like the stages. An
 * open playlist is the album page every collection has, with its tools beside PLAY (cover, rename,
 * delete), ↑ ↓ × on each track, then the found songs it does not hold yet, each with +.
 */
export function playlistBlocks(context: ScreenRenderContext, m: MusicMetrics, view: MusicScreenView): ScrollBlock[] {
  const list = view.activePlaylist;
  const edit = (op: Edit["op"], songId?: string): Edit => ({
    type: "music.editPlaylist",
    op,
    ...(list === undefined ? {} : { id: list.playlistId }),
    ...(songId === undefined ? {} : { songId }),
  });
  if (!list) {
    const title = m.compact ? [] : [heading(context, m, "Playlists")];
    return [...title, newPlaylist(context, m, edit("create")), ...tiles(context, m, view.playlists ?? [])];
  }

  const tools: CollectionTool[] = [{ label: "COVER", action: edit("cover") }];
  if (list.playlistId !== "my-mix") {
    const deleting = view.deletingPlaylist === list.playlistId;
    tools.push(
      { label: "RENAME", action: edit("rename") },
      { label: deleting ? "CONFIRM DELETE" : "DELETE", action: edit("delete"), confirm: deleting },
    );
  }
  const last = list.songs.length - 1;
  const crumb = m.compact ? null : { label: "‹ Playlists", action: view.back };
  const blocks = collectionBlocks(context, m, list, crumb, {
    tools,
    rowControls: (song, index) => [
      { label: "↑", action: edit("up", song.id), enabled: index > 0 },
      { label: "↓", action: edit("down", song.id), enabled: index < last },
      { label: "×", action: edit("remove", song.id), enabled: true },
    ],
  });
  const available = view.playlistAvailable ?? [];
  if (available.length > 0) blocks.push(heading(context, m, "Add songs"));
  for (const song of available) blocks.push(addRow(context, m, song, available, edit("add", song.id)));
  return blocks;
}
