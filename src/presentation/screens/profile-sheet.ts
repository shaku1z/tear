import type { ProfileScreenView, ScreenRenderContext } from "./contracts";
import { createCompactPage } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { drawBannerBand, PROFILE_HUE } from "../cosmetic-banner";
import { drawRailCard, type RailCard } from "./sheet/rail-card";
import { createSheetFrame, type Box, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion } from "./sheet/motion";
import { inkOn, paperFor } from "./sheet/palette";
import { drawRaised, pill, roundRect, say, SHADE, toneOf, type Tone } from "./sheet/style";
import { channels, createPageClock, dealer, glint, halo, phaseOf } from "./sheet/juice";
import { REPLAY_IMPORT_LABEL } from "./profile-replay-list";
import { createProfilePages } from "./profile-sheet-pages";

const TAB_GLYPHS: Readonly<Record<string, string>> = { bests: "♛", replays: "▶", stats: "▦" };
const TAGLINES: Readonly<Record<string, string>> = {
  bests: "YOUR FINEST RUNS",
  replays: "EVERY RUN, KEPT TO WATCH",
  stats: "THE BLADE'S STORY IN NUMBERS",
};
const COIN = "#b87a12",
  SHARD = "#7d3fc8";
/** The identity card's height, and the gap under it. */
const CARD_H = 132,
  CARD_GAP = 18;

/** The rail's foot: achievements unlocked, a ring filling to the share of all of them. */
function achievementsCard(view: ProfileScreenView, accent: string): RailCard {
  const [unlocked = 0, total = 0] = (view.passport?.achievements ?? "")
    .split("/")
    .map((part) => Number(part.trim()) || 0);
  return {
    kicker: "ACHIEVEMENTS",
    glyph: "★",
    value: unlocked,
    label: `OF ${String(total)} UNLOCKED`,
    lines: total > 0 ? [`${String(Math.round((unlocked / total) * 100))}% of the blade's feats`] : [],
    ...(total > 0 ? { progress: unlocked / total } : {}),
    accent,
  };
}

/**
 * PROFILE on the floating sheet (the menu screens redesign, step 3). The tabs, and REPLAYS' filters,
 * are the rail. The page wears the player's banner colour (the profile purple without one) under an
 * identity card: the banner across its top with a light passing over it, the avatar in a glow, the
 * name and title, the coins and Shards, the showcase seals, achievements and the account actions.
 * Below it, BESTS (the finest run and the records), REPLAYS (the runs with their actions) or STATS
 * (the numbers and the journey) deal in. Touch layouts keep the compact page.
 */
export function createProfileSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, railBox: sheetRailBox, footerBack } = createSheetFrame(context, motion),
    pages = createProfilePages(context, motion),
    clock = createPageClock();

  function banner(view: ProfileScreenView, box: Box, tone: Tone) {
    const { canvas } = context,
      band = view.passport?.look?.banner;
    canvas.save();
    roundRect(canvas, box.x, box.y, box.w, box.h, 18);
    canvas.clip();
    if (band) drawBannerBand(canvas, band, box.x, box.y, box.w, 10);
    else {
      canvas.fillStyle = tone.accent;
      canvas.fillRect(box.x, box.y, box.w, 10);
    }
    // A light passing along the banner every few seconds.
    if (!context.reducedMotion) {
      const sweep = ((context.time * 0.22) % 1.6) - 0.3,
        at = box.x + sweep * box.w,
        light = canvas.createLinearGradient(at - 120, 0, at + 120, 0);
      light.addColorStop(0, "rgba(255, 255, 255, 0)");
      light.addColorStop(0.5, "rgba(255, 255, 255, 0.55)");
      light.addColorStop(1, "rgba(255, 255, 255, 0)");
      canvas.fillStyle = light;
      canvas.fillRect(box.x, box.y, box.w, 10);
    }
    canvas.restore();
  }

  function avatar(view: ProfileScreenView, x: number, y: number, tone: Tone, landed: number) {
    const { canvas } = context,
      rgb = tone.palette.accent.map((value) => String(Math.round(value))).join(", "),
      breathe = context.reducedMotion ? 0 : Math.sin(context.time * 1.8) * 0.06;
    halo(canvas, x + 38, y + 38, 62, rgb, (0.26 + breathe) * landed);
    context.ui.avatar(canvas, x, y, 76);
    const dotX = x + 72,
      dotY = y + 6,
      online = view.signedIn ? "#2f9e6b" : "#8a93a6";
    if (view.signedIn && !context.reducedMotion) {
      const pulse = (context.time * 0.7) % 1;
      canvas.save();
      canvas.globalAlpha *= (1 - pulse) * 0.6;
      canvas.strokeStyle = online;
      canvas.lineWidth = 2;
      canvas.beginPath();
      canvas.arc(dotX, dotY, 7 + pulse * 10, 0, Math.PI * 2);
      canvas.stroke();
      canvas.restore();
    }
    canvas.save();
    canvas.beginPath();
    canvas.arc(dotX, dotY, 7, 0, Math.PI * 2);
    canvas.fillStyle = online;
    canvas.fill();
    canvas.strokeStyle = "#ffffff";
    canvas.lineWidth = 2;
    canvas.stroke();
    canvas.restore();
  }

  /** The account actions at the card's right end; returns their column's left edge. */
  function account(view: ProfileScreenView, right: number, top: number, tone: Tone): number {
    const passport = view.passport;
    if (!passport) return right;
    const enqueue = (control: Parameters<ScreenRenderContext["enqueue"]>[0]) => {
      context.enqueue(control);
    };
    let left = right;
    if (passport.renameLabel)
      left = Math.min(
        left,
        right -
          pill(context, enqueue, tone, {
            x: right,
            y: top + 24,
            h: 36,
            label: passport.renameLabel,
            action: { type: "profile.rename" },
            kind: "outline",
            size: 13,
            align: "right",
            enabled: passport.canRename,
          }),
      );
    const lower = passport.renameLabel ? top + 72 : top + 46;
    if (passport.canSignOut)
      left = Math.min(
        left,
        right -
          pill(context, enqueue, tone, {
            x: right,
            y: lower,
            h: 36,
            label: "SIGN OUT",
            action: { type: "profile.signOut" },
            kind: "quiet",
            size: 13,
            align: "right",
          }),
      );
    else if (passport.canSignIn)
      left = Math.min(
        left,
        right -
          pill(context, enqueue, tone, {
            x: right,
            y: lower,
            h: 40,
            label: passport.signInLabel ?? "SIGN IN",
            action: { type: "profile.signIn" },
            kind: "solid",
            size: 14,
            align: "right",
          }),
      );
    return left;
  }

  function identity(view: ProfileScreenView, box: Box, tone: Tone, age: number) {
    const { canvas } = context,
      landed = dealer(context, age)(0, 0.5),
      passport = view.passport,
      look = passport?.look;
    drawRaised(canvas, box, context.pixelScale, {
      radius: 18,
      fill: "rgba(255, 255, 255, 0.94)",
      shadow: SHADE,
      alpha: 0.1,
      blur: 20,
      offsetY: 6,
      stroke: "rgba(255, 255, 255, 1)",
    });
    banner(view, box, tone);
    avatar(view, box.x + 26, box.y + 32, tone, landed);
    const textX = box.x + 132,
      accountLeft = account(view, box.x + box.w - 24, box.y, tone);
    // The achievements pill and the showcase seals, leftwards from the account actions.
    let zone = accountLeft - 20;
    if (passport) {
      zone -= pill(
        context,
        (control) => {
          context.enqueue(control);
        },
        tone,
        {
          x: zone,
          y: box.y + 48,
          h: 40,
          label: `★ ${passport.achievements}`,
          action: { type: "profile.openAchievements" },
          kind: "outline",
          size: 14,
          align: "right",
        },
      );
      zone -= 22;
      const seals = passport.showcases;
      seals.forEach((seal, index) => {
        const cx = zone - (seals.length - index) * 44 + 22,
          cy = box.y + 68,
          appear = dealer(context, age)(0.2 + index * 0.08, 0.4),
          phase = phaseOf(`${seal.glyph}:${String(index)}`);
        canvas.save();
        canvas.globalAlpha *= appear;
        halo(
          canvas,
          cx,
          cy,
          26,
          channels(seal.color, "176, 108, 255"),
          0.22 + Math.sin(context.time * 1.6 + phase * 6) * 0.06,
        );
        context.ui.seal(canvas, cx, cy, 15 * (0.5 + 0.5 * appear), seal.color, seal.glyph, false);
        if (!context.reducedMotion)
          glint(canvas, cx + 11, cy - 13, 4, "#ffffff", Math.max(0, Math.sin(context.time * 1.2 + phase * 6)));
        canvas.restore();
      });
      zone -= seals.length * 44 + 16;
    }
    const textW = zone - textX,
      title = look?.title;
    say(context, view.name.toUpperCase(), textX, box.y + (title === undefined ? 62 : 56), {
      size: 30,
      weight: 700,
      color: tone.ink,
      max: textW,
    });
    if (title !== undefined)
      say(context, title, textX, box.y + 78, { size: 12, weight: 700, color: tone.accent, track: 1.5, max: textW });
    if (view.cloudStatus)
      say(context, view.cloudStatus, textX, box.y + (title === undefined ? 86 : 98), {
        size: 12,
        color: tone.muted,
        max: textW,
      });
    if (!passport) return;
    // The balances count up as the card lands.
    const count = (value: number) => Math.round(value * landed).toLocaleString("en-US"),
      coinY = box.y + 118,
      coinW = say(context, `◆ ${count(passport.coins)}`, textX, coinY, {
        size: 15,
        weight: 700,
        color: inkOn(COIN, tone.palette.bottom, tone.accent),
      });
    say(context, `⬡ ${count(passport.shards)}`, textX + coinW + 22, coinY, {
      size: 15,
      weight: 700,
      color: inkOn(SHARD, tone.palette.bottom, tone.accent),
    });
  }

  return function profile(view: ProfileScreenView): void {
    const facts = screenFloatingSheet("profile") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      colour = view.passport?.look?.banner?.colors[1] ?? view.passport?.look?.banner?.colors[0] ?? PROFILE_HUE,
      filter = view.replayFilters?.find((entry) => entry.selected === true)?.id ?? "",
      { settle, palette } = motion.frame(context, `profile:${view.tab}`, paperFor(colour)),
      tone = toneOf(palette),
      age = clock(context, `${view.tab}:${filter}`),
      deal = dealer(context, age);
    surface(sheet, palette, undefined);
    const railBox = sheetRailBox(sheet),
      entries: SheetRailEntry[] = [
        ...view.tabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          group: "tabs",
          selected: tab.selected === true || tab.id === view.tab,
          glyph: TAB_GLYPHS[tab.id] ?? "◆",
          action: { type: "profile.selectTab", id: tab.id } as const,
        })),
        ...(view.tab === "replays" ? (view.replayFilters ?? []) : []).map((entry) => ({
          id: `filter:${entry.id}`,
          label: entry.label,
          group: "filters",
          selected: entry.selected === true,
          glyph: entry.id === "pinned" ? "★" : entry.id === "bests" ? "♛" : "◇",
          action: { type: "profile.filterReplays", id: entry.id } as const,
        })),
      ];
    const free = rail(railBox, tone, entries, { filters: "SHOW" });
    drawRailCard(context, free, tone, achievementsCard(view, tone.accent), age);
    const x = railBox.x + railBox.w + 40,
      right = sheet.x + sheet.w - 48;
    const { transportY } = footerBack({ type: "navigate.back" }, sheet);
    const { canvas } = context;
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    say(context, `PROFILE  ·  ${TAGLINES[view.tab] ?? ""}`, x, sheet.y + 46, {
      size: 13,
      weight: 700,
      color: tone.muted,
      track: 2,
    });
    if (view.tab === "replays" && view.canImport === true)
      pill(
        context,
        (control) => {
          context.enqueue(control);
        },
        tone,
        {
          x: right,
          y: sheet.y + 22,
          h: 34,
          label: REPLAY_IMPORT_LABEL,
          action: { type: "profile.importReplay" },
          kind: "outline",
          size: 12,
          align: "right",
        },
      );
    const card = { x, y: sheet.y + 66, w: right - x, h: CARD_H };
    // The card counts up once, on opening the screen; changing tabs leaves it be.
    identity(view, card, tone, context.enterSeconds);
    const top = card.y + CARD_H + CARD_GAP,
      region = { left: x, width: right - x, top, bottom: transportY - 8 },
      blocks =
        view.tab === "replays"
          ? pages.replays(view, x, right - x, tone, deal)
          : view.tab === "stats"
            ? pages.stats(view, x, right - x, tone, deal)
            : pages.bests(view, x, right - x, tone, deal);
    kit.scroll(region, blocks, 12);
    canvas.restore();
  };
}
