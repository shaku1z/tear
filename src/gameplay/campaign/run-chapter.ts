import { chapterBeat, type ChapterCardSource, type StageBeat } from "../stage-beat";

/** What a run's Adventure chapter opening reaches, in live play or in a detached world. */
export interface RunChapterPort {
  readonly run: () => { readonly mode: string } | null;
  readonly stageAt: (index: number) => ChapterCardSource | null | undefined;
  readonly setStageBeat: (beat: StageBeat | null) => void;
}

/** Whether the stage at `index` opens with a chapter card in this run: Adventure stages that have a chapter. */
export function runChapterGatesWave(port: Pick<RunChapterPort, "run" | "stageAt">, index: number): boolean {
  return port.run()?.mode === "campaign" && port.stageAt(index)?.chapter !== undefined;
}

/**
 * The one chapter opening of a run (plans/active/CINEMATICS_OVERHAUL.md, PR 7). An Adventure stage with a chapter
 * writes its chapter card as a stage beat over the live arena, and the chapter's first wave waits for the card
 * (`chapterHoldsWave`): it goes live when the card ends or a player throws. Anywhere else the wave is live at once.
 * The player is in control from the first tick either way.
 */
export function beginRunChapter(port: RunChapterPort, index: number): void {
  const stage = port.stageAt(index);
  if (!runChapterGatesWave(port, index) || stage === null || stage === undefined) return;
  port.setStageBeat(chapterBeat(stage));
}
