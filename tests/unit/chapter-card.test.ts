/**
 * The chapter card (plans/active/CINEMATICS_OVERHAUL.md, PR 7): an Adventure chapter opens with its card over the
 * live arena. The player is in control from the first tick; the chapter's first wave waits until the card ends
 * (2.4 s) or a player throws, whichever comes first. Moving the aim swings the blade and does not end it.
 */
import { describe, expect, it } from "vitest";

import { beginRunChapter, runChapterGatesWave } from "../../src/gameplay/campaign/run-chapter";
import { STAGE_BEAT_KINDS, chapterBeat, chapterHoldsWave, type StageBeat } from "../../src/gameplay/stage-beat";
import { STAGES } from "../../src/gameplay/stages";
import { layoutChapterCard, type ChapterCardMeasure } from "../../src/presentation/chapter-layout";
import { createUiState } from "../../src/presentation/ui-tokens";
import { CANONICAL_ENGINEERING_SCENARIOS } from "../../src/tearbench";
import { createProductionHeadlessEnvironment } from "../../src/playtest/headless/production-headless-environment";

function port(mode: string) {
  let beat: StageBeat | null = null;
  return {
    run: () => ({ mode }),
    stageAt: (index: number) => STAGES[index],
    setStageBeat: (next: StageBeat | null) => {
      beat = next;
    },
    beat: () => beat,
  };
}

describe("a chapter's card", () => {
  it("is written from the stage's chapter data in every Adventure chapter, and in no other mode", () => {
    STAGES.forEach((stage, index) => {
      const adventure = port("campaign");
      beginRunChapter(adventure, index);
      expect(adventure.beat()).toEqual(chapterBeat(stage));
      expect(adventure.beat()).toMatchObject({
        kind: "chapter",
        mark: `CHAPTER ${stage.chapter.number}`,
        title: stage.chapter.title,
        line: stage.chapter.intro,
        accent: stage.accent,
        ticks: STAGE_BEAT_KINDS.chapter.ticks,
      });
      expect(chapterHoldsWave(adventure.beat())).toBe(true);
      for (const mode of ["endless", "bossonly", "tutorial"]) {
        const other = port(mode);
        beginRunChapter(other, index);
        expect(runChapterGatesWave(other, index)).toBe(false);
        expect(other.beat()).toBeNull();
      }
    });
  });
});

describe("where a chapter's card sits", () => {
  const m = createUiState({ bomber: "#f80", charger: "#e33", perfect: "#1cc" }).t.metric;
  const tokens = {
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
  };
  // Upper bounds on the drawn widths: the condensed display face sets capitals at about 0.42 em and the mono
  // body face at 0.6 em, so a card measured here is at least as wide as the one the game draws.
  const track = { mark: m.chapterCardMarkTrack, title: m.chapterCardTitleTrack, line: m.chapterCardLineTrack };
  const measure: ChapterCardMeasure = (text, role, size) =>
    text.length * size * (role === "title" ? 0.46 : 0.62) + (text.length - 1) * track[role];

  it.each([1200, 1600, 2048])("clears every platform of every Adventure stage, on its own side, %i wide", (width) => {
    for (const stage of STAGES) {
      const card = layoutChapterCard(
        {
          side: stage.chapterArt.composition,
          viewWidth: width,
          mark: `CHAPTER ${stage.chapter.number}`,
          title: stage.chapter.title,
          line: stage.chapter.intro,
        },
        tokens,
        measure,
      );
      const { panel } = card;
      expect(panel.x, stage.id).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.w, stage.id).toBeLessThanOrEqual(width);
      // Platforms are authored for 1600x900 and centred in a wider or narrower view (`stagePlatforms`).
      const ox = (width - 1600) / 2;
      for (const authored of stage.layout) {
        const platform = { ...authored, x: authored.x + ox };
        const apart =
          panel.x + panel.w <= platform.x ||
          platform.x + platform.w <= panel.x ||
          panel.y + panel.h <= platform.y ||
          platform.y + platform.h <= panel.y;
        expect(apart, `${stage.id}: the card covers the platform at ${String(platform.x)},${String(platform.y)}`).toBe(
          true,
        );
      }
    }
  });
});

describe("the Adventure opening", () => {
  const scenario = CANONICAL_ENGINEERING_SCENARIOS.find(
    (entry) => entry.start.mode === "campaign" && entry.backends.includes("headless"),
  );

  function open() {
    if (scenario === undefined) throw new Error("no headless Adventure scenario to open");
    const environment = createProductionHeadlessEnvironment();
    environment.reset(scenario);
    const card = () => environment.world().stageBeat()?.kind === "chapter";
    const living = () =>
      environment
        .world()
        .enemies()
        .filter((enemy) => !enemy.dead).length;
    return { environment, card, living };
  }

  it("lets the player move under the card, and a throw ends the card and starts the wave (a swing does not)", () => {
    const { environment, card, living } = open();
    try {
      expect(card()).toBe(true);
      const start = environment.policyObservation().player.x;
      for (let tick = 0; tick < 60; tick += 1) {
        environment.step([{ type: "move", x: 1_000, y: 0 }]);
        expect(card()).toBe(true);
        expect(living()).toBe(0);
      }
      expect(environment.policyObservation().player.x).not.toBe(start);
      environment.step([{ type: "weapon", intent: "throw", phase: "pressed" }]);
      expect(card()).toBe(false);
      environment.step([{ type: "weapon", intent: "throw", phase: "released" }]);
      let ticks = 0;
      while (living() === 0 && ticks < 20 * 120) {
        environment.step([]);
        ticks += 1;
      }
      expect(living()).toBeGreaterThan(0);
    } finally {
      environment.dispose();
    }
  });

  it("ends the card after its 2.4 s when the player does not attack", () => {
    const { environment, card, living } = open();
    try {
      let ticks = 0;
      while (card() && ticks < 1_000) {
        environment.step([]);
        expect(living()).toBe(0);
        ticks += 1;
      }
      expect(ticks).toBeGreaterThanOrEqual(STAGE_BEAT_KINDS.chapter.ticks - 1);
      expect(ticks).toBeLessThanOrEqual(STAGE_BEAT_KINDS.chapter.ticks);
    } finally {
      environment.dispose();
    }
  });
});
