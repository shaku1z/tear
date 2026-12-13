import type { AchievementsScreenView, ProfileScreenView, ScreenRenderContext } from "./contracts";
import { clipBody, page, pageFooter, tabs } from "./screen-primitives";
import { createCompactProfile } from "./compact-profile";
import { createAchievementsSheet } from "./achievements-sheet";
import { createProfileSheet } from "./profile-sheet";

export function createProfileAchievementRenderers(context: ScreenRenderContext) {
  const { ui } = context;
  // Phone landscape (compact density) composes these screens as compact pages. Only touch reaches
  // compact density, so production builds (no touch while mobile is paused) leave the layout out.
  const compact = __TEAR_MOBILE__ ? createCompactProfile(context) : null,
    sheetAchievements = createAchievementsSheet(context),
    sheetProfile = createProfileSheet(context);

  function profile(view: ProfileScreenView): void {
    if (compact !== null && ui.density.compact) {
      compact.profile(view);
      return;
    }
    // Without touch's compact density, PROFILE floats on the shared sheet.
    sheetProfile(view);
  }

  function achievements(view: AchievementsScreenView): void {
    // Without touch, Achievements floats on the shared sheet; touch layouts keep the page below.
    if (!ui.density.touch) {
      sheetAchievements(view);
      return;
    }
    if (compact !== null && ui.density.compact) {
      compact.achievements(view);
      return;
    }
    const { canvas } = context;
    const gold = "#e0a326";
    const layout = page(context, { title: "ACHIEVEMENTS", subtitle: "master the blade · earn shards", hue: gold });
    const x = layout.left,
      width = layout.contentWidth;
    if (view.dailies) {
      ui.tag(canvas, "DAILY CHALLENGES", x, 172, ui.readable(ui.t.color.accent), "left", ui.t.type.micro);
      if (view.resetsIn)
        ui.tag(canvas, `RESETS IN ${view.resetsIn}`, x + width, 172, ui.t.color.muted, "right", ui.t.type.micro);
      view.dailies.slice(0, 3).forEach((daily, index) => {
        const cardWidth = (width - 32) / 3,
          cardX = x + index * (cardWidth + 16),
          y = 182;
        const done = daily.done === true,
          hue = done ? "#2f9e6b" : ui.t.color.accent;
        ui.card(canvas, cardX, y, cardWidth, 84, false);
        ui.accentStrip(canvas, cardX, y, cardWidth, hue);
        canvas.font = ui.font(ui.t.type.label, true);
        const reward = done ? "✓ DONE" : daily.reward,
          rewardWidth = canvas.measureText(reward).width;
        ui.textBox(canvas, daily.label, cardX + 16, y + 30, cardWidth - 48 - rewardWidth, {
          size: ui.t.type.body,
          floor: ui.t.type.caption,
          maxLines: 1,
        });
        ui.tag(canvas, reward, cardX + cardWidth - 16, y + 30, ui.readable(hue), "right", ui.t.type.label);
        ui.bar(canvas, cardX + 16, y + 46, cardWidth - 32, 6, daily.goal > 0 ? daily.current / daily.goal : 0, hue);
        ui.text(
          canvas,
          `${daily.current.toLocaleString("en-US")} / ${daily.goal.toLocaleString("en-US")}`,
          cardX + 16,
          y + 72,
          ui.t.type.micro,
          "left",
          ui.t.alpha.soft,
        );
      });
      canvas.globalAlpha = 0.06;
      canvas.fillStyle = ui.ink;
      canvas.fillRect(x, 278, width, 44);
      canvas.globalAlpha = 1;
      canvas.fillStyle = ui.t.color.accent;
      canvas.fillRect(x, 278, 4, 44);
      ui.tag(
        canvas,
        `◆ ${(view.shards ?? 0).toLocaleString("en-US")} SHARDS`,
        x + 22,
        307,
        ui.readable("#0f9fb0"),
        "left",
        22,
      );
      ui.bar(canvas, x + 270, 297, 180, 6, view.total > 0 ? view.unlocked / view.total : 0, ui.t.color.accent);
      ui.tag(
        canvas,
        `${String(view.unlocked)} / ${String(view.total)}`,
        x + 462,
        305,
        ui.ink,
        "left",
        ui.t.type.caption,
      );
      if (view.nextUp)
        ui.textBox(canvas, `NEXT UP ▸  ${view.nextUp}`, x + width - 22, 305, width - 600, {
          size: ui.t.type.micro,
          bold: true,
          align: "right",
          color: ui.readable(ui.t.color.accent),
          maxLines: 1,
        });
    }
    tabs(context, view.categories, (id) => ({ type: "achievements.selectCategory", id }), view.dailies ? 332 : 160);
    achievementGrid(view, view.dailies ? 386 : 214, layout.bodyBottom);
    pageFooter(context, { canScrollUp: view.canScrollUp, canScrollDown: view.canScrollDown });
  }

  function achievementGrid(view: AchievementsScreenView, top: number, bottom: number): void {
    const { canvas } = context;
    const cardWidth = 548,
      rowHeight = 124,
      cardHeight = 110;
    const left = context.width / 2 - cardWidth - 12;
    const offsetRows = Math.max(0, Math.floor(context.scroll / rowHeight));
    const offsetWithinRow = context.scroll - offsetRows * rowHeight;
    clipBody(context, top - 6, bottom, () => {
      view.cards.slice(offsetRows * 2).forEach((card, localIndex) => {
        const column = localIndex % 2,
          row = Math.floor(localIndex / 2);
        const x = left + column * (cardWidth + 24),
          y = top + row * rowHeight - offsetWithinRow;
        if (y < top - rowHeight || y > bottom) return;
        const unlocked = card.locked !== true,
          rarityColor = card.accent ?? ui.t.color.muted;
        const rarityInk = unlocked ? ui.readable(rarityColor) : ui.t.color.muted;
        ui.card(
          canvas,
          x,
          y,
          cardWidth,
          cardHeight,
          false,
          unlocked
            ? { edge: rarityColor, ...(card.shimmer === undefined ? {} : { shimmer: card.shimmer }) }
            : { dashed: true },
        );
        if (unlocked) {
          canvas.globalAlpha = 0.07;
          canvas.fillStyle = rarityColor;
          canvas.fillRect(x, y, cardWidth, cardHeight);
          canvas.globalAlpha = 1;
          ui.spine(canvas, x, y, cardHeight, rarityColor);
        }
        const textX = x + 90,
          rewardsWidth = 150,
          textWidth = cardWidth - (textX - x) - rewardsWidth - 12;
        ui.seal(canvas, x + 45, y + 51, 24, rarityColor, card.glyph ?? "★", !unlocked);
        const title = ui.fitText(canvas, card.label, textWidth, {
          size: ui.t.type.lead,
          floor: ui.t.type.label,
          bold: true,
        });
        canvas.save();
        canvas.globalAlpha = unlocked ? 1 : 0.72;
        ui.displayText(canvas, title.lines[0] ?? card.label, textX, y + 32, title.size);
        canvas.restore();
        if (card.badge) ui.tag(canvas, card.badge, textX, y + 51, rarityInk, "left", ui.t.type.micro);
        if (card.description)
          ui.textBox(canvas, card.description, textX, y + 69, cardWidth - (textX - x) - 16, {
            size: ui.t.type.micro,
            maxLines: 1,
            alpha: unlocked ? ui.t.alpha.soft : ui.t.alpha.muted,
          });
        const barWidth = cardWidth - (textX - x) - 110;
        ui.bar(canvas, textX, y + 82, barWidth, 5, card.progress ?? 0, unlocked ? rarityColor : ui.t.color.accent);
        if (card.progressLabel) ui.tag(canvas, card.progressLabel, textX, y + 101, rarityInk, "left", ui.t.type.micro);
        if (card.rewardPrimary)
          ui.tag(
            canvas,
            card.rewardPrimary,
            x + cardWidth - 16,
            y + 32,
            unlocked ? ui.readable("#13c4d6") : ui.t.color.muted,
            "right",
            ui.t.type.micro,
          );
        if (card.rewardSecondary)
          ui.tag(
            canvas,
            card.rewardSecondary,
            x + cardWidth - 16,
            y + 50,
            unlocked ? ui.readable(ui.t.color.accent) : ui.t.color.muted,
            "right",
            ui.t.type.micro,
          );
        if (card.footer) ui.tag(canvas, card.footer, x + cardWidth - 16, y + 101, rarityInk, "right", ui.t.type.micro);
        if (y >= top - 6 && y + cardHeight <= bottom)
          context.enqueue({
            x,
            y,
            w: cardWidth,
            h: cardHeight,
            label: "",
            hiddenBox: true,
            action: { type: "achievements.inspect", id: card.id },
          });
      });
    });
  }

  return { profile, achievements };
}
