import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const storage = new Map<string, string>();
const page = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  },
});
const doc = Object.assign(new EventTarget(), { hidden: false });

function setHidden(hidden: boolean): void {
  doc.hidden = hidden;
  doc.dispatchEvent(new Event("visibilitychange"));
}

describe("the synth on a hidden page", () => {
  beforeAll(() => {
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", doc);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("mutes while hidden, except while something keeps it playing (an online room)", async () => {
    const { createLegacySynthRuntime } = await import("../../src/audio/legacy-synth-runtime");
    const SFX = createLegacySynthRuntime();
    SFX.init();

    setHidden(true);
    expect(SFX.muted).toBe(true);
    setHidden(false);
    expect(SFX.muted).toBe(false);

    // A browser slows a silent background page, which would hold the other player's game.
    SFX.keepPlayingWhenHidden(true);
    setHidden(true);
    expect(SFX.muted).toBe(false);

    // The room closes while the page is still hidden: it goes quiet at once.
    SFX.keepPlayingWhenHidden(false);
    expect(SFX.muted).toBe(true);
    setHidden(false);
    expect(SFX.muted).toBe(false);
  });
});
