import { afterEach, describe, expect, it, vi } from "vitest";
import { progressFacts, type ProgressSource } from "../../src/domain/progress-facts";
import { getNowPlaying } from "../../src/audio/music/now-playing";
import { setMusicPreview } from "../../src/audio/music/preview";
import {
  requestNextSong,
  setMusicPlaylists,
  setMusicProgressFacts,
  setMusicSource,
  setOwnedSongs,
} from "../../src/audio/music/music-source";
import { getSoundtrack, setSoundtrack } from "../../src/audio/music/soundtrack";
import { radioPlaySeconds } from "../../src/audio/music/radio";
import { loopSeconds } from "../../src/audio/stems/tier";
import type { BiomeStemBackend } from "../../src/audio/stems/biome-stem-backend";
import {
  TEST_CHANNELS,
  cueRequested,
  index,
  musicBackend,
  settle,
  snapshot,
  useMusicBrowserStubs,
  type MusicBackendOptions,
} from "./music-backend-harness";

const VERDANT = "The Verdant Sanctum";
const FRESH: ProgressSource = { stats: {}, ach: {} };
useMusicBrowserStubs();

const running: BiomeStemBackend[] = [];
async function start(options: Omit<MusicBackendOptions, "catalog"> = {}) {
  const run = await musicBackend({ catalog: TEST_CHANNELS, ...options });
  running.push(run.backend);
  return run;
}
afterEach(async () => {
  for (const backend of running.splice(0)) await backend.dispose();
  setMusicSource("default");
  setMusicPreview(null);
  setMusicProgressFacts(null);
  vi.restoreAllMocks();
});

const hear = (progress: ProgressSource): void => {
  setMusicProgressFacts(() => progressFacts(progress));
};
const playing = (): string => getNowPlaying().workId;
const nowPlaying = (workId: string) =>
  vi.waitFor(() => {
    expect(playing()).toBe(workId);
  });

describe("the player's pick in menus", () => {
  it("keeps the current song when a preview is dismissed before it loads", async () => {
    hear(FRESH);
    await start();
    await nowPlaying("fillet");
    setMusicPreview("spring");
    setMusicPreview(null);
    await settle();
    expect(playing()).toBe("fillet");
  });

  it("plays the picked song, and a MUSIC preview over it only while the preview is set", async () => {
    hear(FRESH);
    setMusicSource("shopkeeper");
    await start();
    await nowPlaying("shopkeeper");
    setMusicPreview("spring");
    await nowPlaying("spring");
    setMusicPreview(null);
    await nowPlaying("shopkeeper");
  });

  it("plays a song the player has not found as the default, without forgetting the pick", async () => {
    hear(FRESH);
    setMusicSource("spring");
    const { backend } = await start();
    await nowPlaying("fillet");
    await settle();
    expect(cueRequested("spring")).toBe(false);
    // The pick comes back once the song is found: here, by the run that beat Rootbound.
    hear({ stats: { killRootbound: 1 }, ach: {} });
    await backend.endRun();
    backend.updateContext(snapshot("menu", "main-menu"));
    await nowPlaying("spring");
  });
});

describe("the player's pick during runs", () => {
  it("keeps playing through the stage; a boss brings its own music and the pick comes back after", async () => {
    hear(FRESH);
    setMusicSource("shopkeeper");
    const { backend } = await start();
    await nowPlaying("shopkeeper");
    backend.updateContext(snapshot(VERDANT, "combat"));
    await settle();
    expect(playing()).toBe("shopkeeper");
    expect(cueRequested("once-at-a-time")).toBe(false);
    backend.updateContext(snapshot(VERDANT, "boss", "rootbound"));
    await nowPlaying("nocturnal-urgency");
    backend.updateContext({ ...snapshot(VERDANT, "boss", "rootbound"), scene: "paused" });
    await settle();
    expect(playing()).toBe("nocturnal-urgency");
    expect(getNowPlaying().tier).toBe(0);
    // Now Playing reads the cue's own layers at that tier: the ones its tier-0 mix leaves out are silent.
    const cue = index.cues["nocturnal-urgency"];
    if (!cue) throw new Error("no cue for nocturnal-urgency");
    expect(getNowPlaying().layers?.map((layer) => [layer.id, layer.db === null])).toEqual(
      cue.stems.map((stem) => [stem.id, cue.tiers[0][stem.id] === undefined]),
    );
    backend.updateContext(snapshot(VERDANT, "combat"));
    await nowPlaying("shopkeeper");
  });
});

describe("a Radio channel", () => {
  it("plays its found songs one after another on one timer, from the menus into a run; Next skips", async () => {
    hear(FRESH);
    const timers = vi.spyOn(globalThis, "setTimeout");
    setMusicSource("channel:calm");
    const { backend, context } = await start();
    // Calm holds five songs; a new player has found two of them.
    await vi.waitFor(() => {
      expect(["fillet", "shopkeeper"]).toContain(playing());
    });
    const first = playing();
    expect(getNowPlaying().channelName).toBe("Calm");
    // Up Next on the Radio: the rest of this round, never the song playing.
    expect(getNowPlaying().upcoming).not.toContain(first);
    const manifest = index.cues[first];
    if (!manifest) throw new Error(`no cue for ${first}`);
    const songMs = radioPlaySeconds(loopSeconds(manifest).lengthSeconds, 120) * 1000;
    expect(timers.mock.calls.some(([, delay]) => delay === songMs)).toBe(true);

    // The channel carries on into the run: no swap to the stage's song.
    backend.updateContext(snapshot(VERDANT, "combat"));
    await settle();
    expect(playing()).toBe(first);

    context.currentTime += 1;
    requestNextSong();
    await nowPlaying(first === "fillet" ? "shopkeeper" : "fillet");
    // Check the audible start. Now Playing can update before the song begins.
    const starts = context.sources
      .filter((source) => source.buffer?.url.includes("/audio/cues/" + playing() + "/"))
      .flatMap((source) => source.starts);
    expect(Math.min(...starts) - context.currentTime).toBeLessThan(0.3);
  });

  it("costs nothing per frame: a minute of run frames on a channel schedules no timer and changes no song", async () => {
    hear(FRESH);
    setMusicSource("channel:calm");
    const { backend } = await start();
    await vi.waitFor(() => {
      expect(["fillet", "shopkeeper"]).toContain(playing());
    });
    backend.updateContext(snapshot(VERDANT, "combat"));
    await settle();
    const first = playing();
    const timers = vi.spyOn(globalThis, "setTimeout");
    for (let frame = 0; frame < 3600; frame += 1) backend.updateContext(snapshot(VERDANT, "combat"));
    expect(timers).not.toHaveBeenCalled();
    expect(playing()).toBe(first);
  });

  it("takes a song found mid-run at its next deal: the song playing carries on, and the order dealt holds", async () => {
    hear(FRESH);
    setMusicSource("channel:calm");
    const { backend } = await start();
    await vi.waitFor(() => {
      expect(["fillet", "shopkeeper"]).toContain(playing());
    });
    backend.updateContext(snapshot(VERDANT, "combat"));
    const first = playing();
    const second = first === "fillet" ? "shopkeeper" : "fillet";

    // Rootbound falls mid-song: Spring, a calm song, is found.
    hear({ stats: { killRootbound: 1 }, ach: {} });
    backend.updateContext(snapshot(VERDANT, "combat"));
    await settle();
    expect(playing()).toBe(first);
    expect(cueRequested("spring")).toBe(false);

    // The order already dealt plays out first.
    requestNextSong();
    await nowPlaying(second);
    expect(cueRequested("spring")).toBe(false);

    // The next deal holds Spring; it never opens with the song that just played.
    const heard: string[] = [];
    for (let step = 0; step < 3; step += 1) {
      const before = playing();
      requestNextSong();
      await vi.waitFor(() => {
        expect(playing()).not.toBe(before);
      });
      heard.push(playing());
    }
    expect(heard).toContain("spring");
  });
});

describe("the soundtrack: a place's own choice over the default", () => {
  afterEach(() => {
    setSoundtrack({});
    setMusicPlaylists(() => null);
    setOwnedSongs(() => new Set());
  });

  it("plays a stage's own song there, the default elsewhere, and the boss's music over both", async () => {
    hear({ stats: { _biomes: { [VERDANT]: 1 } }, ach: {} });
    setMusicSource("shopkeeper");
    // A place's own song plays once the player owns it.
    setOwnedSongs(() => new Set(["fillet"]));
    setSoundtrack({ "the-verdant-sanctum": { source: "fillet" } });
    const { backend } = await start();
    await nowPlaying("shopkeeper");
    backend.updateContext(snapshot(VERDANT, "combat"));
    await nowPlaying("fillet");
    backend.updateContext(snapshot(VERDANT, "boss", "rootbound"));
    await nowPlaying("nocturnal-urgency");
    backend.updateContext(snapshot("The Grounds", "combat"));
    await nowPlaying("shopkeeper");
  });

  it("plays the original soundtrack where a place chose it, over a default pick", async () => {
    hear(FRESH);
    setMusicSource("shopkeeper");
    setSoundtrack({ menu: { source: "default" } });
    await start();
    await nowPlaying("fillet");
  });

  it("plays a playlist's found songs as a round, named by the playlist", async () => {
    hear(FRESH);
    setMusicPlaylists((id) => (id === "mine" ? { name: "Mine", songIds: ["spring", "shopkeeper", "fillet"] } : null));
    // A place's playlist plays the songs in it the player owns: Fillet is found but not owned.
    setOwnedSongs(() => new Set(["spring", "shopkeeper"]));
    setSoundtrack({ menu: { source: "playlist:mine" } });
    await start();
    // Spring is not found yet and Fillet is not owned, so the round holds Shopkeeper alone.
    await nowPlaying("shopkeeper");
    expect(getNowPlaying().channelName).toBe("Mine");
    expect(getNowPlaying().upcoming ?? []).not.toContain("fillet");
  });

  it("names the new pick when it plays the same song as the one before", async () => {
    hear(FRESH);
    setMusicPlaylists((id) => (id === "mine" ? { name: "Mine", songIds: ["fillet"] } : null));
    setOwnedSongs(() => new Set(["fillet"]));
    setSoundtrack({ menu: { source: "playlist:mine" } });
    await start();
    await nowPlaying("fillet");
    expect(getNowPlaying().channelName).toBe("Mine");
    // Reset: the original soundtrack's menu song is Fillet too, so the song carries on, credited to it.
    setSoundtrack({});
    await vi.waitFor(() => {
      expect(getNowPlaying().channelName).toBeNull();
    });
    expect(getNowPlaying().workId).toBe("fillet");
  });

  it("keeps a choice the player cannot hear yet and plays the authored music meanwhile", async () => {
    hear(FRESH);
    setSoundtrack({ menu: { source: "spring" } });
    await start();
    await nowPlaying("fillet");
    expect(getSoundtrack()).toEqual({ menu: { source: "spring" } });
  });

  it("lets a stage set its own behavior over the default", async () => {
    hear({ stats: { _biomes: { [VERDANT]: 1 } }, ach: {} });
    setSoundtrack({ "the-verdant-sanctum": { behavior: "full" } });
    const { backend } = await start();
    backend.updateContext(snapshot("The Grounds", "combat"));
    await settle();
    const grounds = getNowPlaying().tier;
    backend.updateContext(snapshot(VERDANT, "combat"));
    await vi.waitFor(() => {
      expect(getNowPlaying().tier).toBe(4);
    });
    expect(grounds).toBeLessThan(4);
  });
});
