import { describe, expect, it, vi } from "vitest";

import { CampaignRuntimeState } from "../../src/gameplay/campaign/campaign-runtime-state";
import { createFinaleController } from "../../src/gameplay/campaign/campaign-controller-factory";

const config = {
  finale: {
    anchorRadius: 10,
    worldZoom: 1,
    silence: 1,
    wound: 1,
    relics: 1,
    cutAutoAt: 1,
    cutAutoStep: 1,
    cutSpeed: 1,
    restorationMin: 1,
    epilogueReveal: 1,
    rewardHold: 1,
  },
};

describe("campaign runtime state", () => {
  it("owns finale synchronization and cinematic protection", () => {
    const createFinale = vi.fn(() => createFinaleController(config));
    const state = new CampaignRuntimeState(createFinale);
    state.applyProtection({ active: true, lastMode: "landing" });
    expect(state.protection()).toEqual({ active: true, lastMode: "landing" });
    expect(state.syncFinale()).toBeNull();
    state.reset();
    expect(state.protection()).toEqual({ active: false, lastMode: null });
  });
});
