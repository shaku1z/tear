import { FinaleController } from "./finale-controller";

export interface CampaignControllerConfig {
  readonly finale: {
    readonly anchorRadius: number;
    readonly worldZoom: number;
    readonly silence: number;
    readonly wound: number;
    readonly relics: number;
    readonly cutAutoAt: number;
    readonly cutAutoStep: number;
    readonly cutSpeed: number;
    readonly restorationMin: number;
    readonly epilogueReveal: number;
    readonly rewardHold: number;
  };
}

export function createFinaleController(config: CampaignControllerConfig): FinaleController {
  return new FinaleController(config.finale);
}
