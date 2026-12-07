import type { PreparedVictory } from "../run/outcome-planner";
import type { CampaignCinematicChannel } from "./campaign-sequences";
import { beginRunChapter, runChapterGatesWave, type RunChapterPort } from "./run-chapter";
import { createFinaleRuntime, type FinaleBladeSegment, type FinaleIntentPorts } from "./finale-runtime";
import type { FinaleIntent } from "./finale-controller";
import type { CampaignRuntimeState } from "./campaign-runtime-state";
import type { StageBeat } from "../stage-beat";

export interface LiveCampaignRun {
  readonly mode: string;
  _victoryPrepared?: PreparedVictory;
  readonly finalBossDeath?: Readonly<{ x: number; y: number }>;
  readonly score: number;
  readonly runTime: number;
}

export interface LiveCampaignActor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
}

export interface LiveCampaignBlade {
  readonly tipVX?: number;
  readonly tipVY?: number;
}

export type LiveFinaleBladeSegment = FinaleBladeSegment;

export interface LiveCampaignRuntimePort {
  readonly runtime: CampaignRuntimeState;
  readonly cinema: CampaignCinematicChannel;
  readonly run: () => LiveCampaignRun | null;
  readonly player: () => LiveCampaignActor;
  readonly blade: () => LiveCampaignBlade;
  readonly stageAt: RunChapterPort["stageAt"];
  readonly setStageBeat: (beat: StageBeat | null) => void;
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

export interface LiveCampaignRuntimeApi {
  readonly clearFinaleBinding: ReturnType<typeof createFinaleRuntime>["clearBinding"];
  readonly captureFinaleBinding: ReturnType<typeof createFinaleRuntime>["captureBinding"];
  readonly stageFinaleBinding: ReturnType<typeof createFinaleRuntime>["stageBinding"];
  /** Opens the stage's chapter card, or lets its wave go at once (`beginRunChapter`). */
  readonly beginChapter: (index: number) => void;
  /** Whether the stage at `index` opens with a chapter card (`runChapterGatesWave`). */
  readonly chapterGatesWave: (index: number) => boolean;
  readonly severFinaleAnchor: (assisted: boolean) => boolean;
  readonly beginFinaleRestoration: () => void;
  readonly tryFinaleBladeCut: (segment: LiveFinaleBladeSegment) => void;
  readonly startAdventureFinale: (death?: Readonly<{ x: number; y: number }>, recovered?: boolean) => void;
}

/** Bound campaign API that owns all spanning chapter/finale orchestration and intent dispatch. */
export function createLiveCampaignRuntime(port: LiveCampaignRuntimePort): LiveCampaignRuntimeApi {
  const chapterPort: RunChapterPort = { run: port.run, stageAt: port.stageAt, setStageBeat: port.setStageBeat };
  const finale = createFinaleRuntime({
    runtime: port.runtime,
    cinema: port.cinema,
    run: port.run,
    player: port.player,
    blade: port.blade,
    intents: port.finaleIntents,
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
    clearFinaleBinding: finale.clearBinding,
    captureFinaleBinding: finale.captureBinding,
    stageFinaleBinding: finale.stageBinding,
    beginChapter: (index) => {
      beginRunChapter(chapterPort, index);
    },
    chapterGatesWave: (index) => runChapterGatesWave(chapterPort, index),
    severFinaleAnchor: finale.severAnchor,
    beginFinaleRestoration: finale.beginRestoration,
    tryFinaleBladeCut: finale.tryBladeCut,
    startAdventureFinale: finale.start,
  };
  return Object.freeze(api);
}
