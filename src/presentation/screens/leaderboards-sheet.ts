import type { LeaderboardsScreenView, ReplayView, ScreenRenderContext } from "./contracts";
import { createCompactPage, type ScrollBlock, type ScrollView } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { createSheetFrame, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion, type SheetMotion } from "./sheet/motion";
import { inkOn, paperFor } from "./sheet/palette";
import { drawRaised, hovered, pill, roundRect, say, SHADE, toneOf, type Tone } from "./sheet/style";
import { accentChannels, channels, createPageClock, dealer, glint, halo, type Deal } from "./sheet/juice";
import { createReplayCards, REPLAY_CARD_H } from "./sheet/replay-card";
import { noticeBlock, type Notice } from "./sheet/notice";
import { LEADERBOARD_HUE, leaderboardState } from "./leaderboard-states";

type PodiumEntry = NonNullable<LeaderboardsScreenView["podium"]>[number];

const TAB_GLYPHS: Readonly<Record<string, string>> = { global: "◎", feed: "▶" };
/** The podium's order across the page (second, first, third) and each place's height. */
const PODIUM = [
  { index: 1, h: 142, delay: 0.08 },
  { index: 0, h: 166, delay: 0.3 },
  { index: 2, h: 128, delay: 0.16 },
] as const;
const PODIUM_H = 192,
  PODIUM_GAP = 18,
  ROW_H = 44,
  ROW_STEP = 0.04;
const DEFAULT_HEADINGS = Object.freeze({ count: "WAVE", time: "TIME", score: "SCORE" });

const titled = (label: string): string =>
  label
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

/** The ranked board: a podium that lands second and third first, then first; the table; the player's rank. */
function createRankedBoard(context: ScreenRenderContext, motion: SheetMotion) {
  function podiumCard(
    entry: PodiumEntry,
    x: number,
    y: number,
    w: number,
    h: number,
    tone: Tone,
    view: ScrollView,
    landed: number,
  ) {
    const { canvas } = context,
      lift = motion.lift(context, `podium:${String(entry.rank)}`, hovered(context, x, y, w, h)),
      first = entry.rank === 1,
      // First drops in from above; the others rise.
      top = y - lift * 4 + (first ? -(1 - landed) * 34 : (1 - landed) * 18),
      medal = inkOn(entry.color, tone.palette.bottom, tone.accent),
      rgb = channels(entry.color, "224, 163, 38");
    canvas.save();
    canvas.globalAlpha *= landed;
    if (first) halo(canvas, x + w / 2, top + h / 2, w * 0.7, rgb, 0.28 + Math.sin(context.time * 1.6) * 0.05);
    drawRaised(canvas, { x, y: top, w, h }, context.pixelScale, {
      radius: 18,
      fill: "rgba(255, 255, 255, 0.95)",
      shadow: SHADE,
      alpha: (first ? 0.16 : 0.1) + lift * 0.1,
      blur: 16 + lift * 12,
      offsetY: 5 + lift * 5,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    roundRect(canvas, x, top, w, h, 18);
    canvas.clip();
    const wash = canvas.createLinearGradient(0, top, 0, top + h);
    wash.addColorStop(0, `rgba(${rgb}, 0.26)`);
    wash.addColorStop(1, `rgba(${rgb}, 0.02)`);
    canvas.fillStyle = wash;
    canvas.fillRect(x, top, w, h);
    canvas.fillStyle = entry.color;
    canvas.fillRect(x, top, w, 6);
    canvas.restore();
    const numeral = String(entry.rank);
    say(context, numeral, x + 22, top + h - 30, { size: first ? 64 : 50, weight: 700, color: medal });
    if (first) {
      say(context, "♛", x + w - 30, top + 42, { size: 26, color: medal, align: "center" });
      if (!context.reducedMotion) {
        glint(canvas, x + w - 16, top + 22, 6, "#ffffff", Math.max(0, Math.sin(context.time * 1.5)));
        glint(canvas, x + w - 46, top + 30, 4, "#ffffff", Math.max(0, Math.sin(context.time * 1.5 + 2)));
      }
    }
    const textX = x + (first ? 82 : 70),
      textW = x + w - textX - (entry.replayId ? 60 : 18);
    say(context, entry.name + (entry.mine === true ? " (you)" : ""), textX, top + h - 58, {
      size: first ? 20 : 17,
      weight: 700,
      color: entry.mine === true ? tone.accent : tone.ink,
      max: textW,
    });
    context.ui.textBox(canvas, entry.detail, textX, top + h - 36, textW, {
      size: 12,
      maxLines: 1,
      alpha: 0.7,
    });
    if (entry.replayId)
      pill(
        context,
        (control) => {
          view.enqueue({ ...control, y: y + h - 52 });
        },
        tone,
        {
          x: x + w - 14,
          y: top + h - 52,
          w: 40,
          h: 36,
          label: "▶",
          action: { type: "leaderboards.watchReplay", id: entry.replayId },
          kind: "solid",
          size: 14,
          align: "right",
        },
      );
    canvas.restore();
  }

  function columns(x: number, w: number) {
    const right = x + w;
    return {
      rank: x + 22,
      player: x + 78,
      watch: right - 400,
      wave: right - 300,
      time: right - 170,
      score: right - 24,
    };
  }

  function rankRow(
    row: ReplayView,
    index: number,
    x: number,
    y: number,
    w: number,
    tone: Tone,
    view: ScrollView,
    landed: number,
  ) {
    const { canvas } = context,
      at = columns(x, w),
      mine = row.mine === true,
      lift = motion.lift(context, `rank:${row.id}`, hovered(context, x, y, w, ROW_H)),
      top = y - lift * 2 + (1 - landed) * 12;
    canvas.save();
    canvas.globalAlpha *= landed;
    if (mine) halo(canvas, x + w / 2, top + ROW_H / 2, w * 0.4, accentChannels(tone), 0.18);
    drawRaised(canvas, { x, y: top, w, h: ROW_H }, context.pixelScale, {
      radius: 12,
      fill: mine ? "rgba(255, 255, 255, 0.98)" : "rgba(255, 255, 255, 0.78)",
      shadow: SHADE,
      alpha: (mine ? 0.12 : 0.05) + lift * 0.08,
      blur: 10 + lift * 8,
      offsetY: 2 + lift * 4,
    });
    if (mine) {
      canvas.save();
      roundRect(canvas, x, top, w, ROW_H, 12);
      canvas.clip();
      canvas.fillStyle = tone.accent;
      canvas.fillRect(x, top, 5, ROW_H);
      canvas.restore();
    }
    const baseline = top + 28;
    say(context, String(row.rank ?? index + 4), at.rank, baseline, { size: 15, weight: 700, color: tone.muted });
    say(context, row.title, at.player, baseline, {
      size: 16,
      weight: mine ? 700 : 500,
      color: mine ? tone.accent : tone.ink,
      max: at.watch - at.player - 16,
    });
    if (row.available === true)
      pill(
        context,
        (control) => {
          view.enqueue({ ...control, y: y + 6 });
        },
        tone,
        {
          x: at.watch,
          y: top + 6,
          w: 46,
          h: 32,
          label: "▶",
          action: { type: "leaderboards.watchReplay", id: row.id },
          kind: "outline",
          size: 12,
        },
      );
    say(context, row.wave ?? "0", at.wave, baseline, { size: 15, color: tone.ink, align: "right" });
    say(context, row.time ?? "", at.time, baseline, { size: 15, color: tone.muted, align: "right" });
    say(context, row.score ?? "0", at.score, baseline, { size: 16, weight: 700, color: tone.ink, align: "right" });
    canvas.restore();
  }

  return function ranked(view: LeaderboardsScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const podium = (view.podium ?? []).slice(0, 3),
      headings = view.headings ?? DEFAULT_HEADINGS,
      at = columns(x, w),
      cardW = (w - PODIUM_GAP * 2) / 3,
      blocks: ScrollBlock[] = [
        {
          height: PODIUM_H,
          draw: (y, scroll) => {
            PODIUM.forEach((place, column) => {
              const entry = podium[place.index];
              if (entry)
                podiumCard(
                  entry,
                  x + column * (cardW + PODIUM_GAP),
                  y + PODIUM_H - 8 - place.h,
                  cardW,
                  place.h,
                  tone,
                  scroll,
                  deal(place.delay, 0.5),
                );
            });
          },
        },
      ];
    if (view.message)
      blocks.push({
        height: 26,
        draw: (y) => {
          say(context, view.message ?? "", x + w / 2, y + 18, { size: 13, color: tone.muted, align: "center", max: w });
        },
      });
    if (view.rows.length > 0)
      blocks.push({
        height: 22,
        draw: (y) => {
          const style = { size: 11, weight: 700, color: tone.muted, track: 1.5 } as const;
          say(context, "#", at.rank, y + 14, style);
          say(context, "PLAYER", at.player, y + 14, style);
          say(context, headings.count, at.wave, y + 14, { ...style, align: "right" });
          say(context, headings.time, at.time, y + 14, { ...style, align: "right" });
          say(context, headings.score, at.score, y + 14, { ...style, align: "right" });
        },
      });
    view.rows.forEach((row, index) => {
      const delay = 0.42 + Math.min(10, index) * ROW_STEP;
      blocks.push({
        height: ROW_H,
        draw: (y, scroll) => {
          rankRow(row, index, x, y, w, tone, scroll, deal(delay));
        },
      });
    });
    if (view.ownRank)
      blocks.push({
        height: 44,
        draw: (y) => {
          const text = view.ownRank ?? "",
            landed = deal(0.5);
          const { canvas } = context;
          canvas.save();
          canvas.globalAlpha *= landed;
          roundRect(canvas, x + w / 2 - 260, y + 6, 520, 34, 17);
          canvas.fillStyle = tone.wash;
          canvas.fill();
          say(context, text.toUpperCase(), x + w / 2, y + 28, {
            size: 13,
            weight: 700,
            color: tone.accent,
            align: "center",
            track: 1,
            max: 490,
          });
          canvas.restore();
        },
      });
    return blocks;
  };
}

/**
 * LEADERBOARDS on the floating sheet (the menu screens redesign, step 3). GLOBAL and FEED, the
 * boards and the difficulties are the rail, each difficulty in its colour, which washes the page
 * when chosen. GLOBAL shows a podium (second and third land, then first drops in under its crown),
 * the ranked table dealt in row by row with the player's own row lit, and the player's rank. FEED
 * lists published runs as replay cards. A board that needs an account, is loading, cannot be
 * reached or is empty shows a notice. Touch layouts keep the compact page.
 */
export function createLeaderboardsSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, railBox: sheetRailBox, footerBack } = createSheetFrame(context, motion),
    ranked = createRankedBoard(context, motion),
    replayCard = createReplayCards(context, motion),
    clock = createPageClock();

  function feed(view: LeaderboardsScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    return view.rows.map((row, index) => ({
      height: REPLAY_CARD_H,
      draw: (y: number, scroll: ScrollView) => {
        const { canvas } = context,
          landed = deal(0.08 + Math.min(8, index) * 0.05),
          color = row.badge ? inkOn(LEADERBOARD_HUE, tone.palette.bottom, tone.accent) : tone.accent;
        canvas.save();
        canvas.globalAlpha *= landed;
        const top = replayCard(row, x, y, w, { tone, color, landed, reserve: 170, view: scroll });
        pill(
          context,
          (control) => {
            scroll.enqueue({ ...control, y: y + 22 });
          },
          tone,
          {
            x: x + w - 18,
            y: top + 22,
            w: 132,
            h: 40,
            label: "▶  WATCH",
            action: { type: "leaderboards.watchReplay", id: row.id },
            kind: "solid",
            size: 13,
            align: "right",
            enabled: row.available === true,
          },
        );
        canvas.restore();
      },
    }));
  }

  function header(view: LeaderboardsScreenView, onFeed: boolean, x: number, right: number, top: number, tone: Tone) {
    const board = view.boards?.find((entry) => entry.selected === true)?.label,
      difficulty = view.difficulties?.find((entry) => entry.selected === true)?.label;
    say(
      context,
      `LEADERBOARDS  ·  ${onFeed ? "PUBLISHED RUNS FROM EVERY BLADE" : "THE WORLD'S FINEST RUNS"}`,
      x,
      top + 46,
      {
        size: 13,
        weight: 700,
        color: tone.muted,
        track: 2,
      },
    );
    const title = onFeed
      ? "Feed"
      : [board, difficulty]
          .filter((part) => part !== undefined)
          .map(titled)
          .join("  ·  ");
    say(context, title || "Leaderboards", x, top + 96, {
      size: 40,
      weight: 700,
      color: tone.ink,
      max: right - x - 200,
    });
    const count = view.rows.length + (view.podium?.length ?? 0);
    if (count > 0)
      say(context, `${String(count)} ${onFeed ? "RUNS" : "RANKED"}`, right, top + 104, {
        size: 13,
        weight: 700,
        color: tone.muted,
        align: "right",
        track: 1,
      });
  }

  return function leaderboards(view: LeaderboardsScreenView): void {
    const facts = screenFloatingSheet("leaderboards") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      onFeed = !view.boards,
      difficulty = view.difficulties?.find((entry) => entry.selected === true),
      colour = onFeed ? LEADERBOARD_HUE : (difficulty?.accent ?? LEADERBOARD_HUE),
      boardKey = `${view.tab}:${view.boards?.find((entry) => entry.selected === true)?.id ?? ""}:${difficulty?.id ?? ""}`,
      { settle, palette } = motion.frame(context, `leaderboards:${view.tab}:${difficulty?.id ?? ""}`, paperFor(colour)),
      tone = toneOf(palette),
      state = leaderboardState(view, onFeed),
      deal = dealer(context, clock(context, `${boardKey}:${state?.status ?? "ready"}`));
    surface(sheet, palette, undefined);
    const railBox = sheetRailBox(sheet),
      entries: SheetRailEntry[] = [
        ...view.tabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          group: "tabs",
          selected: tab.selected === true || tab.id === view.tab,
          glyph: TAB_GLYPHS[tab.id] ?? "◆",
          action: { type: "leaderboards.selectTab", id: tab.id } as const,
        })),
        ...(view.boards ?? []).map((entry) => ({
          id: `board:${entry.id}`,
          label: entry.label,
          group: "boards",
          selected: entry.selected === true,
          glyph: entry.id.includes("fastest") ? "◴" : "◆",
          action: { type: "leaderboards.selectBoard", id: `board:${entry.id}` } as const,
        })),
        ...(view.difficulties ?? []).map((entry) => ({
          id: `difficulty:${entry.id}`,
          label: entry.label,
          group: "difficulties",
          selected: entry.selected === true,
          glyph: "◆",
          ...(entry.accent === undefined ? {} : { accent: inkOn(entry.accent, palette.bottom, tone.accent) }),
          action: { type: "leaderboards.selectBoard", id: `difficulty:${entry.id}` } as const,
        })),
      ];
    rail(railBox, tone, entries, { boards: "BOARD", difficulties: "DIFFICULTY" });
    const x = railBox.x + railBox.w + 40,
      right = sheet.x + sheet.w - 48;
    const { transportY } = footerBack({ type: "navigate.back" }, sheet);
    const { canvas } = context;
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    header(view, onFeed, x, right, sheet.y, tone);
    const region = { left: x, width: right - x, top: sheet.y + 132, bottom: transportY - 8 };
    let blocks: ScrollBlock[];
    if (state) {
      const notice: Notice = {
        glyph: state.glyph,
        line: state.line,
        detail: state.detail,
        busy: state.status === "loading",
        cta:
          state.status === "signin"
            ? { label: "SIGN IN VIA PROFILE", action: { type: "navigate", to: "profile", tab: "bests" } }
            : undefined,
      };
      blocks = [noticeBlock(context, notice, x, right - x, tone, deal)];
    } else blocks = onFeed ? feed(view, x, right - x, tone, deal) : ranked(view, x, right - x, tone, deal);
    kit.scroll(region, blocks, onFeed ? 12 : 6);
    canvas.restore();
  };
}
