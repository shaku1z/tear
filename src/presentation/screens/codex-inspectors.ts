import type { CardView, CodexAbilityView, ScreenRenderContext } from "./contracts";
import { SPECIAL_ABILITY_COLOR } from "../codex-snapshots";
import { inkOn } from "./sheet/palette";
import { drawRaised, easeOut, roundRect, say, sayLines, SHADE, type Tone } from "./sheet/style";
import { channels, clamp01, halo, type Deal } from "./sheet/juice";

export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

const STAT_LABELS: Readonly<Record<string, string>> = {
  HP: "HEALTH",
  DMG: "CONTACT DAMAGE",
  TOUCH: "CONTACT DAMAGE",
  SPD: "MOVE SPEED",
};
/** How long the inspector takes to slide in a newly chosen entry. */
const SWAP = 0.32;
const PAD = 28;

/**
 * The Codex's inspector: one large raised panel beside the browse cards, banded and glowing in the
 * chosen entry's colour. A new choice slides in over a third of a second; an ability's tiers light
 * their pips one after another, a creature's stats count up to their values.
 */
export function createCodexInspectors(context: ScreenRenderContext) {
  let shown: string | null = null,
    age = SWAP;

  /** The panel, and how far the current entry has slid in (0..1). */
  function panel(id: string | undefined, box: Box, accent: string, rgb: string): number {
    const { canvas } = context;
    if (id !== shown) {
      age = shown === null || context.reducedMotion ? SWAP : 0;
      shown = id ?? null;
    } else age += Math.min(0.1, Math.max(0, context.deltaSeconds));
    drawRaised(canvas, box, context.pixelScale, {
      radius: 18,
      fill: "rgba(255, 255, 255, 0.94)",
      shadow: SHADE,
      alpha: 0.14,
      blur: 24,
      offsetY: 8,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    roundRect(canvas, box.x, box.y, box.w, box.h, 18);
    canvas.clip();
    if (id !== undefined) halo(canvas, box.x + 90, box.y + 70, 190, rgb, 0.16);
    canvas.fillStyle = accent;
    canvas.fillRect(box.x, box.y, box.w, 6);
    canvas.restore();
    return easeOut(clamp01(age / SWAP));
  }

  function empty(box: Box, text: string, tone: Tone): void {
    say(context, text, box.x + box.w / 2, box.y + box.h / 2, { size: 14, color: tone.muted, align: "center" });
  }

  /** Round pips, `lit` of `count` filled, each lighting a beat after the last. */
  function pips(right: number, y: number, count: number, lit: number, accent: string, light: (pip: number) => number) {
    const { canvas } = context;
    for (let pip = 0; pip < count; pip += 1) {
      const cx = right - (count - 1 - pip) * 16 - 5;
      canvas.save();
      canvas.beginPath();
      canvas.arc(cx, y, 5, 0, Math.PI * 2);
      canvas.strokeStyle = accent;
      canvas.lineWidth = 1.5;
      canvas.stroke();
      if (pip < lit) {
        const on = light(pip);
        canvas.beginPath();
        canvas.arc(cx, y, 5 * on, 0, Math.PI * 2);
        canvas.fillStyle = accent;
        canvas.fill();
      }
      canvas.restore();
    }
  }

  function ability(item: CodexAbilityView | undefined, box: Box, tone: Tone, deal: Deal): void {
    const paper = tone.palette.bottom,
      accent = inkOn(item?.accent, paper, tone.accent),
      slid = panel(item?.id, box, accent, channels(item?.accent, "50, 142, 145")),
      { canvas } = context;
    if (item === undefined) {
      empty(box, "No abilities in this category", tone);
      return;
    }
    const left = box.x + PAD,
      width = box.w - PAD * 2,
      count = item.effects.length;
    canvas.save();
    canvas.globalAlpha *= 0.2 + 0.8 * slid;
    canvas.translate((1 - slid) * 16, 0);
    say(context, item.category ?? "ABILITY", left, box.y + 40, { size: 12, weight: 700, color: accent, track: 2 });
    say(context, item.label, left, box.y + 82, { size: 30, weight: 700, color: tone.ink, max: width });
    const special = count > 1;
    say(context, item.badge ?? "", left, box.y + 112, {
      size: 12,
      weight: 700,
      color: special ? inkOn(SPECIAL_ABILITY_COLOR, paper, accent) : accent,
      track: 1,
    });
    if (special)
      say(context, `${String(count)} TIERS`, left + width, box.y + 112, {
        size: 12,
        color: tone.muted,
        align: "right",
      });
    const rowTop = box.y + 134,
      tierH = (box.h - (rowTop - box.y) - 44) / Math.max(1, count);
    item.effects.forEach((effect, index) => {
      const top = rowTop + index * tierH;
      canvas.fillStyle = tone.line;
      canvas.fillRect(left, top, width, 1);
      const title = !special ? "EFFECT" : index === 0 ? "TIER 1 · BASE" : `TIER ${String(index + 1)}`;
      say(context, title, left, top + 26, { size: 13, weight: 700, color: accent, track: 1 });
      if (special)
        pips(left + width, top + 21, count, index + 1, accent, (pip) => deal(0.15 + index * 0.1 + pip * 0.05, 0.3));
      sayLines(context, effect, left, top + 52, width, {
        size: 14,
        color: tone.ink,
        lineHeight: 20,
        maxLines: Math.max(1, Math.floor((tierH - 40) / 20)),
      });
    });
    const note = special
      ? "Evolves when chosen after a boss clear."
      : item.badge === "STACKS"
        ? "Pick again to stack the effect."
        : "Can be picked once per run.";
    say(context, note, left, box.y + box.h - 20, { size: 12, color: tone.muted });
    canvas.restore();
  }

  function stats(card: CardView, x: number, y: number, w: number, tone: Tone, accent: string): void {
    if (!card.stats?.length) return;
    say(context, "BASE STATS", x, y + 16, { size: 12, weight: 700, color: accent, track: 2 });
    const count = easeOut(clamp01(age / 0.6));
    card.stats.forEach(({ label, value }, index) => {
      const baseline = y + 52 + index * 34,
        number = Number(value),
        shown = Number.isFinite(number) && !context.reducedMotion ? String(Math.round(number * count)) : value;
      say(context, STAT_LABELS[label] ?? label, x, baseline, { size: 12, color: tone.muted, track: 1 });
      say(context, shown, x + w, baseline + 2, { size: 22, weight: 700, color: tone.ink, align: "right" });
    });
  }

  function notes(card: CardView, x: number, y: number, w: number, bottom: number, tone: Tone, accent: string): void {
    const { canvas } = context,
      copy = { size: 14, color: tone.ink, lineHeight: 20 } as const,
      // Room left for the variants and the affix chips (or the boss line) under the counterplay.
      reserve = (card.variants ? 66 : 0) + (card.boss || card.affixes?.length ? 62 : 0),
      lines = Math.max(2, Math.floor((bottom - y - 26 - reserve) / copy.lineHeight));
    say(context, "BEHAVIOR & COUNTERPLAY", x, y, { size: 12, weight: 700, color: accent, track: 2 });
    let cursor = y + 26 + sayLines(context, card.description ?? "", x, y + 26, w, { ...copy, maxLines: lines });
    if (card.variants) {
      say(context, "VARIANTS", x, cursor + 16, { size: 12, weight: 700, color: accent, track: 2 });
      cursor += 42 + sayLines(context, card.variants, x, cursor + 42, w, { ...copy, maxLines: 2 });
    }
    if (card.boss) {
      say(context, "MULTI-PHASE", x, cursor + 16, { size: 12, weight: 700, color: accent, track: 2 });
      say(context, "Attacks escalate as its health falls.", x, cursor + 42, copy);
    } else if (card.affixes?.length) {
      say(context, "CAN ROLL", x, cursor + 16, { size: 12, weight: 700, color: accent, track: 2 });
      let chip = x;
      for (const affix of card.affixes) {
        const ink = inkOn(affix.color, tone.palette.bottom, tone.accent),
          label = affix.id.toUpperCase();
        canvas.save();
        canvas.font = `700 12px ${context.ui.t.font.brand}`;
        const width = canvas.measureText(label).width + 22;
        roundRect(canvas, chip, cursor + 28, width, 26, 13);
        canvas.fillStyle = `rgba(${channels(affix.color, "88, 104, 98")}, 0.1)`;
        canvas.fill();
        canvas.strokeStyle = ink;
        canvas.lineWidth = 1;
        canvas.stroke();
        canvas.restore();
        say(context, label, chip + width / 2, cursor + 45, { size: 12, weight: 700, color: ink, align: "center" });
        chip += width + 10;
      }
    }
  }

  function creature(card: CardView | undefined, box: Box, tone: Tone, deal: Deal): void {
    const accent = inkOn(card?.accent, tone.palette.bottom, tone.accent),
      rgb = channels(card?.accent, "50, 142, 145"),
      slid = panel(card?.id, box, accent, rgb),
      { canvas } = context;
    if (card === undefined) {
      empty(box, "No entries in this category", tone);
      return;
    }
    const left = box.x + PAD,
      width = box.w - PAD * 2;
    canvas.save();
    canvas.globalAlpha *= 0.2 + 0.8 * slid;
    canvas.translate((1 - slid) * 16, 0);
    let felledW = 0;
    if (card.felled) {
      const ink = inkOn(card.felled.color, tone.palette.bottom, accent);
      canvas.save();
      canvas.font = `700 12px ${context.ui.t.font.brand}`;
      felledW = canvas.measureText(card.felled.label).width + 22;
      roundRect(canvas, left + width - felledW, box.y + 24, felledW, 24, 12);
      canvas.strokeStyle = ink;
      canvas.stroke();
      canvas.restore();
      say(context, card.felled.label, left + width - felledW / 2, box.y + 40, {
        size: 12,
        weight: 700,
        color: ink,
        align: "center",
      });
    }
    say(context, card.category ?? "BESTIARY", left, box.y + 40, {
      size: 12,
      weight: 700,
      color: accent,
      track: 2,
      max: width - felledW - 12,
    });
    say(context, card.label, left, box.y + 82, { size: 30, weight: 700, color: tone.ink, max: width });
    const portrait = { x: left, y: box.y + 102, w: Math.round(width * 0.45), h: 156 },
      rise = deal(0.1, 0.5);
    canvas.save();
    roundRect(canvas, portrait.x, portrait.y, portrait.w, portrait.h, 14);
    canvas.fillStyle = `rgba(${rgb}, 0.1)`;
    canvas.fill();
    canvas.clip();
    halo(canvas, portrait.x + portrait.w / 2, portrait.y + portrait.h / 2, portrait.w * 0.6, rgb, 0.22 * rise);
    canvas.restore();
    // The live portrait ignores the slide's fade, so it waits until the entry has mostly arrived.
    if (card.previewId && slid > 0.7) context.renderPreview?.(card.previewId, portrait);
    const statsX = portrait.x + portrait.w + 24;
    stats(card, statsX, portrait.y, left + width - statsX, tone, accent);
    notes(card, left, portrait.y + portrait.h + 34, width, box.y + box.h - 16, tone, accent);
    canvas.restore();
  }

  return { ability, creature };
}
