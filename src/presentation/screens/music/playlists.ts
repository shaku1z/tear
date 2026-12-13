import type { MusicScreenView, MusicSongView, ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollBlock } from "../compact-page";
import { collectionBlocks, rowChips, type CollectionTool, type RowControl } from "./pages";
import { heading, pageTitle, songCount, songRow, tiles, type MusicMetrics } from "./shelf";
import { pill, into } from "../sheet/style";
import { soundtrackSource } from "../../music-soundtrack-pages";

type Edit = Extract<ScreenAction, { type: "music.editPlaylist" }>;

/** + New playlist, under the page title. */
function newPlaylist(context: ScreenRenderContext, m: MusicMetrics, action: Edit): ScrollBlock {
  const h = m.compact ? context.ui.t.metric.minTarget : 44;
  return {
    height: h + 22,
    draw: (y, view) => {
      pill(context, into(view), m.tone, { x: m.x, y, h, label: "+  New playlist", action, kind: "outline" });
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
  return {
    height: m.rowH,
    draw: (y, view) => {
      const controls: RowControl[] = [{ label: "+", action: add, enabled: true }];
      const used = rowChips(context, m, view, controls, m.x + m.w, y, m.rowH) + 20;
      songRow(context, m, view, song, queue, { x: m.x, y, w: m.w - used, h: m.rowH, cover: m.cover });
    },
  };
}

/**
 * PLAYLISTS: the page title, + New playlist and every playlist as a tile, like the stages. An open
 * playlist is the album page every collection has, with its tools beside Play (cover, rename, delete),
 * ↑ ↓ × on each track, then the found songs it does not hold yet, each with +.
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
    const count = view.playlists?.length ?? 0;
    return [
      ...pageTitle(context, m, "Playlists", songCount(count).replace("song", "playlist")),
      newPlaylist(context, m, edit("create")),
      ...tiles(context, m, view.playlists ?? []),
    ];
  }

  const tools: CollectionTool[] = [
    ...(list.songs.length > 0
      ? [
          {
            label: view.inSoundtrack.includes(list.id) ? "◉  Plays in Tear" : "◎  Play in Tear",
            action: soundtrackSource(list.id),
          },
        ]
      : []),
    { label: "Cover", action: edit("cover") },
  ];
  if (list.playlistId !== "my-mix") {
    const deleting = view.deletingPlaylist === list.playlistId;
    tools.push(
      { label: "Rename", action: edit("rename") },
      { label: deleting ? "Confirm delete" : "Delete", action: edit("delete"), confirm: deleting },
    );
  }
  const last = list.songs.length - 1;
  const crumb = m.compact ? null : { label: "‹ Playlists", action: view.back };
  const blocks = collectionBlocks(context, m, list, crumb, {
    tools,
    empty: "No songs yet: add some below.",
    rowControls: (song, index) => [
      { label: "↑", action: edit("up", song.id), enabled: index > 0 },
      { label: "↓", action: edit("down", song.id), enabled: index < last },
      { label: "×", action: edit("remove", song.id), enabled: true },
    ],
  });
  const available = view.playlistAvailable ?? [];
  if (available.length > 0) blocks.push({ height: 16, draw: () => undefined }, heading(context, m, "Add songs"));
  for (const song of available) blocks.push(addRow(context, m, song, available, edit("add", song.id)));
  return blocks;
}
