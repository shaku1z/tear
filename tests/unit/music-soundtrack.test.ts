import { afterEach, describe, expect, it } from "vitest";
import { createMusicPlaylistController } from "../../src/app/screens/music-playlist-controller";
import type { MusicPlaylist } from "../../src/domain/music-playlists";
import { setMusicMode } from "../../src/audio/music-mode";
import { setMusicSource } from "../../src/audio/music/music-source";
import {
  placeBehavior,
  placeSource,
  readSoundtrack,
  setSoundtrack,
  withPlaceChoice,
} from "../../src/audio/music/soundtrack";
import {
  createMusicSoundtrackController,
  type MusicSoundtrackChange,
  type MusicSoundtrackSettings,
} from "../../src/app/screens/music-soundtrack-controller";

afterEach(() => {
  setSoundtrack({});
  setMusicSource("default");
  setMusicMode("adaptive");
});

describe("the soundtrack", () => {
  it("reads only places, sources and behaviors it understands, and keeps a later catalog's song", () => {
    expect(
      readSoundtrack({
        menu: { source: "channel:calm", behavior: "full" },
        "the-grounds": { source: "a-later-song" },
        "the-voidspire": { source: "default" },
        "the-undercroft": { source: "!!", behavior: "loud" },
        "Not An Id": { source: "fillet" },
        "the-tear": "fillet",
      }),
    ).toEqual({
      menu: { source: "channel:calm", behavior: "full" },
      "the-grounds": { source: "a-later-song" },
      "the-voidspire": { source: "default" },
    });
    for (const junk of [null, [], "menu", 3]) expect(readSoundtrack(junk)).toEqual({});
    // Reading what was read changes nothing: a save round-trips.
    const read = readSoundtrack({ menu: { source: "playlist:mine", behavior: "calm" }, "the-tear": { source: "x!" } });
    expect(readSoundtrack(JSON.parse(JSON.stringify(read)))).toEqual(read);
  });

  it("sets one place, returns one part of it to the default, and drops a place that sets nothing", () => {
    const set = withPlaceChoice({}, "the-grounds", { source: "playlist:mine", behavior: "calm" });
    expect(set).toEqual({ "the-grounds": { source: "playlist:mine", behavior: "calm" } });
    expect(withPlaceChoice(set, "the-grounds", { source: null })).toEqual({ "the-grounds": { behavior: "calm" } });
    expect(withPlaceChoice(set, "the-grounds", { source: null, behavior: null })).toEqual({});
  });

  it("inherits the default pick and behavior where a place sets none: an old save plays as it did", () => {
    setMusicSource("shopkeeper");
    setMusicMode("dynamic");
    setSoundtrack({ menu: { source: "default", behavior: "calm" } });
    expect(placeSource("the-grounds")).toEqual({ kind: "song", workId: "shopkeeper" });
    expect(placeBehavior("the-grounds")).toBe("dynamic");
    // An explicit original soundtrack is not the default.
    expect(placeSource("menu")).toEqual({ kind: "default" });
    expect(placeBehavior("menu")).toBe("calm");
  });
});

describe("setting the soundtrack, a tap at a time", () => {
  const store = (initial: MusicSoundtrackSettings) => {
    let settings = initial;
    const writes: MusicSoundtrackChange[] = [];
    const controller = createMusicSoundtrackController({
      read: () => settings,
      write: (change) => {
        writes.push(change);
        settings = { ...settings, ...change };
      },
    });
    return { controller, writes, now: () => settings };
  };
  const set = (place: string, change: Readonly<{ source?: string; behavior?: string }>) =>
    ({ type: "music.soundtrackSet", place, ...change }) as const;

  it("saves a place's source and behavior at once, and inherit returns each to the default", () => {
    const { controller, now } = store({ menuMusic: "default", soundtrack: {} });
    controller.set(set("the-tear", { source: "fillet" }));
    controller.set(set("the-tear", { behavior: "calm" }));
    expect(now().soundtrack).toEqual({ "the-tear": { source: "fillet", behavior: "calm" } });
    controller.set(set("the-tear", { source: "inherit" }));
    expect(now().soundtrack).toEqual({ "the-tear": { behavior: "calm" } });
    controller.set(set("the-tear", { behavior: "inherit" }));
    expect(now().soundtrack).toEqual({});
    // A place the game does not have is never saved.
    controller.set(set("the-moon", { source: "fillet" }));
    expect(now().soundtrack).toEqual({});
  });

  it("sets the default like a place: its source is menuMusic and its behavior musicMode", () => {
    const { controller, writes } = store({ menuMusic: "shopkeeper", soundtrack: {} });
    controller.set(set("default", { source: "playlist:my-mix" }));
    controller.set(set("default", { behavior: "full" }));
    controller.set(set("default", { source: "inherit" }));
    expect(writes).toEqual([{ menuMusic: "playlist:my-mix" }, { musicMode: "full" }, { menuMusic: "default" }]);
  });

  it("resets one place at once, and Reset all only on its second press", () => {
    const { controller, now, writes } = store({
      menuMusic: "default",
      soundtrack: { menu: { source: "fillet" }, "the-tear": { behavior: "calm" } },
    });
    controller.reset("menu");
    expect(now().soundtrack).toEqual({ "the-tear": { behavior: "calm" } });
    controller.reset(null);
    expect(controller.armed()).toBe(true);
    expect(writes).toHaveLength(1);
    // Anything else in between lets go of it.
    controller.disarm();
    controller.reset(null);
    controller.reset(null);
    expect(now().soundtrack).toEqual({});
    expect(controller.armed()).toBe(false);
    // With nothing to reset it never asks.
    controller.reset(null);
    expect(controller.armed()).toBe(false);
  });

  it("returns every place that chose a deleted playlist to the default", () => {
    const { controller, now } = store({
      menuMusic: "playlist:road",
      soundtrack: { menu: { source: "playlist:road", behavior: "full" }, "the-tear": { source: "fillet" } },
    });
    controller.forget("playlist:road");
    expect(now()).toEqual({
      menuMusic: "default",
      soundtrack: { menu: { behavior: "full" }, "the-tear": { source: "fillet" } },
    });
  });

  it("hears of a deleted playlist only once its delete is confirmed", () => {
    let saved: MusicPlaylist[] = [{ id: "road", name: "Road", songIds: [], coverId: null }];
    const deleted: string[] = [];
    const playlists = createMusicPlaylistController(
      {
        musicPlaylists: () => saved,
        setMusicPlaylist: () => undefined,
        deleteMusicPlaylist: (id) => {
          saved = saved.filter((list) => list.id !== id);
        },
      },
      () => undefined,
      () => undefined,
      (id) => deleted.push(id),
    );
    playlists.edit({ type: "music.editPlaylist", op: "delete", id: "road" });
    expect(deleted).toEqual([]);
    playlists.edit({ type: "music.editPlaylist", op: "delete", id: "road" });
    expect(deleted).toEqual(["road"]);
  });
});
