import { describe, expect, it } from "vitest";

import { FinaleController } from "../../src/gameplay/campaign/finale-controller";

describe("finale controller", () => {
  const config = {
    anchorRadius: 30,
    worldZoom: 0.8,
    silence: 1,
    wound: 2,
    relics: 3,
    cutAutoAt: 4,
    cutAutoStep: 1,
    cutSpeed: 500,
    restorationMin: 2,
    epilogueReveal: 1,
    rewardHold: 1,
  };

  it("preserves anchor geometry and restoration unlock order", () => {
    const controller = new FinaleController(config);
    const result = controller.start({
      campaign: true,
      recovered: false,
      prepared: { isNew: true },
      player: { x: 800, y: 500 },
      viewport: { width: 1600, height: 900 },
      score: 1200,
      formattedTime: "01:23",
      perfectColor: "cyan",
    });
    expect(result.state?.anchors).toEqual([
      { x: 632, y: 428, r: 30, depth: 0.62, cut: false },
      { x: 974, y: 534, r: 30, depth: 0.82, cut: false },
      { x: 808, y: 326, r: 30, depth: 1, cut: false },
    ]);
    controller.sever(false, { x: 1, y: -1 }, "cyan", false, false);
    expect(controller.state).toMatchObject({
      severed: 1,
      restoredColor: true,
      restoredGravity: false,
      tearClosed: false,
    });
    controller.sever(false, { x: 1, y: -1 }, "cyan", false, false);
    controller.sever(false, { x: 1, y: -1 }, "cyan", false, false);
    expect(controller.state).toMatchObject({ severed: 3, restoredGravity: true, tearClosed: true });
  });

  it("emits relic cues once and auto-severs on the authored clock", () => {
    const controller = new FinaleController(config);
    controller.start({
      campaign: true,
      recovered: false,
      prepared: { isNew: false },
      player: { x: 800, y: 500 },
      viewport: { width: 1600, height: 900 },
      score: 1,
      formattedTime: "00:01",
      perfectColor: "cyan",
    });
    controller.enterBeat("relics", 1600);
    expect(controller.updateBeat(1, 0.51).filter((intent) => intent.type === "sound")).toHaveLength(2);
    expect(controller.updateBeat(1.1, 0.51).filter((intent) => intent.type === "sound")).toHaveLength(0);
    controller.enterBeat("cut", 1600);
    controller.updateBeat(4, 0);
    expect(controller.state?.severed).toBe(1);
  });
});
