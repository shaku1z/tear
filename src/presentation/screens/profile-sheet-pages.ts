import type { ProfileScreenView, ScreenRenderContext, StatView } from "./contracts";
import type { ScrollBlock, ScrollView } from "./compact-page";
import type { SheetMotion } from "./sheet/motion";
import { inkOn } from "./sheet/palette";
import { drawRaised, hovered, measure, pill, roundRect, say, SHADE, type Tone } from "./sheet/style";
import { channels, glint, halo, heading, phaseOf, type Deal } from "./sheet/juice";
import { createReplayCards, REPLAY_CARD_H } from "./sheet/replay-card";
import { noticeBlock } from "./sheet/notice";
import { profileListEmptyState, replayRowActions, type ReplayRowActionId } from "./profile-replay-list";

/** The finest run's gold. */
const FINEST = "#e0a326";
/** A felled boss's seal. */
const FELLED = "#d0453a";
const ROW_STEP = 0.05;

/**
 * A REPLAYS row's actions: one line inside the card's right end. PIN and DELETE use short labels.
 * `tests/unit/profile-replay-row.test.ts` keeps every action on the card.
 */
export const REPLAY_ROW_ACTIONS = Object.freeze({
  /** The card's height (`REPLAY_CARD_H`). */
  cardHeight: REPLAY_CARD_H,
  /** The action column's width, from the card's right edge. */
  width: 482,
  slots: Object.freeze<
    Record<ReplayRowActionId, Readonly<{ x: number; y: number; w: number; h: number; label?: string }>>
  >({
    watch: { x: 0, y: 22, w: 110, h: 40 },
    pin: { x: 118, y: 22, w: 64, h: 40 },
    share: { x: 190, y: 22, w: 100, h: 40 },
    download: { x: 298, y: 22, w: 112, h: 40 },
    delete: { x: 418, y: 22, w: 52, h: 40, label: "✕" },
  }),
});

/** A number shown whole ("9,000"), so it can count up as its row lands. */
function counting(value: string, amount: number): string {
  if (!/^[\d,]+$/u.test(value) || amount >= 1) return value;
  return Math.round(Number(value.replace(/,/gu, "")) * amount).toLocaleString("en-US");
}

/** The PROFILE pages on the sheet: BESTS, REPLAYS and STATS with the journey. */
export function createProfilePages(context: ScreenRenderContext, motion: SheetMotion) {
  const replayCard = createReplayCards(context, motion);

  /** A raised row or tile, its colour down the left edge (or across the top), lifting under the pointer. */
  function raised(id: string, x: number, y: number, w: number, h: number, color: string, band: "left" | "top") {
    const { canvas } = context,
      lift = motion.lift(context, id, hovered(context, x, y, w, h)),
      top = y - lift * 3;
    drawRaised(canvas, { x, y: top, w, h }, context.pixelScale, {
      radius: 14,
      fill: "rgba(255, 255, 255, 0.9)",
      shadow: SHADE,
      alpha: 0.08 + lift * 0.1,
      blur: 12 + lift * 12,
      offsetY: 3 + lift * 5,
      stroke: "rgba(255, 255, 255, 1)",
    });
    canvas.save();
    roundRect(canvas, x, top, w, h, 14);
    canvas.clip();
    canvas.fillStyle = color;
    if (band === "left") canvas.fillRect(x, top, 4 + lift * 3, h);
    else canvas.fillRect(x, top, w, 5 + lift * 2);
    canvas.restore();
    return top;
  }

  function finest(view: ProfileScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock {
    const best = view.finest;
    return {
      height: 96,
      draw: (y) => {
        if (!best) return;
        const { canvas } = context,
          landed = deal(0.06),
          top = raised("finest", x, y + (1 - landed) * 16, w, 88, FINEST, "left");
        canvas.save();
        canvas.globalAlpha *= landed;
        roundRect(canvas, x, top, w, 88, 14);
        canvas.clip();
        const wash = canvas.createLinearGradient(x, 0, x + w * 0.6, 0);
        wash.addColorStop(0, `rgba(${channels(FINEST, "224, 163, 38")}, 0.2)`);
        wash.addColorStop(1, `rgba(${channels(FINEST, "224, 163, 38")}, 0)`);
        canvas.fillStyle = wash;
        canvas.fillRect(x, top, w, 88);
        canvas.restore();
        canvas.save();
        canvas.globalAlpha *= landed;
        halo(canvas, x + 52, top + 44, 40, channels(FINEST, "224, 163, 38"), 0.35);
        say(context, "♛", x + 52, top + 55, {
          size: 30,
          color: inkOn(FINEST, tone.palette.bottom, tone.accent),
          align: "center",
        });
        if (!context.reducedMotion)
          glint(canvas, x + 68, top + 24, 6, "#ffffff", Math.max(0, Math.sin(context.time * 1.4)));
        say(context, best.detail, x + 96, top + 34, {
          size: 12,
          weight: 700,
          color: inkOn(FINEST, tone.palette.bottom, tone.accent),
          track: 2,
          max: w - 120,
        });
        say(context, best.headline, x + 96, top + 66, { size: 26, weight: 700, color: tone.ink, max: w - 120 });
        canvas.restore();
      },
    };
  }

  function recordColumns(x: number, w: number) {
    const right = x + w;
    return { wave: right - 300, time: right - 170, score: right - 24 };
  }

  function bests(view: ProfileScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const records = view.records ?? [];
    if (records.length === 0)
      return view.emptyMessage
        ? [
            noticeBlock(
              context,
              {
                glyph: "▲",
                line: "No records yet",
                detail: view.emptyMessage,
                cta: { label: "PLAY A RUN", action: { type: "profile.play" } },
              },
              x,
              w,
              tone,
              deal,
            ),
          ]
        : [];
    const columns = recordColumns(x, w),
      blocks: ScrollBlock[] = view.finest ? [finest(view, x, w, tone, deal)] : [];
    blocks.push(heading(context, tone, "YOUR RECORDS", x, x + w, `${String(records.length)} MODES`), {
      height: 22,
      draw: (y) => {
        const style = { size: 11, weight: 700, color: tone.muted, track: 1.5 } as const;
        say(context, "MODE", x + 22, y + 14, style);
        say(context, "WAVE", columns.wave, y + 14, { ...style, align: "right" });
        say(context, "TIME", columns.time, y + 14, { ...style, align: "right" });
        say(context, "SCORE", columns.score, y + 14, { ...style, align: "right" });
      },
    });
    records.forEach((record, index) => {
      const delay = 0.14 + Math.min(8, index) * ROW_STEP;
      blocks.push({
        height: 54,
        draw: (y) => {
          const { canvas } = context,
            landed = deal(delay),
            color = inkOn(record.accent, tone.palette.bottom, tone.accent),
            top = raised(`record:${String(index)}`, x, y + (1 - landed) * 14, w, 54, color, "left");
          canvas.save();
          canvas.globalAlpha *= landed;
          const modeW = say(context, record.mode, x + 22, top + 33, { size: 17, weight: 700, color: tone.ink });
          const chipX = x + 36 + modeW,
            chip = record.difficulty.toUpperCase(),
            chipW = measure(context, chip, 11, 700) + chip.length + 20;
          roundRect(canvas, chipX, top + 16, chipW, 22, 11);
          canvas.fillStyle = `rgba(${channels(record.accent, "50, 142, 145")}, 0.14)`;
          canvas.fill();
          say(context, chip, chipX + 10, top + 32, { size: 11, weight: 700, color, track: 1 });
          say(context, record.wave, columns.wave, top + 33, { size: 16, color: tone.ink, align: "right" });
          say(context, record.time, columns.time, top + 33, { size: 16, color: tone.muted, align: "right" });
          say(context, counting(record.score, landed), columns.score, top + 34, {
            size: 18,
            weight: 700,
            color: tone.ink,
            align: "right",
          });
          canvas.restore();
        },
      });
    });
    return blocks;
  }

  function replays(view: ProfileScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const list = view.replays ?? [];
    if (list.length === 0) {
      const empty = profileListEmptyState(view);
      return [
        noticeBlock(
          context,
          {
            glyph: empty.glyph,
            line: empty.line,
            detail: empty.detail,
            busy: view.replayList === "opening",
            cta: empty.play ? { label: "PLAY A RUN", action: { type: "profile.play" } } : undefined,
          },
          x,
          w,
          tone,
          deal,
        ),
      ];
    }
    const blocks: ScrollBlock[] = [];
    if (view.message)
      blocks.push({
        height: 24,
        draw: (y) => {
          say(context, view.message ?? "", x + w / 2, y + 16, { size: 13, color: tone.muted, align: "center", max: w });
        },
      });
    list.forEach((replay, index) => {
      const delay = 0.08 + Math.min(8, index) * ROW_STEP;
      blocks.push({
        height: REPLAY_CARD_H,
        draw: (y: number, scroll: ScrollView) => {
          const { canvas } = context,
            landed = deal(delay),
            color = replay.pinned === true ? inkOn(FINEST, tone.palette.bottom, tone.accent) : tone.accent;
          canvas.save();
          canvas.globalAlpha *= landed;
          const top = replayCard(replay, x, y, w, {
            tone,
            color,
            landed,
            reserve: REPLAY_ROW_ACTIONS.width + 18,
            view: scroll,
          });
          const actionsX = x + w - REPLAY_ROW_ACTIONS.width - 12;
          for (const row of replayRowActions(replay)) {
            const slot = REPLAY_ROW_ACTIONS.slots[row.id];
            pill(
              context,
              (control) => {
                // Placed where the card rests, so a landing or lifting card keeps its targets still.
                scroll.enqueue({
                  ...control,
                  y: y + slot.y,
                  ...(row.selected === undefined ? {} : { selected: row.selected }),
                });
              },
              tone,
              {
                x: actionsX + slot.x,
                y: top + slot.y,
                w: slot.w,
                h: slot.h,
                label: row.id === "pin" && row.selected === true ? "★" : (slot.label ?? row.label),
                action: row.action,
                kind: row.id === "watch" ? "solid" : "outline",
                size: 13,
                ...(row.enabled === undefined ? {} : { enabled: row.enabled }),
              },
            );
          }
          canvas.restore();
        },
      });
    });
    return blocks;
  }

  function statTile(stat: StatView, x: number, y: number, w: number, tone: Tone, landed: number) {
    const { canvas } = context,
      color = inkOn(stat.accent, tone.palette.bottom, tone.accent),
      top = raised(`stat:${stat.label}`, x, y + (1 - landed) * 14, w, 100, color, "top");
    canvas.save();
    canvas.globalAlpha *= landed;
    if (stat.glyph) {
      roundRect(canvas, x + 16, top + 22, 34, 34, 17);
      canvas.fillStyle = `rgba(${channels(stat.accent, "50, 142, 145")}, 0.14)`;
      canvas.fill();
      say(context, stat.glyph, x + 33, top + 46, { size: 17, color, align: "center" });
    }
    say(context, stat.value, x + w - 18, top + 52, {
      size: 30,
      weight: 700,
      color: tone.ink,
      align: "right",
      max: w - 70,
    });
    say(context, stat.label, x + 18, top + 84, { size: 11, weight: 700, color: tone.muted, track: 1.5, max: w - 30 });
    canvas.restore();
  }

  /** The journey: the biomes as a path in their own colours, reached ones lit, and a seal for each boss. */
  function journey(view: ProfileScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const path = view.journey;
    if (!path) return [];
    const reached = path.biomes.filter((biome) => biome.selected === true).length,
      felled = path.bosses.filter((boss) => boss.selected === true).length;
    return [
      heading(
        context,
        tone,
        "THE JOURNEY",
        x,
        x + w,
        `${String(reached)}/${String(path.biomes.length)} BIOMES  ·  ${String(felled)}/${String(path.bosses.length)} BOSSES`,
      ),
      {
        height: 168,
        draw: (y) => {
          const { canvas } = context,
            drawn = deal(0.3, 0.9),
            pad = 60,
            step = (w - pad * 2) / Math.max(1, path.biomes.length - 1),
            lineY = y + 34;
          canvas.save();
          canvas.strokeStyle = tone.line;
          canvas.lineWidth = 4;
          canvas.lineCap = "round";
          canvas.beginPath();
          canvas.moveTo(x + pad, lineY);
          canvas.lineTo(x + w - pad, lineY);
          canvas.stroke();
          if (reached > 1) {
            canvas.strokeStyle = tone.accent;
            canvas.beginPath();
            canvas.moveTo(x + pad, lineY);
            canvas.lineTo(x + pad + step * (reached - 1) * drawn, lineY);
            canvas.stroke();
          }
          canvas.restore();
          path.biomes.forEach((biome, index) => {
            const cx = x + pad + step * index,
              lit = biome.selected === true && drawn * (path.biomes.length - 1) >= index - 0.01,
              color = inkOn(biome.accent, tone.palette.bottom, tone.accent);
            if (lit && index === reached - 1)
              halo(canvas, cx, lineY, 26 + Math.sin(context.time * 2) * 3, channels(biome.accent, "50, 142, 145"), 0.4);
            canvas.save();
            canvas.beginPath();
            canvas.arc(cx, lineY, lit ? 9 : 7, 0, Math.PI * 2);
            canvas.fillStyle = lit ? color : "rgba(255, 255, 255, 0.95)";
            canvas.fill();
            canvas.strokeStyle = lit ? "#ffffff" : tone.line;
            canvas.lineWidth = 2;
            canvas.stroke();
            canvas.restore();
            say(context, biome.label.toUpperCase(), cx, lineY + 30, {
              size: 11,
              weight: lit ? 700 : 400,
              color: lit ? tone.ink : tone.muted,
              align: "center",
              max: step - 8,
            });
          });
          const sealStep = (w - pad * 2) / Math.max(1, path.bosses.length - 1),
            sealY = y + 116;
          path.bosses.forEach((boss, index) => {
            const cx = x + pad + sealStep * index,
              down = boss.selected === true,
              appear = deal(0.5 + index * 0.06);
            canvas.save();
            canvas.globalAlpha *= appear;
            if (down) halo(canvas, cx, sealY, 30, channels(FELLED, "208, 69, 58"), 0.25);
            context.ui.seal(canvas, cx, sealY, 14 * (0.6 + 0.4 * appear), FELLED, down ? "☠" : "?", !down);
            if (down && !context.reducedMotion)
              glint(
                canvas,
                cx + 12,
                sealY - 14,
                4,
                "#ffffff",
                Math.max(0, Math.sin(context.time * 1.3 + phaseOf(boss.id) * 6)),
              );
            say(context, boss.label.toUpperCase(), cx, sealY + 38, {
              size: 11,
              weight: down ? 700 : 400,
              color: down ? tone.ink : tone.muted,
              align: "center",
              max: sealStep - 8,
            });
            canvas.restore();
          });
        },
      },
    ];
  }

  function stats(view: ProfileScreenView, x: number, w: number, tone: Tone, deal: Deal): ScrollBlock[] {
    const gap = 14,
      tileW = (w - gap * 3) / 4,
      blocks: ScrollBlock[] = [];
    for (let index = 0; index < view.stats.length; index += 4) {
      const row = view.stats.slice(index, index + 4),
        delay = 0.06 + (index / 4) * 0.08;
      blocks.push({
        height: 100,
        draw: (y) => {
          row.forEach((stat, column) => {
            statTile(stat, x + column * (tileW + gap), y, tileW, tone, deal(delay + column * 0.03));
          });
        },
      });
    }
    return [...blocks, ...journey(view, x, w, tone, deal)];
  }

  return { bests, replays, stats };
}
