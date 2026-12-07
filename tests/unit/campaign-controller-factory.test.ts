import { describe, expect, it } from "vitest";

import { createFinaleController } from "../../src/gameplay/campaign/campaign-controller-factory";

const config = {
  finale: {
    anchorRadius: 20,
    worldZoom: 0.8,
    openingTicks: 12,
    cutAutoTicks: 24,
    cutAutoStepTicks: 6,
    cutSpeed: 1,
    restorationTicks: 12,
  },
};

describe("campaign controller factory", () => {
  it("builds fresh finale controllers from shared runtime tuning", () => {
    expect(createFinaleController(config)).not.toBe(createFinaleController(config));
    const finale = createFinaleController(config);
    expect(finale.anchors(400, 400, { width: 1_600, height: 900 })).toHaveLength(3);
  });
});
