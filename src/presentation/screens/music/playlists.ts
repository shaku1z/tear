import type { MusicPlaylistView, MusicScreenView, ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollBlock } from "../compact-page";
import { drawCover } from "./draw";
import { openCollection, playSong, songRow, type MusicMetrics } from "./shelf";

type Edit = Extract<ScreenAction, { type: "music.editPlaylist" }>;
type Button = Readonly<{ label: string; action: ScreenAction; enabled?: boolean }>;

function buttons(context: ScreenRenderContext, m: MusicMetrics, actions: readonly Button[]): ScrollBlock {
  const { t } = context.ui;
  const size = Math.max(t.metric.minTarget, t.metric.settingsControlH);
  return {
    height: size + t.space.sm,
    draw: (y, view) => {
      const width = Math.min(200, (m.w - (actions.length - 1) * t.space.sm) / actions.length);
      actions.forEach((button, index) => {
        view.enqueue({ ...button, x: m.x + index * (width + t.space.sm), y, w: width, h: size, size: t.type.micro });
      });
    },
  };
}

function heading(context: ScreenRenderContext, m: MusicMetrics, label: string): ScrollBlock {
  const { ui, canvas } = context;
  const { type, space } = ui.t;
  return {
    height: type.lead + space.md,
    draw: (y) => {
      ui.displayText(canvas, label, m.x, y + type.lead, type.lead, "left");
    },
  };
}

function playlistRow(context: ScreenRenderContext, m: MusicMetrics, list: MusicPlaylistView): ScrollBlock {
  const { ui, canvas } = context;
  const { type, space } = ui.t;
  return {
    height: m.rowH,
    draw: (y, view) => {
      const tile = m.rowH - space.sm;
      drawCover(context, list.cover, m.x, y, tile, tile);
      ui.displayText(canvas, list.title, m.x + tile + space.md, y + m.rowH / 2 + type.label * 0.35, type.label);
      view.enqueue({
        x: m.x,
        y,
        w: m.w,
        h: m.rowH,
        label: list.title,
        hiddenBox: true,
        action: openCollection("playlist:" + list.id),
      });
    },
  };
}

export function playlistBlocks(context: ScreenRenderContext, m: MusicMetrics, view: MusicScreenView): ScrollBlock[] {
  const list = view.activePlaylist;
  const edit = (op: Edit["op"], songId?: string): Edit => ({
    type: "music.editPlaylist",
    op,
    ...(list === undefined ? {} : { id: list.id }),
    ...(songId === undefined ? {} : { songId }),
  });
  if (!list)
    return [
      heading(context, m, "Playlists"),
      buttons(context, m, [{ label: "+ NEW PLAYLIST", action: edit("create") }]),
      ...(view.playlists ?? []).map((entry) => playlistRow(context, m, entry)),
    ];

  const tools: Button[] = [{ label: "NEXT COVER", action: edit("cover") }];
  const first = list.songs[0];
  if (first) {
    const previewing = list.songs.some((song) => song.previewing);
    tools.unshift({
      label: previewing ? "■  STOP" : "▶  PLAY",
      action: previewing ? { type: "music.stopPreview" } : playSong(first, list.songs),
    });
  }
  if (list.id !== "my-mix") {
    tools.push(
      { label: "RENAME", action: edit("rename") },
      { label: view.deletingPlaylist === list.id ? "CONFIRM DELETE" : "DELETE", action: edit("delete") },
    );
  }
  const blocks: ScrollBlock[] = [
    playlistRow(context, m, list),
    buttons(context, m, tools),
    heading(context, m, "Tracks"),
  ];
  const { t } = context.ui;
  const controlW = Math.max(t.metric.minTarget, t.type.label * 3);
  const side = controlW * 3 + t.space.sm * 3;
  for (const [index, song] of list.songs.entries()) {
    const operations = [
      { op: "up", label: "↑", enabled: index > 0 },
      { op: "down", label: "↓", enabled: index + 1 < list.songs.length },
      { op: "remove", label: "×", enabled: true },
    ] as const;
    blocks.push({
      height: m.rowH,
      draw: (y, scroll) => {
        songRow(context, scroll, song, list.songs, {
          x: m.x,
          y,
          w: m.w - side,
          h: m.rowH,
          cover: m.rowH - t.space.sm,
          number: index + 1,
        });
        operations.forEach(({ op, label, enabled }, column) => {
          scroll.enqueue({
            x: m.x + m.w - side + t.space.sm + column * (controlW + t.space.sm),
            y,
            w: controlW,
            h: m.rowH,
            label,
            enabled,
            action: edit(op, song.id),
          });
        });
      },
    });
  }
  const available = view.playlistAvailable ?? [];
  if (available.length > 0) blocks.push(heading(context, m, "Add tracks"));
  for (const song of available) {
    blocks.push({
      height: m.rowH,
      draw: (y, scroll) => {
        context.ui.text(context.canvas, song.title, m.x, y + m.rowH / 2 + t.type.label * 0.35, t.type.label, "left");
        scroll.enqueue({
          x: m.x + m.w - controlW * 2,
          y,
          w: controlW * 2,
          h: m.rowH,
          label: "+ ADD",
          action: edit("add", song.id),
        });
      },
    });
  }
  return blocks;
}
