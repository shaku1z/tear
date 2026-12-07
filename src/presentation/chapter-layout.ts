/**
 * Pure geometry of the living-biome chapter composition (no canvas).
 *
 * The chapter card (and the finale's epilogue card) sits in the upper sky on one side of the arena, above its
 * platforms; `tests/unit/chapter-card.test.ts` proves that for every authored stage. The renderer measures with the
 * live canvas, the test with the fonts' fixed advances, and both run this one layout.
 */
/** The chapter card's geometry tokens (`chapterCard*` in ui-tokens.ts), in logical pixels. */
export interface ChapterCardTokens {
  readonly panelY: number;
  /** From the composition's screen edge to the text's anchor. */
  readonly textInset: number;
  /** Panel padding on the screen-edge side of the text, and on the arena side. */
  readonly outerPad: number;
  readonly innerPad: number;
  readonly padBottom: number;
  readonly markY: number;
  readonly markSize: number;
  readonly titleY: number;
  readonly titleSize: number;
  /** The widest the title may set; a longer title steps its size down to fit. */
  readonly titleMaxW: number;
  readonly ruleY: number;
  readonly ruleW: number;
  readonly lineY: number;
  readonly lineSize: number;
}

/** Width of `text` as the card draws it (tracking included) in one role at one size. */
export type ChapterCardMeasure = (text: string, role: "mark" | "title" | "line", size: number) => number;

export interface ChapterCardLayout {
  readonly side: "left" | "right";
  /** Where every text row is anchored: its left edge (left side) or right edge (right side). */
  readonly anchorX: number;
  readonly titleSize: number;
  readonly ruleX: number;
  readonly panel: Readonly<{ x: number; y: number; w: number; h: number }>;
}

/**
 * The chapter card's composition (cinematics PR 7): the card sits in the upper sky on its stage's composition side
 * (`chapterArt.composition`), text anchored to that edge, on a panel sized to its text. The title steps down to
 * `titleMaxW`, which with the band's height keeps every stage's platforms clear (`tests/unit/chapter-card.test.ts`).
 */
export function layoutChapterCard(
  input: Readonly<{ side: string; viewWidth: number; mark: string; title: string; line: string }>,
  tokens: ChapterCardTokens,
  measure: ChapterCardMeasure,
): ChapterCardLayout {
  const side = input.side === "right" ? "right" : "left";
  const natural = input.title ? measure(input.title, "title", tokens.titleSize) : 0;
  const titleSize = natural > tokens.titleMaxW ? (tokens.titleSize * tokens.titleMaxW) / natural : tokens.titleSize;
  const textW = Math.max(
    input.title ? measure(input.title, "title", titleSize) : 0,
    input.mark ? measure(input.mark, "mark", tokens.markSize) : 0,
    input.line ? measure(input.line, "line", tokens.lineSize) : 0,
    tokens.ruleW,
  );
  const anchorX = side === "right" ? input.viewWidth - tokens.textInset : tokens.textInset;
  const w = textW + tokens.outerPad + tokens.innerPad;
  const x = side === "right" ? anchorX - textW - tokens.innerPad : anchorX - tokens.outerPad;
  return {
    side,
    anchorX,
    titleSize,
    ruleX: side === "right" ? anchorX - tokens.ruleW : anchorX,
    panel: { x, y: tokens.panelY, w, h: tokens.lineY + tokens.padBottom - tokens.panelY },
  };
}
