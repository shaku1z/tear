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
import { coverPainting } from "../../music-cover-art";
import { createLayerCache } from "../../layer-cache";
import { coverPalette, css, NEUTRAL_PALETTE, type MusicPalette } from "../../music-palette";
import { collectionBlocks, radioBlocks, settingsBlocks, type CollectionExtras } from "./pages";
import { homeBlocks, musicPage, musicType, openCollection, type MusicMetrics } from "./shelf";
import { playlistBlocks } from "./playlists";
import { drawTransport } from "./transport";
import { compactNowPlayingBlocks, drawNowPlaying, PLAYER_TABS, playerTab } from "./now-playing";
import { drawCover } from "./draw";
import { placePageBlocks, soundtrackBlocks, sourcePageBlocks } from "./soundtrack";
import { soundtrackPlace, soundtrackSource } from "../../music-soundtrack-pages";
import { createMusicMotion } from "./motion";
import { hovered, roundRect, say, toneOf, type Tone } from "./style";

type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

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

/** Room around the sheet for its shadow (blur 48, offset 18). */
const SURFACE_SHADOW = 72;

/** The sheet's painted surface: the page shown and, while a page change blends palettes, the one before. */
const surfaces = createLayerCache(2);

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
    motion = createMusicMotion();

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

  /**
   * The surface: a soft shadow, the palette's gradient, the drifting painting and a hairline edge.
   * It is painted once into a layer and copied each frame; it is painted again only when the page,
   * its palette or the painting's slow drift (in whole pixels) changes.
   */
  function surface(sheet: Box, palette: MusicPalette, paintingId: string | undefined, radius: number): void {
    const painting = paintingId === undefined || !palette.dark ? null : coverPainting(paintingId, 1),
      wide = sheet.w * 1.25,
      wave = context.reducedMotion ? 0 : Math.sin(context.time * 0.07) * 0.03,
      drift = Math.round((wide - sheet.w) * wave),
      key = [
        "surface",
        css(palette.top),
        css(palette.bottom),
        css(palette.accent),
        String(palette.dark),
        painting === null ? "" : `${paintingId ?? ""}@${String(painting.width)}`,
        String(drift),
        String(radius),
      ].join("|");
    surfaces.draw(
      context.canvas,
      key,
      sheet,
      context.pixelScale,
      (layer, w, h) => {
        layer.save();
        layer.shadowColor = "rgba(8, 12, 16, 0.32)";
        layer.shadowBlur = 48 * Math.max(1, context.pixelScale); // shadow sizes ignore the layer scale
        layer.shadowOffsetY = 18 * Math.max(1, context.pixelScale);
        roundRect(layer, 0, 0, w, h, radius);
        const fill = layer.createLinearGradient(0, 0, 0, h);
        fill.addColorStop(0, css(palette.top));
        fill.addColorStop(1, css(palette.bottom));
        layer.fillStyle = fill;
        layer.fill();
        layer.shadowColor = "transparent";
        layer.clip();
        // The smallest painting stretched over the sheet: the upscale itself is the blur.
        if (painting) {
          const pw = w * 1.25,
            ph = Math.max(h * 1.25, (pw * painting.height) / painting.width);
          layer.globalAlpha = 0.55;
          layer.imageSmoothingEnabled = true;
          layer.drawImage(painting, -(pw - w) * 0.5 - drift, -(ph - h) * 0.4, pw, ph);
          layer.globalAlpha = 1;
          const veil = layer.createLinearGradient(0, 0, 0, h);
          veil.addColorStop(0, css(palette.top, 0.62));
          veil.addColorStop(0.55, css(palette.bottom, 0.82));
          veil.addColorStop(1, css(palette.bottom, 0.94));
          layer.fillStyle = veil;
          layer.fillRect(0, 0, w, h);
        }
        // A low light from the top left, in the accent: the sheet reads lit rather than flat.
        const glow = layer.createRadialGradient(0, 0, 0, 0, 0, w * 0.7);
        glow.addColorStop(0, css(palette.accent, palette.dark ? 0.16 : 0.07));
        glow.addColorStop(1, css(palette.accent, 0));
        layer.fillStyle = glow;
        layer.fillRect(0, 0, w, h);
        layer.restore();
        roundRect(layer, 0.5, 0.5, w - 1, h - 1, radius);
        layer.strokeStyle = palette.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.7)";
        layer.lineWidth = 1;
        layer.stroke();
      },
      SURFACE_SHADOW,
    );
  }

  function railEntry(entry: MusicRailEntry, box: Box, tone: Tone): void {
    const { x, y, w, h } = box,
      over = !entry.selected && hovered(context, x, y, w, h),
      lift = motion.lift(context, `rail:${entry.id}`, over);
    if (lift > 0.01) {
      context.canvas.save();
      context.canvas.globalAlpha = lift;
      roundRect(context.canvas, x, y, w, h, 10);
      context.canvas.fillStyle = tone.wash;
      context.canvas.fill();
      context.canvas.restore();
    }
    const iconX = x + 14,
      middle = y + h / 2;
    if (entry.cover !== undefined) {
      context.canvas.save();
      roundRect(context.canvas, iconX - 2, middle - 12, 24, 24, 5);
      context.canvas.clip();
      drawCover(context, entry.cover, iconX - 2, middle - 12, 24, 24);
      context.canvas.restore();
    } else
      say(context, RAIL_GLYPHS[entry.id] ?? "♪", iconX + 10, middle + 7, {
        size: 19,
        color: tone.dark ? tone.ink : tone.accent,
        align: "center",
      });
    say(context, entry.label, iconX + 36 + lift * 2, middle + 6, {
      size: 17,
      weight: entry.selected ? 700 : 500,
      color: tone.ink,
      max: x + w - iconX - 44,
    });
    const action =
      entry.action ??
      (entry.id.startsWith("collection:") ? openCollection(entry.id.slice("collection:".length)) : musicPage(entry.id));
    context.enqueue({ x, y, w, h, label: "", hiddenBox: true, selected: entry.selected === true, action });
  }

  /** The rail: the pages, YOUR GAME and YOUR LIBRARY. BACK is the game's own button at the sheet's foot. */
  function rail(view: MusicScreenView, box: Box, tone: Tone): void {
    const { canvas } = context;
    canvas.save();
    roundRect(canvas, box.x, box.y, box.w, box.h, 16);
    canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.58)";
    canvas.fill();
    canvas.strokeStyle = tone.dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.9)";
    canvas.stroke();
    canvas.restore();
    const x = box.x + 24;
    const rowH = 42,
      bottom = box.y + box.h - 12;
    let rowY = box.y + 22,
      group: MusicRailEntry["group"] = "browse",
      selectedY: number | null = null;
    const rows: { entry: MusicRailEntry; y: number }[] = [];
    for (const entry of view.rail) {
      if (entry.group !== group) {
        group = entry.group;
        rowY += 22;
        if (rowY + 18 + rowH > bottom) break;
        say(context, GROUP_TITLES[group], x, rowY + 8, {
          size: 13,
          weight: 700,
          color: tone.muted,
          track: 2,
        });
        rowY += 18;
      }
      if (rowY + rowH > bottom) break;
      if (entry.selected) selectedY = rowY;
      rows.push({ entry, y: rowY });
      rowY += rowH;
    }
    // The highlight slides from the last selected entry to this one.
    if (selectedY !== null) {
      const y = motion.rail(context, selectedY);
      canvas.save();
      roundRect(canvas, box.x + 12, y, box.w - 24, rowH - 2, 10);
      canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.16)" : "#c5dcd7";
      canvas.fill();
      canvas.restore();
    }
    for (const row of rows) railEntry(row.entry, { x: box.x + 12, y: row.y, w: box.w - 24, h: rowH - 2 }, tone);
  }

  /**
   * The footer row's BACK: the game's own button, centred on the sheet as on every other screen, the same
   * on every page and in Now Playing. Escape presses it (its label carries BACK).
   */
  function footerBack(view: MusicScreenView, sheet: Box) {
    const { metric } = ui.t,
      transportH = 64,
      transportY = sheet.y + sheet.h - 16 - transportH,
      back = { x: Math.round(sheet.x + sheet.w / 2 - metric.backW / 2), w: metric.backW };
    context.enqueue({
      x: back.x,
      y: transportY + Math.round((transportH - metric.btnH) / 2),
      w: back.w,
      h: metric.btnH,
      label: "‹  BACK",
      action: view.back,
    });
    return { transportH, transportY, back };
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
    rail(view, railBox, tone);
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
