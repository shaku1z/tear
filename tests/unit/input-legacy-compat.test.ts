import { describe, expect, it, vi } from "vitest";
import { createLegacyInputCompatibility, type LegacyBrowserPorts } from "../../src/input/legacy-compat";

describe("legacy input compatibility composition", () => {
  it("injects dependencies and preserves the callable lexical identifiers", () => {
    const ports: LegacyBrowserPorts = {
      config: { view: { w: 1_600, h: 900 } },
      safeArea: { l: 0, r: 0, t: 0, b: 0 },
      overscan: { x: 0, y: 0 },
      window: {} as Window,
      document: {} as Document,
      navigator: {} as Navigator,
      performance: {} as Performance,
    };
    const Input = { name: "Input" };
    const PAD = { name: "PAD" };
    const PAD_PRESETS = { default: { jump: [0] } };
    const createInput = vi.fn(() => Input);
    const createGamepad = vi.fn(() => ({ PAD, PAD_PRESETS }));

    const compatibility = createLegacyInputCompatibility(
      ports,
      { createInput, createGamepad },
      {
        maxPlayers: 2,
        read: () => ({
          firstPlayerPad: () => ({ index: -1, inUse: false }),
          settings: () => ({
            buttons: { jump: [0], dash: [1], throw: [2], tether: [4] },
            pad: { deadL: 0.2, deadR: 0.2, triggerThreshold: 0.35, tetherMode: "hold", menuRepeat: 0.24 },
          }),
          menu: () => undefined,
        }),
      },
    );

    expect(compatibility).toMatchObject({ Input, PAD, PAD_PRESETS });
    expect(createInput).toHaveBeenCalledWith(
      expect.objectContaining({ config: ports.config, semantic: compatibility.semanticInput }),
    );
    expect(createGamepad).toHaveBeenCalledWith(
      // The first player's reader sees the controllers through the seats, which hide a joined one.
      expect.objectContaining({
        input: Input,
        semantic: compatibility.semanticInput,
        navigator: compatibility.seats.navigator,
      }),
    );
  });
});
