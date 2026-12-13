import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { catalog, routing } from "../../public/audio/music.json";
import { validateMusicRoutingManifest } from "../../src/audio/music/music-routing-validate";
import type { MusicRoutingManifest } from "../../src/audio/music/music-routing-types";
import {
  getMusicPreview,
  getMusicQueue,
  onMusicPreviewChange,
  setMusicPreview,
  stepMusicPreview,
} from "../../src/audio/music/preview";
import { parseMusicCatalog } from "../../src/audio/music/catalog";
import { buildMusicLibrary, publishMusicLibrary } from "../../src/audio/music/library";
import { setMusicPlaylists, setMusicProgressFacts } from "../../src/audio/music/music-source";
import { progressFacts } from "../../src/domain/progress-facts";
import { TEST_CHANNELS } from "./music-backend-harness";
import { MUSIC_SCREEN_TITLE } from "../../src/audio/music/settings";
import { buildMusicScreenView, musicWherePlays } from "../../src/presentation/music-snapshots";
import { bossName } from "../../src/gameplay/run/content-director";
import { createSurfaceAvailability } from "../../src/domain/surface-availability";
import { AppStateController } from "../../src/app/interface/app-state-controller";
import { createLiveScreenNavigation } from "../../src/app/interface/live-screen-navigation";

const published = validateMusicRoutingManifest(routing);
const songs = catalog.works.map((work) => ({ id: work.id, title: work.title }));

afterEach(() => {
  setMusicPreview(null);
  setMusicProgressFacts(null);
});

describe("where a song plays", () => {
  it("names the menu, biome and boss routes of the published routing", () => {
    expect(musicWherePlays("fillet", published, bossName)).toBe("Menu");
    expect(musicWherePlays("slicing-life-1", published, bossName)).toBe("The Grounds");
    expect(musicWherePlays("nocturnal-urgency", published, bossName)).toBe("Boss · The Rootbound");
    expect(musicWherePlays("shopkeeper", published, bossName)).toBe("");
  });

  it("counts a weighted pool for each of its songs and joins several places", () => {
    const pool: MusicRoutingManifest = {
      format: "tear-music-routing",
      version: 1,
      defaultWorkId: "fillet",
      rules: [
        {
          id: "verdant",
          match: { biome: "the-verdant-sanctum", scene: "gameplay" },
          selection: {
            type: "weighted-pool",
            entries: [
              { workId: "once-at-a-time", weight: 1 },
              { workId: "spring", weight: 1 },
            ],
          },
        },
        { id: "boss", match: { bossId: "echo", scene: "boss" }, selection: { type: "primary", workId: "spring" } },
      ],
    };
    expect(musicWherePlays("once-at-a-time", pool)).toBe("The Verdant Sanctum");
    expect(musicWherePlays("spring", pool, () => "Echo")).toBe("The Verdant Sanctum · Boss · Echo");
  });
});

const seconds = Object.fromEntries(songs.map((song, index) => [song.id, 20 + index]));
const library = buildMusicLibrary(parseMusicCatalog(catalog), published, seconds);
const view = (page?: string, extra: Partial<Parameters<typeof buildMusicScreenView>[0]> = {}) =>
  buildMusicScreenView({
    settings: {},
    library,
    nowPlaying: { workId: "fillet", title: "Fillet" },
    preview: "spring",
    bossName,
    ...(page === undefined ? {} : { page }),
    ...extra,
  });

describe("the MUSIC screen view", () => {
  beforeEach(() => {
    setMusicProgressFacts(() => ({
      biomeEntered: () => true,
      bossDefeated: () => true,
      stat: () => 0,
      achievementUnlocked: () => false,
    }));
  });

  it("shows only the shared unlock hints and queues only found tracks", () => {
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const locked = view("songs");
    for (const [id, unlockHint] of [
      ["looking-out", "Reach The Voidspire"],
      ["nocturnal-urgency", "Defeat The Rootbound"],
    ]) {
      expect(locked.songs.find((song) => song.id === id)).toMatchObject({
        unlockHint,
        title: "",
        where: "",
        art: null,
        seconds: null,
        previewing: false,
      });
    }
    expect(locked.songs.find((song) => song.id === "fillet")?.title).toBe("Fillet");
    expect(locked.start?.queue).toEqual(["fillet", "shopkeeper"]);
  });

  it("lists every catalogued song in catalog order, with its art, loop length and state", () => {
    const home = view();
    expect(home.title).toBe(MUSIC_SCREEN_TITLE);
    expect(home.songs.map((song) => song.title)).toEqual(catalog.works.map((work) => work.title));
    expect(home.songs.map((song) => song.number)).toEqual(catalog.works.map((_, index) => index + 1));
    expect(home.songs.filter((song) => song.previewing).map((song) => song.id)).toEqual(["spring"]);
    expect(home.songs.find((song) => song.playing)?.id).toBe("fillet");
    expect(home.songs.find((song) => song.id === "looking-out")).toMatchObject({
      art: { hues: ["#8b3bd6"], glyph: "◇" },
      seconds: seconds["looking-out"],
    });
    expect(home.nowPlaying).toEqual({
      title: "Fillet",
      where: "Menu",
      art: { art: ["one-of-us-should"], glyph: "♪", hues: [] },
      previewing: false,
      channel: null,
      progress: null,
      seconds: seconds.fillet,
    });
    expect(home.playback.map((row) => row.key)).toEqual(["musicMode"]);
  });

  it("builds the collections from the catalog and routing: stages in campaign order, bosses, menus", () => {
    const home = view();
    expect(home.stages.map((stage) => stage.title)).toEqual([
      "The Grounds",
      "The Undercroft",
      "The Crimson Fields",
      "The Verdant Sanctum",
      "The Voidspire",
      "The Tear",
    ]);
    // A stage's page holds its gameplay songs, then its boss song.
    const voidspire = home.stages.find((stage) => stage.id === "stage:the-voidspire");
    const expectedVoidspire = ["looking-out", "bladeless", "steady", "troubleshooting", "reflection-of-the-bladeless"];
    expect(voidspire?.songs.map((song) => song.id)).toEqual(expectedVoidspire);
    expect(voidspire?.seconds).toBe(expectedVoidspire.reduce((total, id) => total + (seconds[id] ?? 0), 0));
    expect(home.shelves.map((shelf) => shelf.layout)).toEqual(["features", "tiles", "rows", "rows"]);
    // The featured stage is named by its found songs only: a locked song never reaches a card.
    const [featured] = home.shelves;
    const card = featured?.layout === "features" ? featured.features[0] : undefined;
    expect(card?.kind).toBe("collection");
    if (card?.kind === "collection") {
      const found = card.collection.songs.filter((song) => song.unlockHint === undefined).map((song) => song.title);
      expect(card.line.split(" · ").every((title) => found.includes(title))).toBe(true);
    }
    const [, , bosses, menus] = home.shelves;
    expect(bosses).toMatchObject({ heading: "Boss themes", open: "bosses" });
    expect(bosses?.layout === "rows" && bosses.songs.map((song) => song.id)).toEqual([
      "reflection-of-the-bladeless",
      "nocturnal-urgency",
    ]);
    expect(menus?.layout === "rows" && menus.songs.map((song) => song.id)).toContain("fillet");
    expect(home.soundtrack?.songs).toHaveLength(14);
    // The boss collection's cover splits into its stages' hues.
    expect(bosses?.layout === "rows" && home.stages.length).toBeTruthy();
  });

  it("opens an ordered playlist and offers only found tracks that are not already in it", () => {
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const source = {
      playlists: [{ id: "my-mix", name: "My Mix", songIds: ["shopkeeper", "fillet"], coverId: null }],
    };
    const result = view("collection:playlist:my-mix", source);
    expect(result.page).toBe("playlists");
    // A playlist is a collection like a stage, so it opens on the same album page.
    expect(result.activePlaylist).toMatchObject({
      id: "playlist:my-mix",
      playlistId: "my-mix",
      kicker: "Playlist",
      title: "My Mix",
    });
    expect(result.activePlaylist?.songs.map((song) => song.id)).toEqual(["shopkeeper", "fillet"]);
    expect(result.playlistAvailable).toEqual([]);
    expect(result.back).toEqual({ type: "navigate", to: "music", tab: "playlists" });
  });

  it("puts the playlists that hold songs on Home, as tiles beside the stages", () => {
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const home = view("home", {
      playlists: [
        { id: "my-mix", name: "My Mix", songIds: ["fillet"], coverId: null },
        { id: "empty", name: "Empty", songIds: [], coverId: null },
      ],
    });
    const shelf = home.shelves.find((entry) => "heading" in entry && entry.heading === "Playlists");
    expect(shelf).toMatchObject({ layout: "tiles", open: "playlists" });
    expect(shelf?.layout === "tiles" && shelf.collections.map((entry) => entry.id)).toEqual(["playlist:my-mix"]);
    expect(
      view("home", { playlists: [] }).shelves.some((entry) => "heading" in entry && entry.heading === "Playlists"),
    ).toBe(false);
  });

  it("names and pictures a Radio channel built on one playlist after that playlist", () => {
    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    setMusicPlaylists((id) => (id === "my-mix" ? { name: "My Mix", songIds: ["fillet", "shopkeeper"] } : null));
    const mix = { id: "my-mix", name: "My mix", description: "The songs you star.", rule: { playlist: "my-mix" } };
    const radioLibrary = publishMusicLibrary(parseMusicCatalog({ ...catalog, channels: [mix] }), published, seconds);
    const result = view("radio", {
      library: radioLibrary,
      playlists: [{ id: "my-mix", name: "My Mix", songIds: ["fillet", "shopkeeper"], coverId: "tear" }],
    });
    expect(result.radio).toMatchObject([{ id: "my-mix", name: "My Mix", description: "Your playlist.", songs: 2 }]);
    expect(result.radio[0]?.cover?.art).toEqual(["tear"]);
    setMusicPlaylists(() => null);
  });

  it("files a track under its stated stage and loads an explicit cover by ID", () => {
    const withCovers = buildMusicLibrary(
      parseMusicCatalog({
        ...catalog,
        works: catalog.works.map((work) =>
          work.id === "fillet" ? { ...work, stage: "the-voidspire", cover: "one-of-us-should" } : work,
        ),
      }),
      published,
      seconds,
    );
    const covered = view("collection:stage:the-voidspire", { library: withCovers });
    expect(covered.collection?.songs.find((song) => song.id === "fillet")?.art?.art).toEqual(["one-of-us-should"]);
    expect(covered.songs.find((song) => song.id === "slicing-life-1")?.art?.art).toEqual(["grounds"]);
  });

  it("opens Home by default, a collection's page with BACK one level up, Songs and Settings", () => {
    expect(view()).toMatchObject({ page: "home", collection: null, back: { type: "navigate.back" } });
    expect(view().rail.map((entry) => [entry.id, entry.selected])).toEqual([
      ["home", true],
      ["radio", false],
      ["songs", false],
      ["soundtrack", false],
      ["settings", false],
    ]);
    const stage = view("collection:stage:the-voidspire", { openedFrom: "songs" });
    expect(stage.page).toBe("collection");
    expect(stage.collection?.title).toBe("The Voidspire");
    expect(stage.back).toEqual({ type: "navigate", to: "music", tab: "songs" });
    expect(stage.rail.some((entry) => entry.selected)).toBe(false);
    const all = view("songs");
    expect(all).toMatchObject({ page: "collection", back: { type: "navigate.back" } });
    expect(all.collection?.id).toBe("all");
    expect(view("settings").page).toBe("settings");
    expect(view("collection:nowhere").page).toBe("home");
  });

  it("offers the Radio only when the player can tune to a channel, and names the channel playing", () => {
    // No channel in the catalog: no Radio entry, and the Radio page is Home.
    const withoutRadio = { ...library, radio: { ...library.radio, channels: [] } };
    const empty = view("radio", { library: withoutRadio });
    expect(empty).toMatchObject({ page: "home", radio: [] });
    expect(empty.rail.some((entry) => entry.id === "radio")).toBe(false);

    setMusicProgressFacts(() => progressFacts({ stats: {}, ach: {} }));
    const radioLibrary = publishMusicLibrary(parseMusicCatalog({ ...catalog, ...TEST_CHANNELS }), published, seconds);
    const onCalm = view("radio", {
      library: radioLibrary,
      settings: { menuMusic: "channel:calm" },
      preview: null,
      nowPlaying: { workId: "fillet", title: "Fillet", channelId: "calm", channelName: "Calm" },
    });
    expect(onCalm.rail.map((entry) => [entry.id, entry.selected])).toEqual([
      ["home", false],
      ["radio", true],
      ["songs", false],
      ["soundtrack", false],
      ["settings", false],
    ]);
    expect(onCalm.page).toBe("radio");
    expect(onCalm.radio).toMatchObject([
      { id: "calm", name: "Calm", description: "Easy listening", songs: 2, picked: true },
    ]);
    expect(onCalm.nowPlaying).toMatchObject({ channel: "Calm", previewing: false });
    expect(onCalm.radioNext).toBe(true);
    // A preview over the channel: the transport is the preview's, not the Radio's.
    const previewing = view("radio", {
      library: radioLibrary,
      preview: "fillet",
      nowPlaying: { workId: "fillet", title: "Fillet", channelId: "calm", channelName: "Calm" },
    });
    expect(previewing.nowPlaying).toMatchObject({ channel: null, previewing: true });
    expect(previewing.radioNext).toBe(false);
    expect(previewing.radio[0]?.picked).toBe(false);
    setMusicProgressFacts(null);
  });

  it("shows the loop position of what is playing and lets the transport step through a queue", () => {
    const length = seconds.fillet ?? 1;
    const playing = view(undefined, {
      nowPlaying: { workId: "fillet", title: "Fillet", since: 1000 },
      now: 1000 + length * 1500,
      queue: ["fillet", "spring"],
    });
    expect(playing.nowPlaying?.progress).toBeCloseTo(0.5);
    expect(playing.canStep).toBe(true);
    expect(view().canStep).toBe(false);
    expect(view().start).toEqual({ id: songs[0]?.id, queue: songs.map((song) => song.id) });
  });

  it("shows a loading page before the music index arrives", () => {
    const loading = buildMusicScreenView({
      settings: {},
      library: null,
      nowPlaying: { workId: "", title: "—" },
      preview: null,
    });
    expect(loading).toMatchObject({ loading: true, songs: [], nowPlaying: null, shelves: [], soundtrack: null });
  });
});

describe("the preview queue", () => {
  it("steps forward and back through the songs the preview started from, wrapping at the ends", () => {
    setMusicPreview("a", ["a", "b", "c"]);
    expect(getMusicQueue()).toEqual(["a", "b", "c"]);
    stepMusicPreview(1);
    expect(getMusicPreview()).toBe("b");
    stepMusicPreview(-1);
    stepMusicPreview(-1);
    expect(getMusicPreview()).toBe("c");
    stepMusicPreview(1);
    expect(getMusicPreview()).toBe("a");
    setMusicPreview(null);
    expect(getMusicQueue()).toEqual([]);
    stepMusicPreview(1);
    expect(getMusicPreview()).toBeNull();
  });
});

describe("song preview", () => {
  // What the menu slot plays while a preview is set: music-source-playback.test.ts.
  it("tells its listeners when the previewed song changes, and only then", () => {
    const changes: string[] = [];
    const stop = onMusicPreviewChange(() => changes.push(String(getMusicPreview())));
    setMusicPreview("spring");
    setMusicPreview("spring");
    setMusicPreview("missing");
    setMusicPreview(null);
    stop();
    expect(changes).toEqual(["spring", "missing", "null"]);
  });

  it("stops when the player leaves the MUSIC screen, but not under the rename overlay", () => {
    const navigation = createLiveScreenNavigation({
      app: new AppStateController(createSurfaceAvailability("release")),
      input: { allowLock: false, discardSemanticInput: () => undefined, returnControl: () => undefined },
      runScreenFact: () => undefined,
      place: () => ({ focus: -1, scroll: 0 }),
    });
    navigation.setScreen("music");
    setMusicPreview("spring");
    navigation.setScreen("rename");
    expect(getMusicPreview()).toBe("spring");
    navigation.setScreen("music");
    navigation.setScreen("menu");
    expect(getMusicPreview()).toBeNull();
  });
});
