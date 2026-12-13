import { afterEach, describe, expect, it } from "vitest";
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

describe("Assign to soundtrack", () => {
  const store = (initial: MusicSoundtrackSettings) => {
    let settings = initial;
    const writes: MusicSoundtrackChange[] = [];
    const controller = createMusicSoundtrackController({
      read: () => settings,
      write: (change) => {
        writes.push(change);
        settings = { ...settings, ...change };
      },
      playlistIds: () => [],
    });
    return { controller, writes, now: () => settings };
  };

  it("opens on a source with every place that already chose it, and moves it to the places ticked", () => {
    const { controller, now } = store({
      menuMusic: "default",
      soundtrack: { menu: { source: "fillet" }, "the-tear": { source: "fillet", behavior: "calm" } },
    });
    controller.act({ type: "music.assign", op: "open", value: "fillet" });
    expect(controller.draft()?.places).toEqual(["menu", "the-tear"]);
    controller.act({ type: "music.assign", op: "place", place: "menu" });
    controller.act({ type: "music.assign", op: "place", place: "the-grounds" });
    controller.act({ type: "music.assign", op: "behavior", value: "full" });
    controller.act({ type: "music.assign", op: "apply" });
    // The menu was unticked, so it returns to the default; the ticked places take the source and behavior.
    expect(now().soundtrack).toEqual({
      "the-tear": { source: "fillet", behavior: "full" },
      "the-grounds": { source: "fillet", behavior: "full" },
    });
    expect(controller.draft()).toBeNull();
  });

  it("opens on a place with what plays there, and the default is a target like a place", () => {
    const { controller, now, writes } = store({ menuMusic: "shopkeeper", soundtrack: {} });
    controller.act({ type: "music.assign", op: "open", place: "the-grounds" });
    expect(controller.draft()).toMatchObject({ source: "shopkeeper", places: ["the-grounds"], behavior: null });
    controller.act({ type: "music.assign", op: "close" });
    expect(writes).toEqual([]);
    controller.act({ type: "music.assign", op: "open", place: "default" });
    controller.act({ type: "music.assign", op: "source", delta: 1 });
    controller.act({ type: "music.assign", op: "apply" });
    // With no library, the only other source is the original soundtrack.
    expect(now().menuMusic).toBe("default");
  });

  it("resets one place, then every place", () => {
    const { controller, now } = store({
      menuMusic: "default",
      soundtrack: { menu: { source: "fillet" }, "the-tear": { behavior: "calm" } },
    });
    controller.reset("menu");
    expect(now().soundtrack).toEqual({ "the-tear": { behavior: "calm" } });
    controller.reset(null);
    expect(now().soundtrack).toEqual({});
  });
});
