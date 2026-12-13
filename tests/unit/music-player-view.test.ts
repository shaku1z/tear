import { describe, expect, it } from "vitest";
import { catalog, routing } from "../../public/audio/music.json";
import { parseMusicCatalog } from "../../src/audio/music/catalog";
import { buildMusicLibrary } from "../../src/audio/music/library";
import { validateMusicRoutingManifest } from "../../src/audio/music/music-routing-validate";
import { buildMusicPlayerView } from "../../src/presentation/music-player-view";
import type { MusicSongView } from "../../src/presentation/screens/contracts";

const library = buildMusicLibrary(parseMusicCatalog(catalog), validateMusicRoutingManifest(routing), {
  "once-at-a-time": 34.9,
});
const song = (id: string, locked = false): MusicSongView => ({
  id,
  number: 1,
  title: locked ? "" : id,
  where: locked ? "" : "The Verdant Sanctum",
  art: null,
  seconds: 20,
  previewing: false,
  playing: false,
  ...(locked ? { unlockHint: "Reach The Verdant Sanctum" } : {}),
});
const songs = [song("spring"), song("once-at-a-time"), song("nocturnal-urgency", true), song("steady")];
const base = {
  tab: "next" as const,
  songs,
  library: library.songs,
  playing: { workId: "once-at-a-time" },
  preview: "once-at-a-time",
  queue: ["spring", "once-at-a-time", "nocturnal-urgency", "steady"],
  behavior: "calm",
};

describe("the Now Playing view", () => {
  it("lists Up Next as ▶▶ walks the preview's queue, wrapping round, without the song playing or a locked one", () => {
    const view = buildMusicPlayerView(base);
    expect(view.upNext.map((entry) => entry.id)).toEqual(["steady", "spring"]);
    expect(view.upNextFrom).toBe("This queue");
  });

  it("lists the Radio's round on a channel, and nothing when nothing is queued", () => {
    const radio = buildMusicPlayerView({
      ...base,
      preview: null,
      playing: { workId: "spring", channelName: "Calm", upcoming: ["steady", "nocturnal-urgency"] },
    });
    expect(radio.upNext.map((entry) => entry.id)).toEqual(["steady"]);
    expect(radio.upNextFrom).toBe("Radio · Calm");
    const idle = buildMusicPlayerView({ ...base, preview: null, playing: { workId: "spring" } });
    expect(idle.upNext).toEqual([]);
    expect(idle.upNextFrom).toBe("");
  });

  it("shows the saved behavior, the engine's tier and each layer's planned level, and no tier for a cue without layers", () => {
    const view = buildMusicPlayerView({
      ...base,
      playing: {
        workId: "once-at-a-time",
        tier: 1,
        layers: [
          { id: "pad", role: "bed", kinds: ["keys", "strings"], db: -4 },
          { id: "drums", role: "rhythm", kinds: ["drums"], db: null },
        ],
      },
    });
    expect(view.behaviors.filter((entry) => entry.selected).map((entry) => entry.value)).toEqual(["calm"]);
    expect(view.behaviors.map((entry) => entry.value)).toEqual(["adaptive", "full", "calm", "dynamic"]);
    expect(view.tier).toEqual({ index: 1, names: ["Breath", "Prepared", "Combat", "Pressure", "Apex"] });
    expect(view.layers).toEqual([
      { role: "Bed", holds: "Keys, Strings", db: -4 },
      { role: "Rhythm", holds: "Drums", db: null },
    ]);
    expect(buildMusicPlayerView(base).tier).toBeNull();
    expect(buildMusicPlayerView({ ...base, behavior: "loud" }).behaviors.find((entry) => entry.selected)?.value).toBe(
      "adaptive",
    );
  });

  it("states only the catalog's facts, and none for a locked song", () => {
    const details = Object.fromEntries(buildMusicPlayerView(base).details.map((fact) => [fact.label, fact.value]));
    const work = catalog.works.find((entry) => entry.id === "once-at-a-time");
    expect(details.Tempo).toBe(`${String(Math.round(work?.tempo ?? 0))} BPM`);
    expect(details.Loop).toBe("0:34");
    expect(details.Plays).toBe("The Verdant Sanctum");
    expect(Object.values(details)).not.toContain("unknown");
    expect(buildMusicPlayerView({ ...base, playing: { workId: "nocturnal-urgency" } }).details).toEqual([]);
  });
});
