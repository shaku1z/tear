import type { Rect } from "../ui-contracts";
import { codexEntryTitle, renderDesktopCodexBrowser } from "./codex-browser";
import type { CardView, CodexScreenView, ScreenRenderContext } from "./contracts";
import type { createPageFrame, PageFrame } from "./page-frame";
import { browseSurface } from "./screen-primitives";

const STAT_LABELS: Readonly<Record<string, string>> = {
  HP: "HEALTH",
  DMG: "CONTACT DAMAGE",
  TOUCH: "CONTACT DAMAGE",
  SPD: "MOVE SPEED",
};

function creatureCard(context: ScreenRenderContext, card: CardView, rect: Rect, selected: boolean): void {
  const { ui, canvas, mouse } = context;
  const { color, type, space } = ui.t;
  const { x, y, w, h } = rect;
  const accent = card.accent ?? color.accent;
  const ink = ui.readable(accent);
  const hovered = ui.pointIn(rect, mouse.x, mouse.y);
  browseSurface(context, rect, accent, selected, hovered ? 0.12 : 0.05);
  ui.spine(canvas, x + 1, y + 1, h - 2, ink, selected ? 4 : 2);

  const tile = h - 2 * space.sm;
  const preview = { x: x + space.sm, y: y + space.sm, w: tile, h: tile };
  if (card.previewId) context.renderPreview?.(card.previewId, preview);

  const left = preview.x + tile + space.sm;
  const right = x + w - space.sm;
  ui.tag(canvas, card.boss ? "BOSS" : (card.badge ?? ""), left, y + 23, ink, "left", type.micro);
  const health = card.stats?.find((stat) => stat.label === "HP");
  if (health) ui.tag(canvas, health.value + " HP", right, y + 23, color.muted, "right", type.micro);
  codexEntryTitle(context, card.label, left, y + 50, right - left, type.lead);
  const category = card.badge === undefined ? "" : card.badge + " · ";
  const roleText = card.category ?? "";
  const role = ui.fitText(
    canvas,
    roleText.startsWith(category) ? roleText.slice(category.length) : roleText,
    right - left,
    {
      size: type.micro,
      bold: true,
    },
  );
  ui.tag(canvas, role.lines[0] ?? "", left, y + 72, color.muted, "left", type.micro);
}

function creatureStats(context: ScreenRenderContext, card: CardView, rect: Rect, accent: string): void {
  const { ui, canvas } = context;
  const { x, y, w } = rect;
  const { type, color } = ui.t;
  if (!card.stats?.length) return;
  const content = ui.sectionLabel(canvas, "BASE STATS", x, y + 19, w, accent);
  card.stats.forEach(({ label, value }, index) => {
    const baseline = content + 15 + index * 30;
    ui.tag(canvas, STAT_LABELS[label] ?? label, x, baseline, color.muted, "left", type.micro);
    ui.displayText(canvas, value, x + w, baseline, type.lead, "right");
  });
}

function creatureNotes(context: ScreenRenderContext, card: CardView, rect: Rect, accent: string): void {
  const { ui, canvas } = context;
  const { x, y, w } = rect;
  const { type, space, alpha } = ui.t;
  const copy = { size: type.body, lineHeight: type.body + 4, alpha: alpha.full };
  const heading = ui.sectionLabel(canvas, "BEHAVIOR & COUNTERPLAY", x, y, w, accent);
  let cursor = heading + 8 + ui.textBox(canvas, card.description ?? "", x, heading + 8, w, copy).height;
  if (card.variants) {
    const variants = ui.sectionLabel(canvas, "VARIANTS", x, cursor + space.md, w, accent) + 4;
    cursor = variants + ui.textBox(canvas, card.variants, x, variants, w, copy).height;
  }
  if (card.boss) {
    const phase = ui.sectionLabel(canvas, "MULTI-PHASE", x, cursor + space.md, w, accent);
    ui.text(canvas, "Attacks escalate as its health falls.", x, phase + 4, type.body, "left", alpha.full);
  } else if (card.affixes?.length) {
    const top = ui.sectionLabel(canvas, "CAN ROLL", x, cursor + space.md, w, accent);
    let left = x;
    let baseline = top + 8;
    for (const affix of card.affixes) {
      const label = affix.id.toUpperCase();
      canvas.font = ui.font(type.micro, true);
      const width = canvas.measureText(label).width;
      if (left + width > x + w) {
        left = x;
        baseline += type.label + space.xs;
      }
      ui.tag(canvas, label, left, baseline, ui.readable(affix.color), "left", type.micro);
      left += width + space.lg;
    }
  }
}

function creatureInspector(context: ScreenRenderContext, card: CardView | undefined, rect: Rect): void {
  const { ui, canvas } = context;
  const { x, y, w, h } = rect;
  const { color, type, space, alpha } = ui.t;
  browseSurface(context, rect, color.muted, false, 0.05);
  if (card === undefined) {
    ui.text(canvas, "No entries in this category", x + w / 2, y + h / 2, type.body, "center", alpha.muted);
    return;
  }

  const accent = ui.readable(card.accent ?? color.accent);
  const left = x + space.lg;
  const width = w - 2 * space.lg;
  ui.accentStrip(canvas, x, y, w, accent, 3);
  const historyWidth = card.felled
    ? ui.badge(canvas, card.felled.label, left + width, y + 28, ui.readable(card.felled.color), "right", type.micro)
    : 0;
  ui.sectionLabel(canvas, card.category ?? "BESTIARY", left, y + 28, width - historyWidth - space.sm, accent);
  codexEntryTitle(context, card.label, left, y + 66, width, type.h2);

  const portrait = { x: left, y: y + 86, w: Math.round(width * 0.45), h: 144 };
  browseSurface(context, portrait, card.accent ?? color.muted, false, 0.07);
  if (card.previewId) context.renderPreview?.(card.previewId, portrait);
  const statsX = portrait.x + portrait.w + space.lg;
  creatureStats(context, card, { x: statsX, y: portrait.y, w: left + width - statsX, h: portrait.h }, accent);
  creatureNotes(context, card, { x: left, y: y + 258, w: width, h: h - 258 }, accent);
}

export function renderDesktopCodexBestiary(
  context: ScreenRenderContext,
  frames: ReturnType<typeof createPageFrame>,
  frame: PageFrame,
  view: CodexScreenView,
  top: number,
): void {
  renderDesktopCodexBrowser(
    context,
    frames,
    frame,
    view,
    top,
    view.creature?.id,
    (card, rect, selected) => {
      creatureCard(context, card, rect, selected);
    },
    (rect) => {
      creatureInspector(context, view.creature, rect);
    },
  );
}
