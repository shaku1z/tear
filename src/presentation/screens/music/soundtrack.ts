import type { MusicAssignView, MusicSoundtrackView, ScreenAction, ScreenRenderContext } from "../contracts";
import type { ScrollBlock } from "../compact-page";
import { drawRoundCover } from "./draw";
import { pageTitle, type MusicMetrics } from "./shelf";
import { hovered, into, pill, roundButton, roundRect, say, type Enqueue, type Tone } from "./style";

const assign = (op: "open", at: Readonly<{ place?: string; value?: string }>): ScreenAction => ({
  type: "music.assign",
  op,
  ...at,
});

/** A rounded wash behind a card or sheet, in the page's tone. */
function card(context: ScreenRenderContext, tone: Tone, x: number, y: number, w: number, h: number, r: number): void {
  const { canvas } = context;
  canvas.save();
  roundRect(canvas, x, y, w, h, r);
  canvas.fillStyle = tone.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.55)";
  canvas.fill();
  canvas.strokeStyle = tone.dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.9)";
  canvas.stroke();
  canvas.restore();
}

/**
 * Your Soundtrack: the default source, then the menu and every stage with what plays there and how. A
 * place's source opens Assign on that place; ↺ returns it to the default; Reset all returns every place.
 */
export function soundtrackBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: MusicSoundtrackView,
): ScrollBlock[] {
  const { tone } = m,
    pillH = m.compact ? context.ui.t.metric.minTarget : 38,
    rowH = m.compact ? m.rowH + 12 : 58,
    cover = m.compact ? m.cover : 42;
  const defaultH = m.compact ? pillH + 48 : 74;
  const blocks: ScrollBlock[] = [
    ...pageTitle(context, m, "Your Soundtrack", "Your game"),
    {
      height: defaultH + 14,
      draw: (y, scrolled) => {
        card(context, tone, m.x, y, m.w, defaultH, 14);
        const pad = m.compact ? 12 : 20;
        say(context, "Default source", m.x + pad, y + (m.compact ? 24 : 32), {
          size: m.fs(m.compact ? 15 : 18),
          weight: 700,
          color: tone.ink,
        });
        say(context, "Plays wherever a place has no choice of its own.", m.x + pad, y + (m.compact ? 42 : 54), {
          size: m.fs(m.compact ? 12 : 14),
          color: tone.muted,
          max: m.compact ? m.w - pad * 2 : m.w * 0.5,
        });
        pill(context, into(scrolled), tone, {
          x: m.x + m.w - pad,
          y: m.compact ? y + defaultH - pillH - 8 : y + (defaultH - pillH) / 2,
          h: pillH,
          label: `${view.defaultSource}  ›`,
          action: assign("open", { place: "default" }),
          kind: "solid",
          size: m.fs(m.compact ? 13 : 16),
          align: "right",
        });
      },
    },
  ];
  for (const place of view.places)
    blocks.push({
      height: rowH,
      draw: (y, scrolled) => {
        const middle = y + rowH / 2,
          right = m.x + m.w,
          open = assign("open", { place: place.place });
        drawRoundCover(context, place.cover, { x: m.x + 4, y: middle - cover / 2, w: cover, h: cover }, 8);
        const textX = m.x + cover + 20,
          resetR = m.compact ? context.ui.t.metric.minTarget / 2 : 16;
        roundButton(context, into(scrolled), tone, {
          cx: right - resetR,
          cy: middle,
          r: resetR,
          glyph: "↺",
          label: `Reset ${place.name}`,
          action: { type: "music.soundtrackReset", place: place.place },
          enabled: place.custom,
          chip: true,
        });
        const nameSize = m.fs(m.compact ? 15 : 17),
          subSize = m.fs(m.compact ? 12 : 13);
        if (m.compact) {
          // A phone row: name, then what plays and how; the row opens Assign.
          const textW = right - textX - resetR * 2 - 8;
          say(context, place.name, textX, middle - 4, { size: nameSize, weight: 700, color: tone.ink, max: textW });
          say(context, `${place.source} · ${place.behavior}`, textX, middle + subSize + 2, {
            size: subSize,
            color: place.custom ? tone.accent : tone.muted,
            max: textW,
          });
          into(scrolled)({
            x: m.x,
            y,
            w: textW + cover + 20,
            h: rowH,
            label: place.name,
            hiddenBox: true,
            action: open,
          });
        } else {
          const sourceX = m.x + m.w * 0.42,
            behaviorX = m.x + m.w * 0.74;
          say(context, place.name, textX, middle - 3, {
            size: nameSize,
            weight: 700,
            color: tone.ink,
            max: sourceX - textX - 16,
          });
          say(context, place.status, textX, middle + 16, {
            size: subSize,
            color: tone.muted,
            max: sourceX - textX - 16,
          });
          pill(context, into(scrolled), tone, {
            x: sourceX - 14,
            y: middle - pillH / 2,
            h: pillH,
            label: `${place.source}  ›`,
            action: open,
            kind: place.custom ? "outline" : "quiet",
            size: m.fs(16),
          });
          say(context, place.behavior, behaviorX, middle + 5, {
            size: m.fs(15),
            color: place.custom ? tone.ink : tone.muted,
            max: right - behaviorX - resetR * 2 - 12,
          });
        }
        context.canvas.save();
        context.canvas.fillStyle = tone.line;
        context.canvas.fillRect(m.x, y + rowH - 1, m.w, 1);
        context.canvas.restore();
      },
    });
  const anyCustom = view.places.some((place) => place.custom);
  blocks.push({
    height: m.compact ? 64 : 56,
    draw: (y, scrolled) => {
      const line = m.compact
        ? "Boss, victory and defeat music keep their place."
        : "Boss, victory and defeat music keep their authored place.";
      say(context, `♢  ${line}`, m.x, y + 34, { size: m.fs(m.compact ? 12 : 15), color: tone.muted, max: m.w - 120 });
      pill(context, into(scrolled), tone, {
        x: m.x + m.w,
        y: y + 12,
        h: 32,
        label: "Reset all",
        action: { type: "music.soundtrackReset", place: null },
        enabled: anyCustom,
        kind: "quiet",
        size: m.fs(15),
        align: "right",
      });
    },
  });
  return blocks;
}

/** One tick box and its name: the whole line toggles it. */
function placeBox(
  context: ScreenRenderContext,
  enqueue: Enqueue,
  tone: Tone,
  place: MusicAssignView["places"][number],
  box: Readonly<{ x: number; y: number; w: number; h: number }>,
  size: number,
): void {
  const { canvas } = context,
    over = hovered(context, box.x, box.y, box.w, box.h),
    side = 20,
    top = box.y + (box.h - side) / 2;
  canvas.save();
  if (over) {
    roundRect(canvas, box.x - 8, box.y + 2, box.w + 8, box.h - 4, 8);
    canvas.fillStyle = tone.wash;
    canvas.fill();
  }
  roundRect(canvas, box.x + 0.5, top + 0.5, side - 1, side - 1, 5);
  canvas.fillStyle = place.on ? tone.ink : "transparent";
  canvas.fill();
  canvas.strokeStyle = place.on ? tone.ink : tone.muted;
  canvas.lineWidth = 1.5;
  canvas.stroke();
  if (place.on) {
    canvas.beginPath();
    canvas.moveTo(box.x + 5, top + 10.5);
    canvas.lineTo(box.x + 8.5, top + 14);
    canvas.lineTo(box.x + 15, top + 6.5);
    canvas.strokeStyle = tone.dark ? "rgba(10,16,14,0.9)" : "rgba(255,255,255,0.95)";
    canvas.lineWidth = 2;
    canvas.stroke();
  }
  canvas.restore();
  say(context, place.name, box.x + side + 12, box.y + box.h / 2 + size * 0.36, {
    size,
    weight: place.on ? 700 : 500,
    color: tone.ink,
    max: box.w - side - 16,
  });
  enqueue({
    ...box,
    label: place.name,
    hiddenBox: true,
    selected: place.on,
    action: { type: "music.assign", op: "place", place: place.place },
  });
}

/**
 * Assign to soundtrack, over the music sheet: the source (stepped with ‹ ›), the places it is to play in
 * (the default first), the soundtrack behavior there, then Assign. BACK, ✕ and Escape close it unchanged.
 */
export function drawAssign(
  context: ScreenRenderContext,
  view: MusicAssignView,
  area: Readonly<{ x: number; y: number; w: number; h: number }>,
  tone: Tone,
  /** 0..1 as the sheet arrives: it rises into place. */
  rise: number,
  enqueue: Enqueue,
  fs: (size: number) => number,
): void {
  const w = Math.min(700, area.w - 48),
    column = Math.ceil(view.places.length / 2),
    // Header, source, PLAY IN (two columns of 38), behavior and Assign: the sheet is as tall as these.
    h = Math.min(104 + 72 + 36 + column * 38 + 34 + 40 + 28 + 46 + 32, area.h - 32),
    x = Math.round(area.x + (area.w - w) / 2),
    y = Math.round(area.y + (area.h - h) / 2 + (1 - rise) * 16),
    pad = 32,
    inner = w - pad * 2;
  card(context, tone, x, y, w, h, 22);
  say(context, "Assign to soundtrack", x + pad, y + 52, { size: fs(30), weight: 800, color: tone.ink });
  say(context, "Choose where this source plays in Tear.", x + pad, y + 80, { size: fs(15), color: tone.muted });
  roundButton(context, enqueue, tone, {
    cx: x + w - pad - 6,
    cy: y + 44,
    r: 18,
    glyph: "✕",
    label: "Close",
    action: { type: "music.assign", op: "close" },
  });
  // The source: its cover, what it is and its name, stepped with ‹ ›.
  const sourceY = y + 104,
    sourceH = 72;
  context.canvas.save();
  roundRect(context.canvas, x + pad, sourceY, inner, sourceH, 14);
  context.canvas.fillStyle = tone.wash;
  context.canvas.fill();
  context.canvas.restore();
  drawRoundCover(context, view.source.cover, { x: x + pad + 10, y: sourceY + 10, w: 52, h: 52 }, 8);
  say(context, view.source.kind.toUpperCase(), x + pad + 78, sourceY + 28, {
    size: fs(12),
    weight: 700,
    color: tone.muted,
    mono: true,
    track: 2,
  });
  say(context, view.source.name, x + pad + 78, sourceY + 54, {
    size: fs(21),
    weight: 700,
    color: tone.ink,
    max: inner - 78 - 100,
  });
  for (const [delta, glyph] of [
    [-1, "‹"],
    [1, "›"],
  ] as const)
    roundButton(context, enqueue, tone, {
      cx: x + pad + inner - (delta < 0 ? 66 : 24),
      cy: sourceY + sourceH / 2,
      r: 18,
      glyph,
      label: delta < 0 ? "Previous source" : "Next source",
      action: { type: "music.assign", op: "source", delta },
      enabled: view.canStep,
    });
  const label = (text: string, at: number): void => {
    say(context, text, x + pad, at, { size: fs(12), weight: 700, color: tone.muted, mono: true, track: 2 });
  };
  // PLAY IN: two columns, the default first.
  const placesY = sourceY + sourceH + 36,
    lineH = 38;
  label("PLAY IN", placesY - 10);
  view.places.forEach((place, index) => {
    const col = index < column ? 0 : 1,
      row = index - col * column;
    placeBox(
      context,
      enqueue,
      tone,
      place,
      { x: x + pad + col * (inner / 2 + 8), y: placesY + row * lineH, w: inner / 2 - 8, h: lineH },
      fs(16),
    );
  });
  // SOUNDTRACK BEHAVIOR: Default (inherit) and the four behaviors, one row of equal chips.
  const behaviorY = placesY + column * lineH + 34,
    chipH = 40,
    gap = 10,
    chipW = (inner - gap * (view.behaviors.length - 1)) / view.behaviors.length;
  label("SOUNDTRACK BEHAVIOR", behaviorY - 10);
  view.behaviors.forEach((behavior, index) => {
    const chipX = x + pad + index * (chipW + gap),
      over = hovered(context, chipX, behaviorY, chipW, chipH);
    context.canvas.save();
    roundRect(context.canvas, chipX + 0.5, behaviorY + 0.5, chipW - 1, chipH - 1, chipH / 2);
    context.canvas.fillStyle = behavior.selected ? tone.ink : over ? tone.wash : "transparent";
    context.canvas.fill();
    context.canvas.strokeStyle = behavior.selected ? tone.ink : tone.line;
    context.canvas.stroke();
    context.canvas.restore();
    say(context, behavior.label, chipX + chipW / 2, behaviorY + chipH / 2 + 6, {
      size: fs(16),
      weight: behavior.selected ? 700 : 500,
      color: behavior.selected ? (tone.dark ? "rgba(10,16,14,0.92)" : "rgba(255,255,255,0.96)") : tone.ink,
      align: "center",
    });
    enqueue({
      x: chipX,
      y: behaviorY,
      w: chipW,
      h: chipH,
      label: behavior.label,
      hiddenBox: true,
      selected: behavior.selected,
      action: { type: "music.assign", op: "behavior", value: behavior.value },
    });
  });
  // Assign: the sheet's one main action, as wide as the sheet.
  const applyY = behaviorY + chipH + 28,
    applyH = 46,
    enabled = view.apply !== "";
  context.canvas.save();
  context.canvas.globalAlpha = enabled ? 1 : 0.4;
  roundRect(context.canvas, x + pad, applyY, inner, applyH, applyH / 2);
  context.canvas.fillStyle = tone.ink;
  context.canvas.fill();
  context.canvas.restore();
  say(context, enabled ? view.apply : "Tick a place", x + w / 2, applyY + applyH / 2 + 6, {
    size: fs(17),
    weight: 700,
    color: tone.dark ? "rgba(10,16,14,0.92)" : "rgba(255,255,255,0.96)",
    align: "center",
    alpha: enabled ? 1 : 0.6,
  });
  enqueue({
    x: x + pad,
    y: applyY,
    w: inner,
    h: applyH,
    label: view.apply || "Assign",
    hiddenBox: true,
    hero: true,
    enabled,
    action: { type: "music.assign", op: "apply" },
  });
}
