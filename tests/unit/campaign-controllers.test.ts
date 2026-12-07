import { describe, expect, it } from "vitest";

import { FinaleController } from "../../src/gameplay/campaign/finale-controller";

describe("finale controller", () => {
  const config = {
    anchorRadius: 30,
    worldZoom: 0.8,
    openingTicks: 12,
    cutAutoTicks: 24,
    cutAutoStepTicks: 6,
    cutSpeed: 500,
    restorationTicks: 12,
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

  const start = (controller: FinaleController) =>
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
  const idle = { blades: [], standing: false, threw: false, epilogueShowing: false, viewportWidth: 1600 };

  it("plays the whole finale in ticks: opening, cut, restoration, epilogue, then the win", () => {
    const controller = new FinaleController(config);
    const opened = start(controller);
    expect(opened.intents.map((intent) => intent.type)).toContain("sound");
    const sounds: number[] = [];
    let ticks = 0;
    const step = (input: Partial<typeof idle> = {}) => {
      ticks++;
      const result = controller.step({ ...idle, ...input });
      for (const intent of result.intents)
        if (intent.type === "sound" && intent.cue === "final-relic") sounds.push(ticks);
      return result;
    };
    // The opening: four relic cues, each once, then the cut.
    while (controller.state?.phase === "opening") step();
    expect(ticks).toBe(config.openingTicks);
    expect(sounds).toHaveLength(4);
    // No anchor is cut for cutAutoTicks, then one is cut for the player every cutAutoStepTicks.
    const cutAt: number[] = [];
    const severed = (): number => controller.state?.severed ?? 0;
    while (controller.state?.phase === "cut") {
      const before = severed();
      step();
      if (severed() > before) cutAt.push(ticks - config.openingTicks);
    }
    expect(cutAt).toEqual([
      config.cutAutoTicks,
      config.cutAutoTicks + config.cutAutoStepTicks,
      config.cutAutoTicks + 2 * config.cutAutoStepTicks,
    ]);
    // Restoration holds its ticks and waits for the players to stand.
    expect(controller.state?.phase).toBe("restoration");
    for (let tick = 0; tick < config.restorationTicks + 5; tick++) expect(step().epilogue).toBe(false);
    expect(step({ standing: true }).epilogue).toBe(true);
    expect(controller.state?.phase).toBe("epilogue");
    // The epilogue card holds while it shows; it ends at its end or at a throw, and the win follows.
    expect(step({ epilogueShowing: true }).done).toBe(false);
    const done = step({ epilogueShowing: true, threw: true });
    expect(done.done).toBe(true);
    expect(done.intents).toContainEqual({ type: "win-run", campaign: true });
    expect(controller.state).toBeNull();
  });

  it("cuts an anchor the blade's tip passes through fast enough, held or thrown", () => {
    const controller = new FinaleController(config);
    start(controller);
    while (controller.state?.phase === "opening") controller.step(idle);
    const anchor = controller.state?.anchors[0];
    if (anchor === undefined) throw new Error("no anchor");
    const through = { previousX: anchor.x - 20, previousY: anchor.y, x: anchor.x + 20, y: anchor.y };
    controller.step({ ...idle, blades: [{ ...through, speed: config.cutSpeed - 1 }] });
    expect(controller.state?.severed).toBe(0);
    controller.step({
      ...idle,
      blades: [
        { x: 0, y: 0, previousX: 0, previousY: 0, speed: 0 },
        { ...through, speed: config.cutSpeed },
      ],
    });
    expect(controller.state?.severed).toBe(1);
    expect(controller.state?.anchors[0]?.auto).toBe(false);
    // A cut by the player restarts the wait before an assisted cut.
    expect(controller.state?.idle).toBe(1);
  });
});
