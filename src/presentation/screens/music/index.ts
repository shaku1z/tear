import type {
  MusicPlayerTab,
  MusicRailEntry,
  MusicScreenView,
  ScreenAction,
  ScreenControl,
  ScreenRenderContext,
} from "../contracts";
import { createCompactPage, type CompactPage, type ScrollBlock, type ScrollView } from "../compact-page";
import { screenFloatingSheet } from "../../../domain/screen-catalog";
import { floatingSheetRect } from "../../shop-layout";
import { coverPalette, NEUTRAL_PALETTE } from "../sheet/palette";
import { collectionBlocks, radioBlocks, settingsBlocks, type CollectionExtras } from "./pages";
import { homeBlocks, musicPage, musicType, openCollection, type MusicMetrics } from "./shelf";
import { playlistBlocks } from "./playlists";
import { drawTransport } from "./transport";
import { compactNowPlayingBlocks, drawNowPlaying, PLAYER_TABS, playerTab } from "./now-playing";
import { drawCover } from "./draw";
import { placePageBlocks, soundtrackBlocks, sourcePageBlocks } from "./soundtrack";
import { soundtrackPlace, soundtrackSource } from "../../music-soundtrack-pages";
import { createSheetMotion } from "../sheet/motion";
import { createSheetFrame, type Box, type SheetRailEntry } from "../sheet/frame";
import { roundRect, toneOf } from "../sheet/style";

/** "‹ Home" over a collection opened from Home (or Songs); none on the rail's own pages. */
function crumb(view: MusicScreenView): Readonly<{ label: string; action: ScreenAction }> | null {
  const { back } = view;
  if (view.page !== "collection" || back.type !== "navigate" || back.to !== "music") return null;
  const from = view.rail.find((entry) => entry.id === back.tab);
  return { label: `‹ ${from?.label ?? "Music"}`, action: back };
}

/**
 * The Soundtrack from an album page: a stage's opens that stage's page (what plays there), and each
 * found song's ◎ opens where that song plays (◉ when it already plays somewhere in Tear).
 */
function soundtrackExtras(
  view: MusicScreenView,
  collection: NonNullable<MusicScreenView["collection"]>,
): CollectionExtras {
  const place = collection.id.startsWith("stage:") ? collection.id.slice("stage:".length) : null;
  return {
    ...(place === null ? {} : { tools: [{ label: "◎  Stage music", action: soundtrackPlace(place) }] }),
    rowControls: (song) =>
      song.unlockHint === undefined
        ? [{ label: view.inSoundtrack.includes(song.id) ? "◉" : "◎", action: soundtrackSource(song.id), enabled: true }]
        : [],
  };
}

/** The collection a page shows, whose artwork colours the surface; null on the neutral pages. */
const shownCollection = (view: MusicScreenView) =>
  view.page === "collection" ? view.collection : view.page === "playlists" ? (view.activePlaylist ?? null) : null;

const RAIL_GLYPHS: Readonly<Record<string, string>> = {
  home: "⌂",
  radio: "◉",
  songs: "♫",
  playlists: "▤",
  soundtrack: "◎",
  settings: "≋",
  "new-playlist": "+",
};
const GROUP_TITLES: Readonly<Record<MusicRailEntry["group"], string>> = {
  browse: "",
  game: "YOUR GAME",
  library: "YOUR LIBRARY",
};

/**
 * MUSIC, the soundtrack's library: on a desktop it floats on its own rounded surface over the live
 * scene (screen facts: `floatingSheet.ownSurface`), the rail on the left (the pages, YOUR GAME, YOUR
 * LIBRARY), the page beside it and the mini-player under the page, the same on every page. An album
 * page tints the surface from its artwork and lays a soft, slowly drifting copy of the painting
 * behind everything. On a phone the rail becomes the header's chip strip and the player a slim bar.
 *
 * Music pages are pageBlocks only; chrome (surface, rail, header, player) lives in this file.
 */
export function createMusicRenderers(context: ScreenRenderContext) {
  const { ui } = context,
    kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, footerBack: sheetBack } = createSheetFrame(context, motion);
  const footerBack = (view: MusicScreenView, sheet: Box) => sheetBack(view.back, sheet);

  function pageBlocks(view: MusicScreenView, m: MusicMetrics): readonly ScrollBlock[] {
    if (view.page === "settings") return settingsBlocks(context, m, view.playback);
    if (view.placePage) return placePageBlocks(context, m, view.placePage);
    if (view.sourcePage) return sourcePageBlocks(context, m, view.sourcePage);
    if (view.page === "soundtrack" && view.places) return soundtrackBlocks(context, m, view.places);
    if (view.page === "playlists") return playlistBlocks(context, m, view);
    if (view.page === "radio") return radioBlocks(context, m, view.radio);
    if (view.page === "collection" && view.collection)
      return collectionBlocks(
        context,
        m,
        view.collection,
        m.compact ? null : crumb(view),
        // A phone keeps its album page to Play and the list; it sets places on the Soundtrack page.
        m.compact ? {} : soundtrackExtras(view, view.collection),
      );
    return homeBlocks(context, m, view);
  }

  /** Music's rail entries as the sheet's rail draws them: a cover or a glyph, and where each goes. */
  function railEntries(view: MusicScreenView): SheetRailEntry[] {
    return view.rail.map((entry) => ({
      id: entry.id,
      label: entry.label,
      group: entry.group,
      selected: entry.selected === true,
      action:
        entry.action ??
        (entry.id.startsWith("collection:")
          ? openCollection(entry.id.slice("collection:".length))
          : musicPage(entry.id)),
      ...(entry.cover === undefined
        ? { glyph: RAIL_GLYPHS[entry.id] ?? "♪" }
        : {
            icon: (x: number, y: number, size: number) => {
              const { cover } = entry;
              if (cover === undefined) return;
              context.canvas.save();
              roundRect(context.canvas, x, y, size, size, 5);
              context.canvas.clip();
              drawCover(context, cover, x, y, size, size);
              context.canvas.restore();
            },
          }),
    }));
  }

  const enqueue = (control: ScreenControl): void => {
    context.enqueue(control);
  };

  /** Now Playing over the sheet: the surface takes the playing cover's colours and painting. */
  function playerDesktop(view: MusicScreenView, sheet: Box): void {
    const cover = view.nowPlaying?.art ?? null;
    const { settle, palette } = motion.frame(context, "player", coverPalette(cover));
    const tone = toneOf(palette);
    surface(sheet, palette, cover?.art?.[0], 20);
    const { transportY } = footerBack(view, sheet);
    drawNowPlaying(
      context,
      view,
      { x: sheet.x, y: sheet.y, w: sheet.w, h: transportY - sheet.y },
      tone,
      motion,
      enqueue,
      settle,
    );
  }

  function desktop(view: MusicScreenView): void {
    const facts = screenFloatingSheet("music") ?? { width: 1437, height: 820 };
    const sheet = floatingSheetRect(facts, context.width, context.height);
    if (view.player) {
      playerDesktop(view, sheet);
      return;
    }
    const shown = shownCollection(view);
    const key = view.page === "collection" || view.page === "playlists" ? `${view.page}:${shown?.id ?? ""}` : view.page;
    const { settle, palette } = motion.frame(context, key, shown ? coverPalette(shown.cover) : NEUTRAL_PALETTE);
    const tone = toneOf(palette);
    surface(sheet, palette, shown?.cover?.art?.[0], 20);
    const railBox = { x: sheet.x + 18, y: sheet.y + 18, w: Math.round(sheet.w * 0.187), h: sheet.h - 36 };
    rail(railBox, tone, railEntries(view), GROUP_TITLES);
    const x = railBox.x + railBox.w + 26,
      right = sheet.x + sheet.w - 40,
      w = right - x;
    // The footer row: BACK centred, with the mini-player parted around it.
    const { transportH, transportY, back } = footerBack(view, sheet);
    const page: CompactPage = {
      left: x,
      right,
      width: w,
      centerX: x + w / 2,
      top: sheet.y + 26,
      bottom: transportY - 10,
      footerY: transportY,
    };
    const m: MusicMetrics = {
      x,
      w,
      compact: false,
      tileMax: 200,
      tileMin: 150,
      rowH: 68,
      cover: 50,
      columns: 3,
      rowsDeep: 3,
      gap: 18,
      tone,
      motion,
      ...musicType(context),
    };
    // A new page rises 18 px and fades in; its controls sit at their resting places from the first frame.
    const { canvas } = context;
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    kit.scroll(page, pageBlocks(view, m), 10);
    canvas.restore();
    drawTransport(
      context,
      view,
      { x: x - 8, y: transportY, w: w + 16, h: transportH, compact: false, gap: back },
      tone,
      enqueue,
    );
  }

  /** Now Playing on a phone: the header's chip strip holds its three tabs; the body scrolls like a page. */
  const playerHeights = new Map<string, number>();
  function playerCompact(view: MusicScreenView): void {
    const page = kit.header({
      title: "Now Playing",
      tabs: PLAYER_TABS.map(([id, label]) => ({ id, label, selected: id === view.player?.tab })),
      tabAction: (id) => playerTab(id as MusicPlayerTab),
    });
    let view$: ScrollView | null = null;
    const tone = toneOf(NEUTRAL_PALETTE),
      visible = (control: ScreenControl): void => {
        view$?.enqueue(control);
      };
    const blocks = compactNowPlayingBlocks(
      context,
      view,
      page.width,
      page.left,
      tone,
      motion,
      visible,
      musicType(context).fs,
      playerHeights,
    ).map((block): ScrollBlock => ({
      height: block.height,
      draw(y, scrolled) {
        view$ = scrolled;
        block.draw(y);
      },
    }));
    kit.footer(page, kit.scroll(page, blocks, ui.t.space.md), view.back);
  }

  function compact(view: MusicScreenView): void {
    if (view.player) {
      playerCompact(view);
      return;
    }
    const t = ui.t;
    const page = kit.header({
      title: view.title,
      tabs: view.rail.filter((entry) => entry.group !== "library"),
      tabAction: musicPage,
    });
    const rowH = Math.max(
      t.metric.minTarget,
      Math.round(t.type.label * 1.25) + Math.round(t.type.micro * 1.25) + t.space.xs * 2,
    );
    // A slim bar: one touch target tall, so the page above keeps its room.
    const transportH = t.metric.minTarget + t.space.xs * 2,
      transportY = page.bottom - transportH;
    const body: CompactPage = { ...page, bottom: transportY - t.space.sm };
    const tone = toneOf(NEUTRAL_PALETTE);
    const m: MusicMetrics = {
      x: page.left,
      w: page.width,
      compact: true,
      tileMax: 240,
      tileMin: 100,
      rowH,
      cover: 40,
      columns: 1,
      rowsDeep: 3,
      gap: t.space.sm,
      tone,
      motion,
      ...musicType(context),
    };
    const state = kit.scroll(body, pageBlocks(view, m), t.space.sm);
    const bar = { x: page.left, y: transportY, w: page.width, h: transportH, compact: true };
    drawTransport(context, view, bar, tone, enqueue);
    kit.footer(page, state, view.back);
  }

  function music(view: MusicScreenView): void {
    if (ui.density.compact) compact(view);
    else desktop(view);
  }

  return { music };
}
