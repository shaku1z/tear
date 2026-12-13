import type {
  BossHudSnapshot,
  HudSnapshot,
  PlayerHudSnapshot,
  WorldRenderContext,
  WorldUiPort,
  RunHudSnapshot,
  TeammateHudSnapshot,
  TeamNotice,
} from "./contracts";
import { clamp } from "./primitives";
import { INTERFACE_ACCESSIBILITY } from "../../domain/interface-accessibility";
import { GAUNTLET_WAVES_PER_TRIAL, gauntletWave } from "../../gameplay/run/gauntlet-trials";
import { waveTitle } from "../../gameplay/run/wave-rules";

/**
 * HUD layout. Groups anchor to the visible screen rectangle plus the device safe
 * area (not the 16:9 logical frame), so an ultrawide or 4:3 window keeps the HUD in
 * its corners and out of the arena. HUD text sits directly on the scene in the
 * per-biome ink (`ui.ink`): no plate, outline or shadow behind it.
 */
export interface HudFrame {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly centerX: number;
}

export function hudFrame(context: WorldRenderContext): HudFrame {
  const inset = context.ui.t.space.lg,
    screen = context.screen;
  return {
    left: screen.x + context.safe.left + inset,
    right: screen.x + screen.w - context.safe.right - inset,
    top: screen.y + context.safe.top + inset,
    centerX: context.width / 2,
  };
}

type HudType = WorldUiPort["t"]["type"];

/**
 * The HUD's type ramp. The HUD never reads smaller than it does in a 1280×720 window
 * (`minDesktopHudTextCssPx`): below that scale (a 1024×768 window) every role is lifted
 * by the same factor; at 1280×720 and above, and on touch (already floored), it is the
 * live ramp unchanged.
 */
export function hudType(context: WorldRenderContext): HudType {
  const type = context.ui.t.type,
    lift = INTERFACE_ACCESSIBILITY.minDesktopHudTextCssPx / (type.micro * (context.cssPerLogicalPixel ?? 1));
  if (!(lift > 1.001)) return type;
  return Object.fromEntries(Object.entries(type).map(([role, size]) => [role, Math.ceil(size * lift)])) as HudType;
}

/** Vertical rhythm of the centred run group (wave, stats) and the multiplier slot below it. */
function runGroupMetrics(context: WorldRenderContext) {
  const t = context.ui.t,
    type = hudType(context),
    pad = t.metric.hudPad,
    top = hudFrame(context).top;
  const titleY = top + pad + Math.round(type.h2 * 0.8);
  const valueY = titleY + t.space.sm + type.body;
  const labelY = valueY + type.micro + t.space.xs;
  const bottom = labelY + pad;
  const multiplierY = bottom + t.space.sm + Math.round(type.lead * 0.8);
  const comboY = multiplierY + t.space.xs;
  return { top, titleY, valueY, labelY, bottom, multiplierY, comboY, slotBottom: comboY + t.space.sm };
}

/** Shared lower lane for the boss header and adjacent teaching cards (top of the boss plate). */
export function bossHudTop(context: WorldRenderContext): number {
  return runGroupMetrics(context).slotBottom + context.ui.t.space.sm;
}

/** At or below this share of its maximum, the player's health is low: the bar pulses red. */
export const LOW_HEALTH_FRACTION = 0.25;

/**
 * The red screen edge while the player's health is low. It is an alarm for the person playing, not part of
 * the HUD's information, so it is its own layer and a replay never draws it (src/app/world/overlay-audience.ts).
 */
export function createLowHealthScreenRenderer(context: WorldRenderContext) {
  const canvas = context.canvas;
  return function lowHealthScreen(player: PlayerHudSnapshot): void {
    if (player.hpFraction > LOW_HEALTH_FRACTION) return;
    const pulse = clamp(player.lowHpPulse);
    canvas.save();
    const gradient = canvas.createRadialGradient(
      context.width / 2,
      context.height / 2,
      context.height * 0.34,
      context.width / 2,
      context.height / 2,
      context.height * 0.78,
    );
    gradient.addColorStop(0, "rgba(226,59,59,0)");
    gradient.addColorStop(1, `rgba(226,59,59,${(0.1 + 0.13 * pulse).toFixed(3)})`);
    canvas.fillStyle = gradient;
    canvas.fillRect(context.screen.x, context.screen.y, context.screen.w, context.screen.h);
    canvas.restore();
  };
}

export function createHudRenderer(context: WorldRenderContext) {
  const canvas = context.canvas;
  const ui = context.ui;

  function measure(text: string, size: number, bold: boolean): number {
    canvas.font = ui.font(size, bold);
    return canvas.measureText(text).width;
  }

  /** Top-left vitals: HP bar + value, dash and shield pips, abilities (capped). */
  function vitals(snapshot: HudSnapshot): void {
    const player = snapshot.player,
      t = ui.t,
      type = hudType(context),
      pad = t.metric.hudPad,
      frame = hudFrame(context);
    const lowHealth = player.hpFraction <= LOW_HEALTH_FRACTION,
      pulse = clamp(player.lowHpPulse);
    const hpText = `${String(Math.ceil(player.hp))} / ${String(player.maxHp)}`;
    const barW = t.metric.hudBarW,
      barH = Math.max(t.metric.barH, Math.round(type.micro * 1.1));
    const valueW = measure(hpText, type.body, true);
    const maxDash = Math.max(1, player.maxDashCharges),
      pip = { w: 34, h: Math.max(11, Math.round(type.micro * 0.8)), gap: 6 };
    const abilityLines =
      player.abilities.length > t.metric.hudAbilityRows
        ? [`${String(player.abilities.length)} ABILITIES · PAUSE: ARSENAL`]
        : player.abilities;
    const lineH = type.micro + t.space.xs;
    const x = frame.left + pad,
      barY = frame.top + pad,
      resourceY = barY + barH + t.space.sm;
    const abilityY = resourceY + pip.h + t.space.sm + type.micro;
    hpBar(x, barY, barW, barH, lowHealth, pulse, snapshot);
    ui.text(canvas, hpText, x + barW + t.space.sm, barY + barH - 2, type.body, "left", t.alpha.full);
    if (player.oneHit)
      ui.tag(
        canvas,
        "ONE-HIT",
        x + barW + t.space.sm * 2 + valueW,
        barY + barH - 2,
        ui.readable(t.color.danger),
        "left",
        type.micro,
      );
    const dashRight = pips(
      x,
      resourceY,
      maxDash,
      player.dashCharges,
      player.dashRechargeFraction,
      player.dashColor,
      pip,
    );
    ui.text(canvas, "DASH", dashRight + t.space.xs, resourceY + pip.h, type.micro, "left", t.alpha.soft);
    const shieldX = dashRight + t.space.sm + measure("DASH", type.micro, false) + t.space.sm;
    for (let index = 0; index < player.maxShield; index++)
      shieldPip(shieldX + index * 20, resourceY, pip.h, index < player.shield, player.shieldColor);
    for (const [index, line] of abilityLines.entries())
      ui.text(canvas, line, x, abilityY + index * lineH, type.micro, "left", t.alpha.soft);
    const teamY = abilityY + abilityLines.length * lineH + t.space.sm;
    const mates = snapshot.teammates ?? [];
    for (const [index, mate] of mates.entries())
      teammate(mate, x, teamY + index * (pip.h + t.space.sm), Math.round(barW / 2), pip.h);
    if (snapshot.teamNotice?.kind === "line")
      ui.tag(
        canvas,
        snapshot.teamNotice.text,
        x,
        teamY + mates.length * (pip.h + t.space.sm) + pip.h,
        t.color.accent,
        "left",
        type.micro,
      );
  }

  /**
   * The run is holding for the teammate: who, why and for how long, on a panel in the middle of the play area,
   * so a game that stopped moving says so. The wave and stage banners keep their band above it.
   */
  function teamHold(hold: Extract<TeamNotice, { kind: "hold" }>): void {
    const t = ui.t,
      type = hudType(context);
    const nameSize = type.title;
    const width = Math.min(
      context.width - t.space.xl * 2,
      Math.max(measure(hold.name, nameSize, true), measure(hold.detail, type.body, false)) + t.space.xl * 2,
    );
    const height = t.space.lg * 2 + type.body + t.space.sm + nameSize + t.space.sm + type.body;
    const x = Math.round((context.width - width) / 2),
      y = Math.round((context.height - height) / 2);
    ui.panel(canvas, x, y, width, height);
    const cx = context.width / 2;
    const labelY = y + t.space.lg + type.body;
    const nameY = labelY + t.space.sm + nameSize;
    ui.tag(canvas, hold.label, cx, labelY, ui.readable(t.color.accent), "center", type.body);
    ui.tag(canvas, hold.name, cx, nameY, ui.ink, "center", nameSize);
    ui.text(canvas, hold.detail, cx, nameY + t.space.sm + type.body, type.body, "center", t.alpha.soft);
  }

  /** Another player's line: their number in their colour, their health, and their weapon, or DOWN and the revive. */
  function teammate(mate: TeammateHudSnapshot, x: number, y: number, w: number, h: number): void {
    const t = ui.t,
      type = hudType(context);
    ui.tag(canvas, mate.label, x, y + h, ui.readable(mate.color), "left", type.micro);
    const barX = x + measure(mate.label, type.micro, true) + t.space.md * 2;
    canvas.save();
    canvas.globalAlpha = 0.22;
    canvas.fillStyle = ui.ink;
    canvas.fillRect(barX, y, w, h);
    canvas.globalAlpha = mate.down ? 0.5 : 0.9;
    canvas.fillStyle = mate.down ? "#e23b3b" : mate.color;
    canvas.fillRect(barX, y, w * (mate.down ? mate.reviveFraction : mate.hpFraction), h);
    canvas.globalAlpha = 1;
    canvas.strokeStyle = ui.ink;
    canvas.lineWidth = 2;
    canvas.strokeRect(barX, y, w, h);
    canvas.restore();
    const note = mate.down
      ? `DOWN · REVIVE ${String(Math.round(mate.reviveFraction * 100))}%`
      : mate.weapon.toUpperCase();
    ui.text(canvas, note, barX + w + t.space.sm, y + h, type.micro, "left", mate.down ? t.alpha.full : t.alpha.soft);
  }

  /** HUD marks use the interface ink (`ui.ink`), the colour the per-biome theme contrasts with. */
  function hpBar(
    x: number,
    y: number,
    w: number,
    h: number,
    lowHealth: boolean,
    pulse: number,
    snapshot: HudSnapshot,
  ): void {
    const player = snapshot.player;
    canvas.save();
    canvas.globalAlpha = 0.22;
    canvas.fillStyle = ui.ink;
    canvas.fillRect(x, y, w, h);
    canvas.globalAlpha = 1;
    if (player.lagHpFraction > player.hpFraction) {
      canvas.fillStyle = "rgba(226,59,59,0.9)";
      canvas.fillRect(x + w * player.hpFraction, y, w * (player.lagHpFraction - player.hpFraction), h);
    }
    if (lowHealth && !context.lowGraphics) {
      canvas.shadowColor = "#e23b3b";
      canvas.shadowBlur = 10 + 10 * pulse;
    }
    canvas.fillStyle = lowHealth
      ? `rgb(${String(Math.round(150 + 95 * pulse))},${String(Math.round(34 + 22 * pulse))},${String(Math.round(40 + 18 * pulse))})`
      : ui.ink;
    canvas.globalAlpha = lowHealth ? 1 : 0.86;
    canvas.fillRect(x, y, w * player.hpFraction, h);
    canvas.shadowBlur = 0;
    canvas.globalAlpha = 1;
    canvas.fillStyle = lowHealth ? "#ff9a9a" : player.accent;
    canvas.fillRect(x, y, w * player.hpFraction, 2);
    canvas.globalAlpha = 0.35;
    canvas.strokeStyle = context.darkTheme ? "#000" : "#fff";
    canvas.lineWidth = 1;
    for (let section = 1; section < 4; section++) {
      canvas.beginPath();
      canvas.moveTo(x + (w * section) / 4, y);
      canvas.lineTo(x + (w * section) / 4, y + h);
      canvas.stroke();
    }
    canvas.globalAlpha = 1;
    canvas.strokeStyle = ui.ink;
    canvas.lineWidth = 2;
    canvas.strokeRect(x, y, w, h);
    canvas.restore();
  }

  function pips(
    x: number,
    y: number,
    count: number,
    charged: number,
    recharge: number,
    color: string,
    pip: Readonly<{ w: number; h: number; gap: number }>,
  ): number {
    for (let index = 0; index < count; index++) {
      const pipX = x + index * (pip.w + pip.gap);
      canvas.fillStyle = color;
      if (index < charged) canvas.fillRect(pipX, y, pip.w, pip.h);
      else if (index === charged) {
        canvas.globalAlpha = 0.45;
        canvas.fillRect(pipX, y, pip.w * recharge, pip.h);
        canvas.globalAlpha = 1;
      }
      canvas.strokeStyle = ui.ink;
      canvas.lineWidth = 1.5;
      canvas.strokeRect(pipX, y, pip.w, pip.h);
    }
    return x + count * (pip.w + pip.gap) - pip.gap;
  }

  function shieldPip(x: number, y: number, h: number, full: boolean, color: string): void {
    if (full) {
      canvas.fillStyle = color;
      canvas.fillRect(x, y, 16, h);
      return;
    }
    canvas.strokeStyle = color;
    canvas.lineWidth = 2;
    canvas.strokeRect(x, y, 16, h);
  }

  /** Top-centre run group: wave title and the score / time / enemies-left stats. */
  function runGroup(run: RunHudSnapshot): void {
    const t = ui.t,
      type = hudType(context),
      m = runGroupMetrics(context),
      cx = hudFrame(context).centerX;
    const stats: readonly (readonly [string, string])[] = [
      ["SCORE", String(run.score)],
      ["TIME", run.timeLabel],
      ["LEFT", String(run.remaining)],
    ];
    const column =
      Math.max(
        ...stats.map(([name, value]) => Math.max(measure(name, type.micro, false), measure(value, type.body, false))),
      ) + t.space.xl;
    const title = waveTitle(run.mode, run.wave, run.bossWave, run.trialCount);
    ui.tag(canvas, title, cx, m.titleY, ui.ink, "center", type.h2);
    if (run.trialCount !== undefined && run.trialCount > 0) trialStrip(run.trialCount, run.wave, cx, m.top);
    stats.forEach(([name, value], index) => {
      const x = cx + (index - 1) * column;
      ui.text(canvas, value, x, m.valueY, type.body, "center", t.alpha.full);
      ui.text(canvas, name, x, m.labelY, type.micro, "center", t.alpha.soft);
    });
  }

  /**
   * The Gauntlet's trial strip over the title: one bar per trial, cleared trials full,
   * the current one filled by the waves it has played. Bare marks, no plate.
   */
  function trialStrip(trialCount: number, wave: number, cx: number, top: number): void {
    const position = gauntletWave(Math.max(1, wave));
    const gap = 4,
      width = Math.min(28, (320 - gap * (trialCount - 1)) / trialCount),
      height = 3;
    const left = cx - (width * trialCount + gap * (trialCount - 1)) / 2,
      y = top + Math.max(2, Math.round(ui.t.metric.hudPad / 2) - height);
    const doneInTrial = (position.round ?? GAUNTLET_WAVES_PER_TRIAL) - 1;
    for (let index = 0; index < trialCount; index += 1) {
      const x = left + index * (width + gap);
      const fill = index < position.trial ? 1 : index === position.trial ? doneInTrial / GAUNTLET_WAVES_PER_TRIAL : 0;
      canvas.globalAlpha = 0.18;
      canvas.fillStyle = ui.ink;
      canvas.fillRect(x, y, width, height);
      canvas.globalAlpha = 1;
      if (fill > 0) canvas.fillRect(x, y, width * fill, height);
    }
  }

  /** Trick multiplier and combo meter, in the slot under the run group. */
  function multiplier(run: RunHudSnapshot): void {
    const type = hudType(context),
      m = runGroupMetrics(context),
      cx = hudFrame(context).centerX;
    const label = `×${String(run.multiplier)}${run.rank ? `  ${run.rank}` : ""}`,
      comboW = 240;
    canvas.save();
    canvas.translate(cx, m.multiplierY);
    const pop = 1 + run.multiplierPop * 0.4;
    canvas.scale(pop, pop);
    if (!context.lowGraphics) {
      canvas.shadowColor = run.trickColor;
      canvas.shadowBlur = 10;
    }
    ui.tag(canvas, label, 0, 0, ui.readable(run.trickColor), "center", type.lead);
    canvas.restore();
    canvas.globalAlpha = 0.14;
    canvas.fillStyle = ui.ink;
    canvas.fillRect(cx - comboW / 2, m.comboY, comboW, 5);
    canvas.globalAlpha = 1;
    canvas.fillStyle = run.trickColor;
    canvas.fillRect(cx - comboW / 2, m.comboY, comboW * clamp(run.comboFraction), 5);
  }

  /** Boss header: name, epithet and phase over the boss bar's own dark cinematic frame; no plate. */
  function bossHeader(boss: BossHudSnapshot): void {
    const t = ui.t,
      type = hudType(context),
      pad = t.metric.hudPad,
      cx = hudFrame(context).centerX,
      width = 620;
    const top = bossHudTop(context);
    const epithet = `${boss.epithet ?? ""}${boss.phaseTag ? `   ·   ${boss.phaseTag}` : ""}`;
    const nameY = top + pad + Math.round(type.label * 0.8);
    const epithetY = nameY + (epithet ? t.space.xs + type.micro : 0);
    const barY = epithetY + t.space.sm;
    ui.tag(canvas, boss.name.toUpperCase(), cx, nameY, ui.ink, "center", type.label);
    const nameHalf = measure(boss.name.toUpperCase(), type.label, true) / 2;
    canvas.fillStyle = boss.color;
    canvas.fillRect(cx - nameHalf - t.space.sm - 8, nameY - type.label * 0.42, 8, 8);
    canvas.fillRect(cx + nameHalf + t.space.sm, nameY - type.label * 0.42, 8, 8);
    if (epithet) ui.text(canvas, epithet, cx, epithetY, type.micro, "center", t.alpha.soft);
    ui.bossHud(canvas, {
      x: cx - width / 2,
      y: barY,
      w: width,
      h: t.metric.bossHudH,
      frac: clamp(boss.hpFraction * (boss.introSweep ?? 1)),
      fill: boss.color,
      phaseFlash: boss.phaseFlash,
      time: context.timeSeconds,
      lowGraphics: context.lowGraphics,
      // The canonical UI reads phase marks but types its option as mutable. Preserve
      // the immutable snapshot contract without allocating a defensive array per frame.
      ...(boss.phaseMarks ? { phaseMarks: boss.phaseMarks as number[] } : {}),
      ...(boss.guard !== undefined ? { guard: boss.guard } : {}),
    });
  }

  return function hud(snapshot: HudSnapshot): void {
    const run = snapshot.run;
    vitals(snapshot);
    if (run.mode !== "tutorial" && run.mode !== "playground") runGroup(run);
    if (run.multiplier > 1) multiplier(run);
    if (snapshot.boss) bossHeader(snapshot.boss);
    if (snapshot.teamNotice?.kind === "hold") teamHold(snapshot.teamNotice);
    canvas.textAlign = "left";
  };
}
