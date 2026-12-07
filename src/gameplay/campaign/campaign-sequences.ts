import type {
  FinaleCinematicBeat,
  FinaleCinematicChannel,
  FinaleCinematicDirector,
  FinaleCinematicScript,
} from "./finale-runtime";

export {
  beginFinaleRestoration,
  launchAdventureFinale,
  severNextFinaleAnchor,
  type FinaleCutOptions,
  type FinaleSequenceLaunchOptions,
} from "./finale-runtime";

export type CampaignCinematicDirector = FinaleCinematicDirector;
export type CampaignCinematicBeat<Context> = FinaleCinematicBeat<Context>;
export type CampaignCinematicScript<Context> = FinaleCinematicScript<Context>;

export type CampaignCinematicChannel = FinaleCinematicChannel;
