import { describe, expect, it, vi } from "vitest";

import type { LegacyAudioCompatibility } from "../../src/audio/legacy-live-audio";
import { SettingsController } from "../../src/app/screens/settings-controller";
import { catalog, routing } from "../../public/audio/music.json";
import { parseMusicCatalog } from "../../src/audio/music/catalog";
import { publishMusicLibrary } from "../../src/audio/music/library";
import { validateMusicRoutingManifest } from "../../src/audio/music/music-routing-validate";
import {
  getMusicSource,
  heardSource,
  musicSourceValue,
  parseMusicSource,
  setMusicProgressFacts,
  setMusicSource,
} from "../../src/audio/music/music-source";
import { progressFacts } from "../../src/domain/progress-facts";

/** The menu-music row's choices before the Radio (the retired `MENU_MUSIC_CHOICES`). */
const OLD_MENU_MUSIC_CHOICES = [
  "default",
  "fillet",
  "shopkeeper",
  "slicing-life-1",
  "slicing-life-2",
  "beserker",
  "the-source",
] as const;

function fixture(serialized: string | null = null) {
  const values = new Map<string, string>();
  if (serialized !== null) values.set("tear_settings", serialized);
  const config = {
    players: [{ blade: { aimSensitivity: 0.9 } }],
    pad: {
      deadL: 0,
      deadR: 0,
      aimSens: 0,
      tetherMode: "hold" as const,
      doubleTapDash: false,
      vibration: "medium" as const,
      glyphStyle: "auto" as const,
    },
  };
  const audio = {
    migrateSettings: vi.fn((settings: Record<string, unknown>) => settings),
    applySettings: vi.fn(),
  } as unknown as LegacyAudioCompatibility;
  const dependencies = {
    config,
    accessibility: { flashScale: 1, motionScale: 1, reducedMotion: false, highContrast: false },
    graphics: { low: false },
    input: { forceMode: "auto", touchAimMode: "stick" },
    gamepad: { setPreset: vi.fn((value: string) => (value === "known" ? value : "default")) },
    audio,
    statistics: { share: true },
    store: {
      get: (key: string) => values.get(key) ?? null,
      set: (key: string, value: string) => values.set(key, value),
    },
    navigator: { hardwareConcurrency: 8 },
    matchMedia: () => ({ matches: false }),
  };
  return { audio, config, dependencies, values };
}

describe("SettingsController", () => {
  it("migrates legacy settings and preserves a stable settings object across reloads", () => {
    const test = fixture(JSON.stringify({ vol: 0.25, music: false, padPreset: "known" }));
    const controller = new SettingsController(test.dependencies);
    const identity = controller.settings;
    test.values.set("tear_settings", JSON.stringify({ shake: 0.4, reducedMotion: true }));
    controller.reload();

    expect(controller.settings).toBe(identity);
    expect(controller.settings.shake).toBe(0.4);
    expect(controller.shakeScale).toBeCloseTo(0.072);
  });

  it("starts statistics on, applies a stored opt-out at load, and writes each toggle to the shared choice", () => {
    const fresh = fixture(null);
    const first = new SettingsController(fresh.dependencies);
    expect(first.settings.shareStatistics).toBe(true);
    expect(fresh.dependencies.statistics.share).toBe(true);
    expect(first.toggle("shareStatistics")).toBe(true);
    expect(fresh.dependencies.statistics.share).toBe(false);
    expect(JSON.parse(fresh.values.get("tear_settings") ?? "{}")).toMatchObject({ shareStatistics: false });

    const returning = fixture(JSON.stringify({ shareStatistics: false }));
    new SettingsController(returning.dependencies);
    expect(returning.dependencies.statistics.share).toBe(false);
  });

  it("never turns statistics back on when the game's settings are reset", () => {
    const test = fixture(JSON.stringify({ shareStatistics: false, shake: 0.5 }));
    const controller = new SettingsController(test.dependencies);
    controller.reset();
    expect(controller.settings.shake).toBe(1);
    expect(controller.settings.shareStatistics).toBe(false);
    expect(test.dependencies.statistics.share).toBe(false);
  });

  it("sanitizes controller tuning and applies automatic low-end quality", () => {
    const test = fixture(
      JSON.stringify({
        padDeadL: 0,
        padDeadR: 2,
        padAimSens: 4,
        gfx: "auto",
        vibration: "invalid",
        glyphStyle: "invalid",
      }),
    );
    test.dependencies.navigator.hardwareConcurrency = 4;
    const controller = new SettingsController(test.dependencies);

    expect(test.config.pad.deadL).toBe(0.1);
    expect(test.config.pad.deadR).toBe(0.4);
    expect(test.config.pad.aimSens).toBe(2);
    expect(test.config.pad.vibration).toBe("medium");
    expect(test.config.pad.glyphStyle).toBe("auto");
    expect(test.dependencies.graphics.low).toBe(true);
    expect(controller.settings.padPreset).toBe("default");
  });

  it("reads a stored array as no settings: every default stands and no index becomes a setting", () => {
    const test = fixture(JSON.stringify([0.4, true, "low"]));
    const controller = new SettingsController(test.dependencies);
    const defaults = new SettingsController(fixture().dependencies).settings;

    expect(controller.settings).toEqual(defaults);
    expect(Object.keys(controller.settings)).not.toContain("0");
  });

  it("recovers from malformed storage and persists the current record", () => {
    const test = fixture("not json");
    const controller = new SettingsController(test.dependencies);
    controller.settings.musicVolume = 0.33;
    controller.save();

    expect(JSON.parse(test.values.get("tear_settings") ?? "{}")).toMatchObject({ musicVolume: 0.33 });
  });

  it("loads a save from before the soundtrack: the old pick is the default everywhere, and places round-trip", () => {
    const old = fixture(JSON.stringify({ menuMusic: "shopkeeper", musicMode: "calm" }));
    const controller = new SettingsController(old.dependencies);
    expect(controller.settings.menuMusic).toBe("shopkeeper");
    expect(controller.settings.soundtrack).toEqual({});
    controller.settings.soundtrack = { "the-grounds": { source: "playlist:mine", behavior: "full" } };
    controller.save();
    expect(new SettingsController(old.dependencies).settings.soundtrack).toEqual({
      "the-grounds": { source: "playlist:mine", behavior: "full" },
    });
  });

  it("applies and round-trips mouse sensitivity", () => {
    const test = fixture(JSON.stringify({ sens: 1.65 }));
    const controller = new SettingsController(test.dependencies);
    expect(test.config.players[0]?.blade.aimSensitivity).toBe(1.65);
    controller.save();
    const reloaded = new SettingsController(test.dependencies);
    expect(reloaded.settings.sens).toBe(1.65);
  });

  it("repairs frozen or malformed stored mouse sensitivity", () => {
    const frozen = fixture(JSON.stringify({ sens: 0 }));
    const frozenController = new SettingsController(frozen.dependencies);
    expect(frozenController.settings.sens).toBe(0.2);
    expect(frozen.config.players[0]?.blade.aimSensitivity).toBe(0.2);

    const malformed = fixture(JSON.stringify({ sens: null }));
    const malformedController = new SettingsController(malformed.dependencies);
    expect(malformedController.settings.sens).toBe(0.9);
    expect(malformed.config.players[0]?.blade.aimSensitivity).toBe(0.9);
  });

  it("loads a save from before the chapter card: the retired story-scenes setting is dropped", () => {
    for (const old of ["full", "brief", "off", "director-cut"]) {
      const test = fixture(JSON.stringify({ sens: 1.2, cinematics: old }));
      const controller = new SettingsController(test.dependencies);
      expect(controller.settings).not.toHaveProperty("cinematics");
      expect(controller.settings.sens).toBe(1.2);
      controller.save();
      expect(JSON.parse(test.values.get("tear_settings") ?? "{}")).not.toHaveProperty("cinematics");
    }
  });

  it("loads a save from before the Radio: the retired station is dropped and the old menu pick is read as a pick", () => {
    // Every value the old menu-music row offered, saved beside the station a past build kept.
    for (const old of OLD_MENU_MUSIC_CHOICES) {
      const test = fixture(JSON.stringify({ station: "still", menuMusic: old }));
      const controller = new SettingsController(test.dependencies);
      expect(controller.settings).not.toHaveProperty("station");
      expect(controller.settings.menuMusic).toBe(old);
      expect(getMusicSource()).toEqual(parseMusicSource(old));
      controller.save();
      expect(JSON.parse(test.values.get("tear_settings") ?? "{}")).not.toHaveProperty("station");
    }
    setMusicSource("default");
  });

  it("plays an old menu pick only if the player has found that song; any other old pick plays the default", () => {
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const library = publishMusicLibrary(parseMusicCatalog(catalog), validateMusicRoutingManifest(routing));
    const heard = OLD_MENU_MUSIC_CHOICES.map((old) => musicSourceValue(heardSource(parseMusicSource(old), library)));
    // A new player: the two menu songs need nothing; the stage and boss songs are not found yet.
    expect(heard).toEqual(["default", "fillet", "shopkeeper", "default", "default", "default", "default"]);
    setMusicProgressFacts(null);
  });
});
