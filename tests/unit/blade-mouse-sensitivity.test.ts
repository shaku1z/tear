import { describe, expect, it } from "vitest";

import { CONFIG } from "../../src/config/game-config";
import { clamp, len, lerp, lerpAngle } from "../../src/domain/geometry";
import { createBlade } from "../../src/gameplay/entities/blade";

describe("blade mouse sensitivity contract", () => {
  it("scales captured relative mouse deltas using the applied sensitivity", () => {
    const config = structuredClone(CONFIG);
    config.players[0].blade.aimSensitivity = 0.4;
    const Input = {
      touchAim: false,
      stickAim: null,
      locked: true,
      mouseX: 0,
      mouseY: 0,
      tetherHeld: false,
      consumeDelta: () => ({ x: 10, y: -5 }),
    };
    const Blade = createBlade({
      CLOCK: { sim: 0 },
      CONFIG: config,
      Input,
      presentation: { draw: () => undefined },
      clamp,
      len,
      lerp,
      lerpAngle,
    });
    const blade = new Blade(config.players[0]);
    blade.aimX = 0;
    blade.aimY = 0;

    blade._updateAim({ x: 0, y: 0 }, 1 / 60);

    expect(blade.aimX).toBeCloseTo(4);
    expect(blade.aimY).toBeCloseTo(-2);
  });

  it("samples captured mouse movement before a recorded aim override is applied", () => {
    const config = structuredClone(CONFIG);
    config.players[0].blade.aimSensitivity = 0.4;
    let consumed = 0;
    const Blade = createBlade({
      CLOCK: { sim: 0 },
      CONFIG: config,
      Input: {
        touchAim: false,
        stickAim: null,
        locked: true,
        mouseX: 0,
        mouseY: 0,
        tetherHeld: false,
        consumeDelta: () => {
          consumed += 1;
          return { x: 10, y: -5 };
        },
      },
      presentation: { draw: () => undefined },
      clamp,
      len,
      lerp,
      lerpAngle,
    });
    const blade = new Blade(config.players[0]);
    blade.aimX = 0;
    blade.aimY = -80;
    blade.aimOverride = { x: -500, y: 500 };

    const sampled = blade.captureDeviceAim({ x: 100, y: 100 });

    expect(sampled).toEqual({ x: 4, y: -82 });
    expect(consumed).toBe(1);
  });

  it("keeps the player's own pointer aim when an online run applies each aim ticks after it was captured", () => {
    const config = structuredClone(CONFIG);
    config.players[0].blade.aimSensitivity = 1;
    let reads = 0;
    const Blade = createBlade({
      CLOCK: { sim: 0 },
      CONFIG: config,
      Input: {
        touchAim: false,
        stickAim: null,
        locked: true,
        mouseX: 0,
        mouseY: 0,
        tetherHeld: false,
        // The player sweeps the mouse steadily right. The movement arrives with each drawn frame (60 a
        // second) and the run takes two ticks a frame (120 a second): one tick reads it, the next reads none.
        consumeDelta: () => ({ x: reads++ % 2 === 0 ? 6 : 0, y: 0 }),
      },
      presentation: { draw: () => undefined },
      clamp,
      len,
      lerp,
      lerpAngle,
    });
    const hand = { x: 0, y: 0 };
    // Online, the aim captured now is applied a few ticks later (input delay), on both games at once.
    const delay = 3;
    const play = (captureAhead: (blade: InstanceType<typeof Blade>) => { x: number; y: number }) => {
      const blade = new Blade(config.players[0]);
      blade.aimX = 0;
      blade.aimY = -20;
      const sent: { x: number; y: number }[] = [];
      for (let tick = 0; tick < 12; tick += 1) {
        sent.push({ ...captureAhead(blade) });
        // Until the first captured aim arrives the run applies the aim it started with.
        const applied = sent[tick - delay] ?? { x: 0, y: -20 };
        blade.aimOverride = { x: hand.x + applied.x, y: hand.y + applied.y };
        blade._updateAim(hand, 1 / 120);
      }
      return sent;
    };
    // The cause: movement added to the simulated aim, which is the one captured three ticks earlier,
    // sends an aim that jumps back again and again (the crosshair flickers).
    reads = 0;
    const fromSimulated = play((blade) => blade.captureDeviceAim(hand)).map(({ x }) => x);
    expect(fromSimulated.some((x, tick) => tick > 0 && x < (fromSimulated[tick - 1] ?? 0))).toBe(true);
    reads = 0;
    let pointer: { x: number; y: number } | null = null;
    const sent = play((blade) => (pointer = blade.aheadAim(hand, pointer)));
    // The aim the player sends follows the mouse: it moves right with each frame's movement and never back.
    expect(sent.map(({ x }) => x)).toEqual([6, 6, 12, 12, 18, 18, 24, 24, 30, 30, 36, 36]);
    expect(new Set(sent.map(({ y }) => y))).toEqual(new Set([-20]));
  });
});
