import { FinaleController, type FinaleConfig } from "./finale-controller";

export interface CampaignControllerConfig {
  readonly finale: FinaleConfig;
}

export function createFinaleController(config: CampaignControllerConfig): FinaleController {
  return new FinaleController(config.finale);
}
