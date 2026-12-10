import type { UiDependencies, UiOptions, UiRuntime } from "./ui-contracts";
import { truthyOr } from "./value-fallback";
import { inkIsLight } from "./ui-color";
import { layoutChapterCard } from "./chapter-layout";

export function createUiChapter(dependencies: UiDependencies) {
  const {
    presentation: { overscan, view },
  } = dependencies;
  return {
    // The chapter card stage beat (plans/active/CINEMATICS_OVERHAUL.md, PR 7, approved look board): the chapter mark
    // in the accent colour, the chapter title in the condensed display face and the biome ink, a short accent rule and
    // the chapter's line in mono, left-aligned on a faint paper panel in the upper sky. The live arena and the HUD stay
    // in view; the caller supplies a 0..1 alpha from the beat's tick progress and the rule's `reveal`.
    chapterCard(this: UiRuntime, ctx: CanvasRenderingContext2D, o: UiOptions) {
      const title = truthyOr(o.text, () => "");
      if (!title) return;
      const t = this.t,
        m = t.metric;
      const a = o.alpha == null ? 1 : Math.max(0, Math.min(o.alpha || 0, 1));
      const accent = truthyOr(o.color, () => t.color.danger);
      const mark = truthyOr(o.mark, () => "");
      const line = truthyOr(o.line, () => "");
      const role = {
        mark: { font: (size: number) => this.bodyFont(size), track: m.chapterCardMarkTrack },
        title: { font: (size: number) => this.displayFont(size), track: m.chapterCardTitleTrack },
        line: { font: (size: number) => this.bodyFont(size), track: m.chapterCardLineTrack },
      };
      ctx.save();
      const card = layoutChapterCard(
        { side: truthyOr(o.side, () => "left"), viewWidth: view.w, mark, title, line },
        {
          panelY: m.chapterCardPanelY,
          textInset: m.chapterCardTextInset,
          outerPad: m.chapterCardOuterPad,
          innerPad: m.chapterCardInnerPad,
          padBottom: m.chapterCardPadBottom,
          markY: m.chapterCardMarkY,
          markSize: m.chapterCardMarkSize,
          titleY: m.chapterCardTitleY,
          titleSize: m.chapterCardTitleSize,
          titleMaxW: m.chapterCardTitleMaxW,
          ruleY: m.chapterCardRuleY,
          ruleW: m.chapterCardRuleW,
          lineY: m.chapterCardLineY,
          lineSize: m.chapterCardLineSize,
        },
        (text, kind, size) => {
          ctx.font = role[kind].font(size);
          let total = 0;
          for (let i = 0; i < text.length; i++)
            total += ctx.measureText(text.charAt(i)).width + (i < text.length - 1 ? role[kind].track : 0);
          return total;
        },
      );
      const align = card.side;
      ctx.textBaseline = "alphabetic";
      ctx.globalAlpha = a * t.alpha.ghost;
      ctx.fillStyle = t.color.paper;
      ctx.fillRect(card.panel.x, card.panel.y, card.panel.w, card.panel.h);
      ctx.globalAlpha = a;
      if (mark) {
        ctx.fillStyle = accent;
        ctx.font = role.mark.font(m.chapterCardMarkSize);
        this.trackedText(ctx, mark, card.anchorX, m.chapterCardMarkY, role.mark.track, align);
      }
      ctx.fillStyle = this.ink;
      ctx.font = role.title.font(card.titleSize);
      // The title is set solid (no tracking), so it is drawn as one run of text and kerned by the font.
      ctx.textAlign = align;
      ctx.fillText(title, card.anchorX, m.chapterCardTitleY);
      ctx.fillStyle = accent;
      const ruleW = m.chapterCardRuleW * Math.max(0, Math.min(o.reveal ?? 1, 1));
      ctx.fillRect(
        align === "right" ? card.anchorX - ruleW : card.ruleX,
        m.chapterCardRuleY,
        ruleW,
        m.chapterCardRuleH,
      );
      if (line) {
        ctx.fillStyle = this.ink;
        ctx.font = role.line.font(m.chapterCardLineSize);
        this.trackedText(ctx, line, card.anchorX, m.chapterCardLineY, role.line.track, align);
      }
      ctx.restore();
    },
    cinematicPrompt(this: UiRuntime, ctx: CanvasRenderingContext2D, opts?: UiOptions) {
      const o = truthyOr<UiOptions>(opts, () => ({})),
        t = this.t,
        k = o.amount ?? 1;
      if (!o.text) return;
      ctx.save();
      ctx.fillStyle = truthyOr(o.color, () => t.color.cinemaMuted);
      ctx.globalAlpha = k * t.alpha.cinemaHint;
      ctx.font = this.font(t.type.label, true);
      ctx.textBaseline = "middle";
      ctx.textAlign = truthyOr(o.align, () => "center");
      const x = o.x ?? view.w / 2,
        y = o.y ?? view.h - t.metric.cinematicPromptBottom;
      ctx.fillText(o.text, x, y);
      ctx.restore();
    },
    // The reward is deliberately its own celebration, after the world and lore
    // have resolved. Callers provide copy and values; this component owns all
    // screen-space geometry, type, color and hierarchy.
    // `actions: true` reserves a footer row inside the panel; the returned `actionsY`
    // is where the caller lays its buttons, so they always sit inside the panel.
    finalReward(this: UiRuntime, ctx: CanvasRenderingContext2D, opts?: UiOptions) {
      const o = truthyOr<UiOptions>(opts, () => ({})),
        t = this.t,
        m = t.metric,
        a = t.alpha,
        vw = view.w,
        vh = view.h;
      const k0 = Math.max(0, Math.min(Number(o.amount) || 0, 1)),
        k = 1 - (1 - k0) * (1 - k0);
      const actionsAt = 312 + t.type.caption + t.space.lg,
        needed = o.actions ? actionsAt + m.btnH + t.space.lg : 0;
      const w = Math.min(m.finalRewardW, vw - t.space.xl * 2),
        h = Math.min(Math.max(m.finalRewardH, needed), vh - t.space.xl * 2);
      const x = (vw - w) / 2,
        y = (vh - h) / 2 + (1 - k) * t.space.lg,
        color = truthyOr(o.color, () => t.color.accent);
      const savedInk = this.ink;
      ctx.save();
      ctx.globalAlpha = k * a.finalRewardDim;
      ctx.fillStyle = t.color.cinema;
      ctx.fillRect(-overscan.x, -overscan.y, vw + overscan.x * 2, vh + overscan.y * 2);
      ctx.globalAlpha = k * a.finalRewardPanel;
      ctx.fillStyle = t.color.cinema;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = k;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      this.ink = t.color.cinemaInk;
      ctx.globalAlpha = k * a.finalRewardGhost;
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(vw / 2, y + 94, m.finalRewardSigilR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = k;
      this.title(
        ctx,
        truthyOr(o.sigil, () => "◇"),
        vw / 2,
        y + 108,
        t.type.display,
      );
      this.tag(
        ctx,
        truthyOr(o.label, () => "ADVENTURE COMPLETE"),
        vw / 2,
        y + 160,
        color,
        "center",
        t.type.caption,
      );
      this.title(
        ctx,
        truthyOr(o.title, () => "THE WORLD REMEMBERS"),
        vw / 2,
        y + 210,
        t.type.h2,
      );
      ctx.fillStyle = color;
      ctx.fillRect(vw / 2 - m.finalRewardRuleW / 2, y + 230, m.finalRewardRuleW, 3);
      this.text(
        ctx,
        truthyOr(o.reward, () => "RESTORED BLADE TRAIL"),
        vw / 2,
        y + 278,
        t.type.lead,
        "center",
        k * a.soft,
      );
      if (o.detail) this.text(ctx, o.detail, vw / 2, y + 312, t.type.caption, "center", k * a.cinemaHint);
      this.cinematicPrompt(ctx, {
        text: o.hint ?? "",
        x: vw / 2,
        y: y + h - m.finalRewardPromptBottom,
        align: "center",
        amount: k,
        color,
      });
      this.ink = savedInk;
      ctx.restore();
      return { x, y, w, h, actionsY: y + actionsAt };
    },
    // Right-aligned pips. A width spreads the same count across a full progress row.
    pips(
      this: UiRuntime,
      ctx: CanvasRenderingContext2D,
      xRight: number,
      y: number,
      count: number,
      filled: number,
      color?: string,
      width?: number,
    ) {
      const height = width !== undefined && width < 100 ? 6 : 9;
      const gap = width === undefined ? 5 : Math.min(5, width / (count * 4));
      const pipWidth = width === undefined ? height : (width - (count - 1) * gap) / count;
      const top = y - height / 2;
      for (let index = 0; index < count; index++) {
        const left = xRight - (count - index) * (pipWidth + gap) + gap;
        if (index < filled) {
          ctx.fillStyle = truthyOr(color, () => this.t.color.accent);
          ctx.fillRect(left, top, pipWidth, height);
        } else if (width === undefined) {
          ctx.strokeStyle = this.t.color.disabled;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(left, top, pipWidth, height);
        } else {
          ctx.fillStyle = this.t.color.disabled;
          ctx.fillRect(left, top, pipWidth, height);
        }
      }
    },
    // ---- OVERLAY ------------------------------------------------------------
    // dim the frozen world behind an overlay (fades to PAPER, so overlay text is
    // always inked black regardless of the biome underneath)
    // Theme-safe: the dim and the live ink are always a contrasting pair. Dark ink
    // fades the world toward paper; light ink (dark-biome themes, modals) fades it
    // toward the dark scrim instead, so text on the dim never washes out.
    dim(this: UiRuntime, ctx: CanvasRenderingContext2D, w: number, h: number, a?: number) {
      const ox = overscan.x;
      const oy = overscan.y;
      ctx.globalAlpha = a ?? 0.78;
      ctx.fillStyle = inkIsLight(this.ink) ? this.t.color.scrim : this.t.color.paper;
      ctx.fillRect(-ox, -oy, w + ox * 2, h + oy * 2); // reach the true screen edges in fullscreen
      ctx.globalAlpha = 1;
    },
    // scroll affordance ("▲ scroll ▼") for long lists
    scrollHint(
      this: UiRuntime,
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      canUp: boolean,
      canDown: boolean,
      align: CanvasTextAlign = "center",
    ) {
      this.text(
        ctx,
        (canUp ? "▲ " : "") + "SCROLL" + (canDown ? " ▼" : ""),
        x,
        y,
        this.t.type.caption,
        align,
        this.t.alpha.muted,
      );
    },
    // ---- MENU AMBIENCE + STRUCTURE -----------------------------------------
    // a faint, slowly drifting "tear-slash" backdrop drawn behind every menu screen.
    // Monochrome with occasional accent so it reads as motion, never as clutter.
  };
}
