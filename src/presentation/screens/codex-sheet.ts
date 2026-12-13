import type { CardView, CodexScreenView, ScreenRenderContext } from "./contracts";
import type { ScrollBlock, ScrollView } from "./compact-page";
import { createCompactPage } from "./compact-page";
import { screenFloatingSheet } from "../../domain/screen-catalog";
import { floatingSheetRect } from "../shop-layout";
import { CODEX_BROWSER_GRID, SPECIAL_ABILITY_COLOR, STORY_ENTRY_PITCH } from "../codex-snapshots";
import { createSheetFrame, type SheetRailEntry } from "./sheet/frame";
import { createSheetMotion, type SheetMotion } from "./sheet/motion";
import { inkOn, paperFor } from "./sheet/palette";
import { drawRaised, hovered, pill, roundRect, say, sayLines, SHADE, toneOf, type Tone } from "./sheet/style";
import { channels, createPageClock, dealer, glint, phaseOf, type Deal } from "./sheet/juice";
import { createCodexInspectors, type Box } from "./codex-inspectors";
import { createCodexPages } from "./codex-sheet-pages";

/** The tabs' glyphs in the rail. */
const TAB_GLYPHS: Readonly<Record<string, string>> = { abilities: "✦", bestiary: "☠", story: "❧", guide: "⌘" };
/** What each tab is, under its title. */
const TAGLINES: Readonly<Record<string, string>> = {
  abilities: "EVERY POWER A RUN CAN OFFER",
  bestiary: "EVERY FOE, AND HOW TO BEAT IT",
  story: "THE ADVENTURE, PAGE BY PAGE",
  guide: "HOW TO WIELD THE BLADE",
};
const FILTER_TITLES: Readonly<Record<string, string>> = { abilities: "CATEGORY", bestiary: "FAMILY" };
const UNIQUE = "#7a5cd6";
const COLUMN_GAP = 14,
  INSPECTOR_GAP = 28,
  ROW_STEP = 0.05;

const titled = (label: string): string => label.charAt(0) + label.slice(1).toLowerCase();

/** The browse cards: an ability or a creature, raised, in its colour, dealt in row by row. */
function createBrowseCards(context: ScreenRenderContext, motion: SheetMotion) {
  const { cardHeight: h } = CODEX_BROWSER_GRID;

  function shell(card: CardView, x: number, y: number, w: number, selected: boolean, accent: string, landed: number) {
    const { canvas } = context,
      lift = motion.lift(context, `codex:${card.id}`, hovered(context, x, y, w, h)),
      top = y - lift * 3 + (1 - landed) * 16;
    drawRaised(canvas, { x, y: top, w, h }, context.pixelScale, {
      radius: 14,
      fill: selected ? "rgba(255, 255, 255, 1)" : "rgba(255, 255, 255, 0.86)",
      shadow: SHADE,
      alpha: (selected ? 0.16 : 0.08) + lift * 0.1,
      blur: 12 + lift * 12,
      offsetY: 3 + lift * 5,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    roundRect(canvas, x, top, w, h, 14);
    canvas.clip();
    canvas.fillStyle = accent;
    canvas.fillRect(x, top, (selected ? 6 : 4) + lift * 2, h);
    canvas.restore();
    if (selected) {
      canvas.save();
      roundRect(canvas, x + 1, top + 1, w - 2, h - 2, 13);
      canvas.strokeStyle = accent;
      canvas.lineWidth = 2;
      canvas.stroke();
      canvas.restore();
    }
    return top;
  }

  function ability(card: CardView, x: number, y: number, w: number, selected: boolean, tone: Tone, landed: number) {
    const paper = tone.palette.bottom,
      accent = inkOn(card.accent, paper, tone.accent),
      top = shell(card, x, y, w, selected, accent, landed),
      tiers = card.tierCount ?? 1,
      special = tiers > 1,
      unique = card.badge?.includes("UNIQUE") === true,
      badgeInk = special ? inkOn(SPECIAL_ABILITY_COLOR, paper, accent) : unique ? UNIQUE : tone.muted,
      badgeW = say(context, card.badge ?? "", x + 20, top + 24, { size: 12, weight: 700, color: badgeInk, track: 1 });
    if (special && !context.reducedMotion) {
      const twinkle = Math.max(0, Math.sin(context.time * 1.6 + phaseOf(card.id) * 6));
      glint(context.canvas, x + 24 + badgeW, top + 14, 4, SPECIAL_ABILITY_COLOR, twinkle);
    }
    say(context, special ? `${String(tiers)} TIERS` : (card.category ?? ""), x + w - 16, top + 24, {
      size: 11,
      weight: 700,
      color: special ? tone.muted : accent,
      align: "right",
    });
    say(context, card.label, x + 20, top + 50, { size: 17, weight: 700, color: tone.ink, max: w - 36 });
    sayLines(context, card.description ?? "", x + 20, top + 70, w - 36, {
      size: 12,
      color: tone.muted,
      lineHeight: 15,
      maxLines: 2,
    });
  }

  function creature(card: CardView, x: number, y: number, w: number, selected: boolean, tone: Tone, landed: number) {
    const { canvas } = context,
      accent = inkOn(card.accent, tone.palette.bottom, tone.accent),
      top = shell(card, x, y, w, selected, accent, landed),
      tile = { x: x + 12, y: top + 10, w: h - 20, h: h - 20 };
    canvas.save();
    roundRect(canvas, tile.x, tile.y, tile.w, tile.h, 10);
    canvas.fillStyle = card.accent === undefined ? tone.wash : `rgba(${channels(card.accent, "50, 142, 145")}, 0.12)`;
    canvas.fill();
    canvas.restore();
    // The live portrait draws on its own, past the card's fade: it appears once the card has landed.
    if (card.previewId && landed > 0.85) context.renderPreview?.(card.previewId, tile);
    const left = tile.x + tile.w + 14,
      right = x + w - 16;
    say(context, card.boss ? "BOSS" : (card.badge ?? ""), left, top + 26, {
      size: 11,
      weight: 700,
      color: accent,
      track: 1,
    });
    const health = card.stats?.find((stat) => stat.label === "HP");
    if (health) say(context, `${health.value} HP`, right, top + 26, { size: 11, color: tone.muted, align: "right" });
    say(context, card.label, left, top + 52, { size: 17, weight: 700, color: tone.ink, max: right - left });
    const role = card.category ?? "",
      prefix = card.badge === undefined ? "" : `${card.badge} · `;
    say(context, role.startsWith(prefix) ? role.slice(prefix.length) : role, left, top + 74, {
      size: 11,
      color: tone.muted,
      max: right - left,
    });
  }

  /** The cards two to a row; each row is a block, so the page rests on whole rows. */
  return function rows(
    view: CodexScreenView,
    x: number,
    w: number,
    selectedId: string | undefined,
    tone: Tone,
    deal: Deal,
  ): ScrollBlock[] {
    const cardW = (w - COLUMN_GAP) / 2,
      out: ScrollBlock[] = [];
    for (let index = 0; index < view.cards.length; index += 2) {
      const pair = view.cards.slice(index, index + 2),
        delay = 0.08 + Math.min(8, index / 2) * ROW_STEP;
      out.push({
        height: h,
        draw: (y: number, scroll: ScrollView) => {
          const { canvas } = context,
            landed = deal(delay);
          canvas.save();
          canvas.globalAlpha *= landed;
          pair.forEach((card, column) => {
            const cx = x + column * (cardW + COLUMN_GAP),
              selected = card.id === selectedId;
            if (view.tab === "bestiary") creature(card, cx, y, cardW, selected, tone, landed);
            else ability(card, cx, y, cardW, selected, tone, landed);
            scroll.enqueue({
              x: cx,
              y,
              w: cardW,
              h,
              label: card.label,
              selected,
              hiddenBox: true,
              action: { type: "codex.inspect", id: card.id },
            });
          });
          canvas.restore();
        },
      });
    }
    return out;
  };
}

/**
 * THE CODEX on the floating sheet (the menu screens redesign, step 3). The four tabs and the
 * current tab's categories are the rail, each category in its colour; choosing one washes the page
 * in it. ABILITIES and BESTIARY browse raised cards two to a row beside a large inspector of the
 * chosen entry, which slides in as the choice changes; STORY reads as chapter cards and GUIDE as two
 * panels. Every page deals in. The snapshot keeps the scroll on whole rows and reveals the chosen
 * entry (`CODEX_BROWSER_GRID`, `STORY_ENTRY_PITCH`). Touch layouts keep the compact page.
 */
export function createCodexSheet(context: ScreenRenderContext) {
  const kit = createCompactPage(context),
    motion = createSheetMotion(),
    { surface, rail, railBox: sheetRailBox, footerBack } = createSheetFrame(context, motion),
    rows = createBrowseCards(context, motion),
    inspectors = createCodexInspectors(context),
    pages = createCodexPages(context, motion),
    clock = createPageClock();

  function header(
    view: CodexScreenView,
    filter: string | undefined,
    x: number,
    right: number,
    top: number,
    tone: Tone,
  ) {
    const tab = view.tabs.find((entry) => entry.selected === true)?.label ?? "CODEX";
    say(context, `CODEX  ·  ${TAGLINES[view.tab] ?? ""}`, x, top + 46, {
      size: 13,
      weight: 700,
      color: tone.muted,
      track: 2,
    });
    say(context, titled(filter ?? tab), x, top + 96, { size: 40, weight: 700, color: tone.ink });
    const count = view.story?.length ?? view.cards.length;
    if (view.tab === "abilities")
      pill(
        context,
        (control) => {
          context.enqueue(control);
        },
        tone,
        {
          x: right,
          y: top + 38,
          h: 36,
          label: `SORT: ${(view.sort ?? "category").toUpperCase()}`,
          action: { type: "codex.cycleSort" },
          kind: "outline",
          size: 13,
          align: "right",
        },
      );
    if (view.tab !== "guide")
      say(context, `${String(count)} ${view.tab === "story" ? "PAGES" : "ENTRIES"}`, right, top + 104, {
        size: 13,
        weight: 700,
        color: tone.muted,
        align: "right",
        track: 1,
      });
  }

  return function codex(view: CodexScreenView): void {
    const facts = screenFloatingSheet("codex") ?? { width: 1437, height: 820 },
      sheet = floatingSheetRect(facts, context.width, context.height),
      filter = view.filters?.find((entry) => entry.id === view.filter),
      colour = filter !== undefined && filter.id !== "all" ? filter.accent : undefined,
      { settle, palette } = motion.frame(context, `codex:${view.tab}:${view.filter ?? ""}`, paperFor(colour)),
      tone = toneOf(palette),
      deal = dealer(context, clock(context, `${view.tab}:${view.filter ?? ""}:${view.sort ?? ""}`));
    surface(sheet, palette, undefined);
    const railBox = sheetRailBox(sheet),
      entries: SheetRailEntry[] = [
        ...view.tabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          group: "tabs",
          selected: tab.selected === true,
          glyph: TAB_GLYPHS[tab.id] ?? "◆",
          action: { type: "codex.selectTab", id: tab.id } as const,
        })),
        ...(view.tab === "abilities" || view.tab === "bestiary" ? (view.filters ?? []) : []).map((entry) => ({
          id: `filter:${entry.id}`,
          label: entry.label.toUpperCase(),
          group: "filters",
          selected: entry.id === view.filter,
          glyph: entry.id === "all" ? "◇" : "◆",
          ...(entry.accent === undefined ? {} : { accent: inkOn(entry.accent, palette.bottom, tone.accent) }),
          action: { type: "codex.selectFilter", id: entry.id } as const,
        })),
      ];
    rail(railBox, tone, entries, { filters: FILTER_TITLES[view.tab] ?? "" });
    const x = railBox.x + railBox.w + 40,
      right = sheet.x + sheet.w - 48;
    const { transportY } = footerBack({ type: "navigate.back" }, sheet);
    const { canvas } = context,
      // Six rows of cards (602 px) fit between the header and the footer.
      region = { top: sheet.y + 128, bottom: transportY - 8 };
    canvas.save();
    canvas.globalAlpha = 0.25 + 0.75 * settle;
    canvas.translate(0, (1 - settle) * 18);
    header(view, filter === undefined || filter.id === "all" ? undefined : filter.label, x, right, sheet.y, tone);
    if (view.tab === "abilities" || view.tab === "bestiary") {
      const gridW = Math.round((right - x - INSPECTOR_GAP) * 0.55),
        { cardHeight, rowGap, rows: shown } = CODEX_BROWSER_GRID,
        selected = view.tab === "abilities" ? view.ability : view.creature,
        box: Box = {
          x: x + gridW + INSPECTOR_GAP,
          y: region.top,
          w: right - (x + gridW + INSPECTOR_GAP),
          h: shown * (cardHeight + rowGap) - rowGap,
        };
      kit.scroll(
        { left: x, width: gridW, top: region.top, bottom: region.bottom },
        rows(view, x, gridW, selected?.id, tone, deal),
        rowGap,
      );
      if (view.tab === "abilities") inspectors.ability(view.ability, box, tone, deal);
      else inspectors.creature(view.creature, box, tone, deal);
    } else if (view.story) {
      kit.scroll(
        { left: x, width: right - x, top: region.top, bottom: region.bottom },
        pages.story(view.story, x, right - x, tone, deal),
        STORY_ENTRY_PITCH - pages.storyHeight,
      );
    } else if (view.guide)
      pages.guide(view.guide, { x, y: region.top, w: right - x, h: region.bottom - region.top }, tone, deal);
    canvas.restore();
  };
}
