import type { PreparedVictory } from "../run/outcome-planner";
import { beginRunChapter, runChapterGatesWave, type RunChapterPort } from "./run-chapter";
import { createFinaleRuntime, type FinaleIntentPorts } from "./finale-runtime";
import type { FinaleIntent } from "./finale-controller";
import type { CampaignRuntimeState } from "./campaign-runtime-state";
import { epilogueBeat, type StageBeat } from "../stage-beat";

export interface LiveCampaignRun {
  readonly mode: string;
  _victoryPrepared?: PreparedVictory;
  readonly finalBossDeath?: Readonly<{ x: number; y: number }>;
  readonly score: number;
  readonly runTime: number;
}

export interface LiveCampaignActor {
  readonly x: number;
  readonly y: number;
}

export interface LiveCampaignBlade {
  readonly tipVX?: number;
  readonly tipVY?: number;
}

export interface LiveCampaignRuntimePort {
  readonly runtime: CampaignRuntimeState;
  readonly run: () => LiveCampaignRun | null;
  readonly player: () => LiveCampaignActor;
  readonly blade: () => LiveCampaignBlade;
  readonly stageAt: RunChapterPort["stageAt"];
  readonly setStageBeat: (beat: StageBeat | null) => void;
  /** The accent the epilogue card is written in: the restored stage's. */
  readonly epilogueAccent: () => string;
  readonly finaleIntents: FinaleIntentPorts;
  readonly observeFinaleIntents?: (intents: readonly FinaleIntent[]) => void;
  readonly prepareVictory: (campaign: boolean, persistFinale: boolean) => PreparedVictory;
  readonly win: (campaign: boolean) => void;
  readonly formatTime: (seconds: number) => string;
  readonly viewport: Readonly<{ width: number; height: number }>;
  readonly perfectColor: () => string;
  readonly reducedMotion: () => boolean;
  readonly lowGraphics: () => boolean;
}

type FinaleApi = ReturnType<typeof createFinaleRuntime>;

export interface LiveCampaignRuntimeApi {
  readonly captureFinale: FinaleApi["capture"];
  readonly stageFinale: FinaleApi["stage"];
  readonly clearFinale: FinaleApi["clear"];
  readonly cancelFinale: FinaleApi["cancel"];
  /** Opens the stage's chapter card, or lets its wave go at once (`beginRunChapter`). */
  readonly beginChapter: (index: number) => void;
  /** Whether the stage at `index` opens with a chapter card (`runChapterGatesWave`). */
  readonly chapterGatesWave: (index: number) => boolean;
  readonly severFinaleAnchor: FinaleApi["severAnchor"];
  readonly stepFinale: FinaleApi["step"];
  readonly startAdventureFinale: FinaleApi["start"];
}

/** Bound campaign API that owns all spanning chapter/finale orchestration and intent dispatch. */
export function createLiveCampaignRuntime(port: LiveCampaignRuntimePort): LiveCampaignRuntimeApi {
  const chapterPort: RunChapterPort = { run: port.run, stageAt: port.stageAt, setStageBeat: port.setStageBeat };
  const finale = createFinaleRuntime({
    runtime: port.runtime,
    run: port.run,
    player: port.player,
    blade: port.blade,
    intents: port.finaleIntents,
    openEpilogue: () => {
      port.setStageBeat(epilogueBeat(port.epilogueAccent()));
    },
    prepareVictory: port.prepareVictory,
    win: port.win,
    formatTime: port.formatTime,
    viewport: port.viewport,
    perfectColor: port.perfectColor,
    reducedMotion: port.reducedMotion,
    lowGraphics: port.lowGraphics,
    ...(port.observeFinaleIntents === undefined ? {} : { observeIntents: port.observeFinaleIntents }),
  });
  const api: LiveCampaignRuntimeApi = {
    captureFinale: finale.capture,
    stageFinale: finale.stage,
    clearFinale: finale.clear,
    cancelFinale: finale.cancel,
    beginChapter: (index) => {
      beginRunChapter(chapterPort, index);
    },
    chapterGatesWave: (index) => runChapterGatesWave(chapterPort, index),
    severFinaleAnchor: finale.severAnchor,
    stepFinale: finale.step,
    startAdventureFinale: finale.start,
  };
  return Object.freeze(api);
}
