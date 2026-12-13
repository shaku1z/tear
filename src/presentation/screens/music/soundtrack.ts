import type {
  MusicCoverView,
  MusicPlacePageView,
  MusicSoundtrackView,
  MusicSourcePageView,
  ScreenAction,
  ScreenRenderContext,
} from "../contracts";
import type { ScrollBlock, ScrollView } from "../compact-page";
import { drawRoundCover } from "./draw";
import { pageTitle, type MusicMetrics } from "./shelf";
import { hovered, into, measure, pill, roundButton, roundRect, say, type Tone } from "./style";

/** A rounded wash behind a card, in the page's tone. */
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

/** A hairline under a row. */
function rule(context: ScreenRenderContext, m: MusicMetrics, y: number): void {
  context.canvas.save();
  context.canvas.fillStyle = m.tone.line;
  context.canvas.fillRect(m.x, y, m.w, 1);
  context.canvas.restore();
}

/** A small mono heading over a group of rows. */
function groupLabel(context: ScreenRenderContext, m: MusicMetrics, text: string): ScrollBlock {
  return {
    height: m.compact ? 34 : 40,
    draw: (y) => {
      say(context, text.toUpperCase(), m.x, y + (m.compact ? 26 : 30), {
        size: m.fs(12),
        weight: 700,
        color: m.tone.muted,
        mono: true,
        track: 2,
      });
    },
  };
}

/** The whole of a row is its control; under the pointer, and when chosen, it takes the page's wash. */
function rowWash(context: ScreenRenderContext, m: MusicMetrics, y: number, h: number, on: boolean): void {
  if (!on && !hovered(context, m.x, y, m.w, h)) return;
  context.canvas.save();
  roundRect(context.canvas, m.x - 8, y + 2, m.w + 16, h - 4, 10);
  context.canvas.fillStyle = m.tone.wash;
  context.canvas.fill();
  context.canvas.restore();
}

/** A tick box (`box`) or a check mark (`check`) at the right of a row. */
function mark(context: ScreenRenderContext, tone: Tone, cx: number, cy: number, on: boolean, box: boolean): void {
  const { canvas } = context,
    side = 22,
    left = cx - side / 2,
    top = cy - side / 2;
  canvas.save();
  if (box) {
    roundRect(canvas, left + 0.5, top + 0.5, side - 1, side - 1, 6);
    canvas.fillStyle = on ? tone.ink : "transparent";
    canvas.fill();
    canvas.strokeStyle = on ? tone.ink : tone.muted;
    canvas.lineWidth = 1.5;
    canvas.stroke();
  }
  if (on) {
    canvas.beginPath();
    canvas.moveTo(left + 5.5, top + 11.5);
    canvas.lineTo(left + 9.5, top + 15.5);
    canvas.lineTo(left + 16.5, top + 7);
    canvas.strokeStyle = box ? (tone.dark ? "rgba(10,16,14,0.9)" : "rgba(255,255,255,0.95)") : tone.accent;
    canvas.lineWidth = box ? 2 : 2.5;
    canvas.stroke();
  }
  canvas.restore();
}

type Choice = Readonly<{
  name: string;
  note: string;
  cover: MusicCoverView;
  on: boolean;
  action: ScreenAction;
  /** "⬡ 150" where the mark goes: a song to buy before it can play here. */
  price?: string;
  /** A tick box (several may be on) rather than a check mark (one is). */
  box: boolean;
}>;

/** One choice: its cover, name and note, and its mark; a tap anywhere on it chooses. */
function choiceRow(context: ScreenRenderContext, m: MusicMetrics, choice: Choice): ScrollBlock {
  const h = m.compact ? m.rowH + 6 : 60,
    cover = m.compact ? m.cover : 42;
  return {
    height: h,
    draw: (y, view) => {
      const { tone } = m,
        middle = y + h / 2,
        textX = m.x + cover + 16,
        textW = m.w - cover - 16 - 48;
      rowWash(context, m, y, h, choice.on);
      drawRoundCover(context, choice.cover, { x: m.x + 2, y: middle - cover / 2, w: cover, h: cover }, 8);
      say(context, choice.name, textX, middle - 3, {
        size: m.fs(m.compact ? 15 : 17),
        weight: choice.on ? 700 : 600,
        color: tone.ink,
        max: textW,
      });
      if (choice.note)
        say(context, choice.note, textX, middle + m.fs(13) + 3, {
          size: m.fs(13),
          color: choice.on && !choice.box ? tone.accent : tone.muted,
          max: textW,
        });
      if (choice.price && !choice.on)
        say(context, choice.price, m.x + m.w - 4, middle + 5, {
          size: m.fs(14),
          weight: 700,
          color: tone.accent,
          align: "right",
        });
      else mark(context, tone, m.x + m.w - 18, middle, choice.on, choice.box);
      view.enqueue({
        x: m.x,
        y,
        w: m.w,
        h,
        label: choice.name,
        hiddenBox: true,
        selected: choice.on,
        action: choice.action,
      });
      rule(context, m, y + h - 1);
    },
  };
}

/** The head of a place or source page: cover, kicker, name, one line on what plays, ▶ Listen and ↺. */
function head(
  context: ScreenRenderContext,
  m: MusicMetrics,
  o: Readonly<{
    kicker: string;
    name: string;
    line: string;
    cover: MusicCoverView;
    listen: ScreenAction | null;
    reset: ScreenAction | null;
  }>,
): ScrollBlock {
  const art = m.compact ? Math.round(72 * m.k) : 104,
    pillH = m.compact ? context.ui.t.metric.minTarget : 40,
    h = art + (m.compact ? pillH + 20 : 24);
  return {
    height: h,
    draw: (y, view) => {
      const { tone } = m,
        textX = m.x + art + 20,
        textW = m.w - art - 20;
      drawRoundCover(context, o.cover, { x: m.x, y, w: art, h: art }, 12);
      say(context, o.kicker.toUpperCase(), textX, y + (m.compact ? 18 : 22), {
        size: m.fs(12),
        weight: 700,
        color: tone.muted,
        mono: true,
        track: 2,
      });
      say(context, o.name, textX, y + (m.compact ? 46 : 62), {
        size: m.fs(m.compact ? 24 : 40),
        weight: 800,
        color: tone.ink,
        max: textW,
      });
      say(context, o.line, textX, y + (m.compact ? 68 : 92), { size: m.fs(14), color: tone.muted, max: textW });
      // Desktop: the pills sit at the right of the title; a phone puts them on their own line.
      const pillY = m.compact ? y + art + 12 : y + 34,
        enqueue = into(view);
      let at = m.compact ? m.x : m.x + m.w;
      const place = (label: string, action: ScreenAction, kind: "solid" | "quiet"): void => {
        const w = pill(context, enqueue, tone, {
          x: at,
          y: pillH === 40 && kind === "quiet" ? pillY + 6 : pillY,
          h: kind === "quiet" && !m.compact ? 28 : pillH,
          label,
          action,
          kind,
          size: m.fs(15),
          ...(m.compact ? {} : { align: "right" as const }),
        });
        at += m.compact ? w + 14 : -(w + 18);
      };
      if (m.compact) {
        if (o.listen) place("▶  Listen", o.listen, "solid");
        if (o.reset) place("↺  Return to default", o.reset, "quiet");
      } else {
        if (o.reset) place("↺  Return to default", o.reset, "quiet");
        if (o.listen) place("▶  Listen", o.listen, "solid");
      }
    },
  };
}

/** Chips that size to their labels and wrap onto more lines on a narrow page; one is chosen. */
function chips(context: ScreenRenderContext, m: MusicMetrics, list: MusicPlacePageView["behaviors"]): ScrollBlock {
  const h = m.compact ? context.ui.t.metric.minTarget : 40,
    gap = 10,
    size = m.fs(15),
    widths = list.map((chip) => Math.round(measure(context, chip.label, size, 700) + h)),
    lines: number[][] = [[]];
  let used = 0;
  widths.forEach((w, index) => {
    if (used > 0 && used + w > m.w) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1]?.push(index);
    used += w + gap;
  });
  return {
    height: lines.length * (h + gap) + 6,
    draw: (y, view) => {
      const { tone } = m;
      lines.forEach((line, row) => {
        let x = m.x;
        for (const index of line) {
          const chip = list[index],
            w = widths[index] ?? 0,
            top = y + row * (h + gap);
          if (!chip) continue;
          const over = hovered(context, x, top, w, h);
          context.canvas.save();
          roundRect(context.canvas, x + 0.5, top + 0.5, w - 1, h - 1, h / 2);
          context.canvas.fillStyle = chip.selected ? tone.ink : over ? tone.wash : "transparent";
          context.canvas.fill();
          context.canvas.strokeStyle = chip.selected ? tone.ink : tone.line;
          context.canvas.stroke();
          context.canvas.restore();
          say(context, chip.label, x + w / 2, top + h / 2 + size * 0.36, {
            size,
            weight: chip.selected ? 700 : 500,
            color: chip.selected ? (tone.dark ? "rgba(10,16,14,0.92)" : "rgba(255,255,255,0.96)") : tone.ink,
            align: "center",
          });
          view.enqueue({
            x,
            y: top,
            w,
            h,
            label: chip.label,
            hiddenBox: true,
            selected: chip.selected,
            action: chip.action,
          });
          x += w + gap;
        }
      });
    },
  };
}

/** A muted line of help under a page. */
function note(context: ScreenRenderContext, m: MusicMetrics, text: string): ScrollBlock {
  return {
    height: 44,
    draw: (y) => {
      say(context, text, m.x, y + 28, { size: m.fs(m.compact ? 12 : 14), color: m.tone.muted, max: m.w });
    },
  };
}

/**
 * A place's own page: how its music plays (Default or one of the four), then what plays, a check on the
 * current one: the default, the original, a Radio channel, a playlist or a song. A tap saves at once.
 */
export function placePageBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: MusicPlacePageView,
): ScrollBlock[] {
  const blocks: ScrollBlock[] = [
    head(context, m, {
      kicker: "Soundtrack",
      name: view.name,
      line: view.summary,
      cover: view.cover,
      listen: view.listen,
      reset: view.reset,
    }),
    groupLabel(context, m, "How it plays"),
    chips(context, m, view.behaviors),
  ];
  for (const group of view.groups) {
    blocks.push(groupLabel(context, m, group.label || "What plays"));
    for (const option of group.options)
      blocks.push(choiceRow(context, m, { ...option, on: option.selected, box: false }));
  }
  if (view.locked) blocks.push(note(context, m, view.locked));
  return blocks;
}

/** A source's page: the default and every place, ticked where it plays. A tap ticks or unticks, at once. */
export function sourcePageBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: MusicSourcePageView,
): ScrollBlock[] {
  return [
    head(context, m, {
      kicker: `${view.kind} · Play in Tear`,
      name: view.name,
      line: view.buy ?? "Tick where it plays. Unticked places play the default.",
      cover: view.cover,
      listen: view.listen,
      reset: null,
    }),
    groupLabel(context, m, "Plays in"),
    ...view.places.map((place) => choiceRow(context, m, { ...place, box: true })),
    note(context, m, "Boss, victory and defeat music keep their place."),
  ];
}

/**
 * Your Soundtrack: the default source, then the menu and every stage with what plays there and how. A
 * row opens its place's page; ↺ returns it to the default; Reset all asks once, then returns every place.
 */
export function soundtrackBlocks(
  context: ScreenRenderContext,
  m: MusicMetrics,
  view: MusicSoundtrackView,
): ScrollBlock[] {
  const { tone } = m,
    pillH = m.compact ? context.ui.t.metric.minTarget : 38,
    rowH = m.compact ? m.rowH + 12 : 58,
    cover = m.compact ? m.cover : 42,
    defaultH = m.compact ? pillH + 48 : 74;
  const blocks: ScrollBlock[] = [
    ...pageTitle(context, m, "Your Soundtrack", "Your game"),
    {
      height: defaultH + 14,
      draw: (y, scrolled) => {
        const over = hovered(context, m.x, y, m.w, defaultH),
          pad = m.compact ? 12 : 20;
        card(context, tone, m.x, y, m.w, defaultH, 14);
        if (over) {
          context.canvas.save();
          roundRect(context.canvas, m.x, y, m.w, defaultH, 14);
          context.canvas.fillStyle = tone.wash;
          context.canvas.fill();
          context.canvas.restore();
        }
        say(context, "Default source", m.x + pad, y + (m.compact ? 24 : 32), {
          size: m.fs(m.compact ? 15 : 18),
          weight: 700,
          color: tone.ink,
        });
        say(context, "Plays wherever a place has no choice of its own.", m.x + pad, y + (m.compact ? 42 : 54), {
          size: m.fs(m.compact ? 12 : 14),
          color: tone.muted,
          max: m.compact ? m.w - pad * 2 : m.w * 0.45,
        });
        // The card is one control; the pill only shows what it holds.
        pill(context, () => undefined, tone, {
          x: m.x + m.w - pad,
          y: m.compact ? y + defaultH - pillH - 8 : y + (defaultH - pillH) / 2,
          h: pillH,
          label: `${view.defaultSource} · ${view.defaultBehavior}  ›`,
          action: view.openDefault,
          kind: "solid",
          size: m.fs(m.compact ? 13 : 16),
          align: "right",
        });
        scrolled.enqueue({
          x: m.x,
          y,
          w: m.w,
          h: defaultH,
          label: "Default source",
          hiddenBox: true,
          action: view.openDefault,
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
          resetR = m.compact ? context.ui.t.metric.minTarget / 2 : 16,
          textX = m.x + cover + 20,
          nameSize = m.fs(m.compact ? 15 : 17),
          subSize = m.fs(m.compact ? 12 : 13);
        rowWash(context, m, y, rowH, false);
        drawRoundCover(context, place.cover, { x: m.x + 4, y: middle - cover / 2, w: cover, h: cover }, 8);
        // The row opens the place's page; ↺, on top of it, returns the place to the default.
        scrolled.enqueue({
          x: m.x,
          y,
          w: m.w - resetR * 2 - 12,
          h: rowH,
          label: place.name,
          hiddenBox: true,
          action: place.open,
        });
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
        if (m.compact) {
          const textW = right - textX - resetR * 2 - 8;
          say(context, place.name, textX, middle - 4, { size: nameSize, weight: 700, color: tone.ink, max: textW });
          say(context, `${place.source} · ${place.behavior}`, textX, middle + subSize + 2, {
            size: subSize,
            color: place.custom ? tone.accent : tone.muted,
            max: textW,
          });
        } else {
          const sourceX = m.x + m.w * 0.42,
            behaviorX = m.x + m.w * 0.72;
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
          pill(context, () => undefined, tone, {
            x: sourceX - 14,
            y: middle - pillH / 2,
            h: pillH,
            label: `${place.source}  ›`,
            action: place.open,
            kind: place.custom ? "outline" : "quiet",
            size: m.fs(16),
          });
          say(context, place.behavior, behaviorX, middle + 5, {
            size: m.fs(15),
            color: place.custom ? tone.ink : tone.muted,
            max: right - behaviorX - resetR * 2 - 12,
          });
        }
        rule(context, m, y + rowH - 1);
      },
    });
  blocks.push({
    height: m.compact ? 64 : 56,
    draw: (y, scrolled: ScrollView) => {
      say(context, "♢  Boss, victory and defeat music keep their place.", m.x, y + 34, {
        size: m.fs(m.compact ? 12 : 15),
        color: tone.muted,
        max: m.w - 200,
      });
      // Reset all asks once: the first press arms it, the second returns every place.
      const places = `${String(view.customCount)} ${view.customCount === 1 ? "place" : "places"}`;
      pill(context, into(scrolled), tone, {
        x: m.x + m.w,
        y: y + 12,
        h: 34,
        label: view.resetArmed ? `Reset ${places}?` : "Reset all",
        action: { type: "music.soundtrackReset", place: null },
        enabled: view.customCount > 0,
        kind: view.resetArmed ? "solid" : "quiet",
        confirm: view.resetArmed,
        size: m.fs(15),
        align: "right",
      });
    },
  });
  return blocks;
}
