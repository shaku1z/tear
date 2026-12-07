/**
 * The Codex STORY tab (plans/active/CINEMATICS_OVERHAUL.md, PR 7): play shows only each chapter's card, so the
 * prologue, every chapter's pages, every fallen boss's outro and the ending are read here, in Adventure order.
 */
import { describe, expect, it } from "vitest";

import { CAMPAIGN_ENDING, CAMPAIGN_INTRO } from "../../src/gameplay/campaign/chapter-controller";
import { STAGES } from "../../src/gameplay/stages";
import {
  CODEX_TABS,
  STORY_ENTRY_PITCH,
  STORY_ROWS,
  buildCodexScreenSnapshot,
  buildStoryEntries,
} from "../../src/presentation/codex-snapshots";

const story = buildStoryEntries(CAMPAIGN_INTRO, STAGES, "#fff", CAMPAIGN_ENDING);

describe("the Codex story", () => {
  it("lists the prologue, then each chapter's pages and its boss outro, then the ending, with nothing left out", () => {
    const expected = [
      ...CAMPAIGN_INTRO.map((page) => ["PROLOGUE", page.label, page.text]),
      ...STAGES.flatMap((stage) =>
        [...stage.chapter.pages, stage.chapter.bossOutro].map((page) => [
          `CHAPTER ${stage.chapter.number}  ·  ${stage.chapter.title}`,
          page.label,
          page.text,
        ]),
      ),
      ["EPILOGUE", CAMPAIGN_ENDING.label, CAMPAIGN_ENDING.text],
    ];
    expect(story.map((entry) => [entry.chapter, entry.label, entry.text])).toEqual(expected);
    STAGES.forEach((stage) => {
      expect(story.filter((entry) => entry.chapter.startsWith(`CHAPTER ${stage.chapter.number} `))).not.toHaveLength(0);
    });
  });

  it("is its own Codex tab that scrolls through every entry", () => {
    expect(CODEX_TABS.map(([id]) => id)).toContain("story");
    const { view, maximumScroll } = buildCodexScreenSnapshot({
      tab: "story",
      filter: "all",
      sort: "default",
      scroll: 0,
      tabs: CODEX_TABS,
      abilityCards: [],
      abilityFilters: [],
      bestiaryCards: [],
      bestiaryFilters: [],
      bestiaryFilter: "all",
      story,
    });
    expect(view.story).toEqual(story);
    expect(maximumScroll).toBe(Math.max(0, (story.length - STORY_ROWS) * STORY_ENTRY_PITCH));
  });
});
