/**
 * Adventure chapter data: what each stage's chapter is called and the lore that goes with it. Play shows a
 * chapter as its card (`chapterBeat` in stage-beat.ts); the prologue, the pages and the boss outros are read in
 * the Codex's story tab.
 */
export const CAMPAIGN_INTRO = Object.freeze([
  {
    label: "BEFORE THE DESCENT",
    text: "The sky was torn, and through the wound poured everything that should not be. They named it the Tear.",
  },
  {
    label: "BEFORE THE DESCENT",
    text: "Each soul the Council sent to close it was worn, in time, into the shape of the thing they failed to stop.",
  },
  {
    label: "BEFORE THE DESCENT",
    text: "You are the next to descend. Cut clean. Keep moving. Reach the Source before it wears your shape too.",
  },
] as const);

/** The Adventure's last page, after the finale's epilogue card ("THE FIRST MORNING"); read in the Codex's story tab. */
export const CAMPAIGN_ENDING = Object.freeze({
  label: "THE FIRST MORNING",
  text: "The Tear closes behind you like a held breath let go. Every guardian, every echo of the ones who came before — all of it was the long way of asking whether you'd still be going somewhere when you arrived. You are. Whatever waits on the other side, you walked the whole length of someone else's ending to reach your own beginning. Go finish it.",
});

export interface ChapterPage {
  readonly label: string;
  readonly text: string;
}

export const CHAPTER_TRANSITION_IDS = Object.freeze([
  "ash",
  "steel",
  "ember",
  "bloom",
  "aurora",
  "mirror",
  "void",
] as const);
export type ChapterTransitionId = (typeof CHAPTER_TRANSITION_IDS)[number];
export interface CampaignChapter {
  readonly number: string | number;
  readonly symbol: string;
  readonly title: string;
  readonly intro: string;
  readonly transition?: ChapterTransitionId;
  readonly pages: readonly ChapterPage[];
}
export interface CampaignStage {
  readonly name: string;
  readonly blurb: string;
  readonly accent: string;
  readonly dark?: boolean;
  readonly plat?: string;
  readonly bg?: string;
  readonly chapter: CampaignChapter;
  readonly chapterArt?: Readonly<{ composition: string; wash: string }>;
}
