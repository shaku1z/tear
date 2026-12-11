import { SPECIAL_ABILITY_COLOR } from "../codex-snapshots";
import { codexEntryTitle, renderDesktopCodexBrowser } from "./codex-browser";
import type { Rect } from "../ui-contracts";
import type { CardView, CodexAbilityView, CodexScreenView, ScreenRenderContext } from "./contracts";
import type { createPageFrame, PageFrame } from "./page-frame";
import { browseSurface } from "./screen-primitives";

function tierCount(count: number): string {
  return String(count) + " TIERS";
}

function browserCard(context: ScreenRenderContext, card: CardView, rect: Rect, selected: boolean): void {
  const { canvas, mouse, ui } = context;
  const { type, space, alpha, color } = ui.t;
  const { x, y, w, h } = rect;
  const accent = card.accent ?? color.accent;
  const ink = ui.readable(accent);
  const left = x + space.md;
  const room = w - 2 * space.md;
  const count = card.tierCount ?? 1;
  const hovered = ui.pointIn(rect, mouse.x, mouse.y);
  browseSurface(context, rect, accent, selected, hovered ? 0.14 : 0.06);
  ui.spine(canvas, x + 1, y + 1, h - 2, ink, selected ? 4 : 2);
  ui.tag(
    canvas,
    card.badge ?? "",
    left,
    y + 19,
    count > 1 ? ui.readable(SPECIAL_ABILITY_COLOR) : ink,
    "left",
    type.micro,
  );
  ui.tag(
    canvas,
    count > 1 ? tierCount(count) : (card.category ?? ""),
    x + w - space.md,
    y + 19,
    color.muted,
    "right",
    type.micro,
  );
  codexEntryTitle(context, card.label, left, y + 42, room, type.lead);
  ui.textBox(canvas, card.description ?? "", left, y + 62, room, {
    size: type.micro,
    lineHeight: type.micro + 3,
    maxLines: 2,
    alpha: alpha.soft,
  });
}

function abilityInspector(context: ScreenRenderContext, ability: CodexAbilityView | undefined, rect: Rect): void {
  const { canvas, ui } = context;
  const { type, space, alpha, color } = ui.t;
  const { x, y, w, h } = rect;
  const left = x + space.lg;
  const width = w - space.lg * 2;
  browseSurface(context, rect, color.muted, false, 0.05);
  if (ability === undefined) {
    ui.text(canvas, "No abilities in this category", x + w / 2, y + h / 2, type.body, "center", alpha.muted);
    return;
  }
  const accent = ui.readable(ability.accent ?? color.accent);
  const count = ability.effects.length;
  ui.accentStrip(canvas, x, y, w, accent, 3);
  ui.sectionLabel(canvas, ability.category ?? "ABILITY", left, y + 28, width, accent);
  codexEntryTitle(context, ability.label, left, y + 66, width, type.h2);
  ui.tag(
    canvas,
    ability.badge ?? "",
    left,
    y + 94,
    count > 1 ? ui.readable(SPECIAL_ABILITY_COLOR) : accent,
    "left",
    type.micro,
  );
  if (count > 1) ui.tag(canvas, tierCount(count), left + width, y + 94, color.muted, "right", type.micro);

  const rowTop = y + 118;
  const tierHeight = (h - (rowTop - y) - space.xl) / Math.max(1, count);
  ability.effects.forEach((effect, index) => {
    const top = rowTop + index * tierHeight;
    ui.divider(canvas, left, top, width);
    const title = index === 0 ? "TIER 1 · BASE" : "TIER " + String(index + 1);
    ui.tag(canvas, count > 1 ? title : "EFFECT", left, top + 24, accent, "left", type.label);
    if (count > 1) ui.pips(canvas, left + width, top + 17, count, index + 1, accent, 78);
    ui.textBox(canvas, effect, left, top + 47, width, {
      size: type.body,
      lineHeight: type.body + space.xs,
      alpha: alpha.full,
    });
  });
  const note =
    count > 1
      ? "Evolves when chosen after a boss clear."
      : ability.badge === "STACKS"
        ? "Pick again to stack the effect."
        : "Can be picked once per run.";
  ui.text(canvas, note, left, y + h - space.md, type.micro, "left", alpha.muted);
}

export function renderDesktopCodexAbilities(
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
    view.ability?.id,
    (card, rect, selected) => {
      browserCard(context, card, rect, selected);
    },
    (rect) => {
      abilityInspector(context, view.ability, rect);
    },
  );
}
