import { describe, expect, it } from "vitest";

import { createFinaleController } from "../../src/gameplay/campaign/campaign-controller-factory";

const config = {
  finale: {
    anchorRadius: 20,
    worldZoom: 0.8,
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

describe("campaign controller factory", () => {
  it("builds fresh finale controllers from shared runtime tuning", () => {
    expect(createFinaleController(config)).not.toBe(createFinaleController(config));
    const finale = createFinaleController(config);
    expect(finale.anchors(400, 400, { width: 1_600, height: 900 })).toHaveLength(3);
  });
});
