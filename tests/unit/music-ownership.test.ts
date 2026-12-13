import { afterEach, describe, expect, it } from "vitest";
import { parseMusicCatalog } from "../../src/audio/music/catalog";
import { publishMusicLibrary, type MusicLibrary } from "../../src/audio/music/library";
import { validateMusicRoutingManifest } from "../../src/audio/music/music-routing-validate";
import {
  DEFAULT_MUSIC_SOURCE,
  setMusicPlaylists,
  setMusicProgressFacts,
  setMusicSource,
  setOwnedSongs,
  songPlayable,
} from "../../src/audio/music/music-source";
import { heardInPlace, ownPickStatus, setSoundtrack } from "../../src/audio/music/soundtrack";
import { emptyCosmeticState, shardBalance } from "../../src/domain/cosmetics";
import { MAX_OWNED, type CosmeticState } from "../../src/domain/cosmetic-types";
import { ownedSongs, purchaseSong, songItemId, songPrice, songWorkId } from "../../src/domain/music-ownership";
import { progressFacts } from "../../src/domain/progress-facts";
import { COSMETIC_CATALOG } from "../../src/gameplay/progression/cosmetic-catalog";
import { index } from "./music-backend-harness";
import { buildShardShelves } from "../../src/presentation/shard-shelves-snapshot";
import { buildMusicSongViews } from "../../src/presentation/music-song-views";
import {
  buildPlacePage,
  buildSoundtrackView,
  buildSourcePage,
  type MusicSourceFacts,
} from "../../src/presentation/music-soundtrack-view";
import { CONDITION_NAMES } from "../../src/gameplay/progression/condition-names";

const PRICE = 150;
const FRESH = progressFacts({ stats: {}, ach: {} });

/** The shipped catalog; every song has a cue length unless `missing` names it. */
function library(missing: readonly string[] = []): MusicLibrary {
  const catalog = parseMusicCatalog(index.catalog);
  const seconds = Object.fromEntries(
    catalog.works.filter((work) => !missing.includes(work.id)).map((work) => [work.id, 60]),
  );
  return publishMusicLibrary(catalog, validateMusicRoutingManifest(index.routing), seconds);
}

const own = (...songs: string[]): void => {
  setOwnedSongs(() => new Set(songs));
};

afterEach(() => {
  setSoundtrack({});
  setMusicSource("default");
  setOwnedSongs(() => new Set());
  setMusicPlaylists(() => null);
  setMusicProgressFacts(null);
});

describe("songs bought with Shards", () => {
  it("costs the price list's song row, 150 Shards, kept in data", () => {
    expect(songPrice(COSMETIC_CATALOG)).toBe(PRICE);
  });

  it("names a song in the Shards ledger both ways, and nothing else as a song", () => {
    expect(songItemId("once-at-a-time")).toBe("song_once_at_a_time");
    expect(songWorkId("song_once_at_a_time")).toBe("once-at-a-time");
    for (const id of library().songs.map((song) => song.id)) expect(songWorkId(songItemId(id) ?? "")).toBe(id);
    expect(songItemId("Not A Song!")).toBeNull();
    expect(songWorkId("trail_dusk")).toBeNull();
    expect(COSMETIC_CATALOG.items.some((item) => songWorkId(item.id) !== null)).toBe(false);
  });

  it("is bought once: the ledger entry is the debit, so a second purchase is refused and nothing is paid twice", () => {
    const bought = purchaseSong(COSMETIC_CATALOG, emptyCosmeticState(), "fillet", 200, true);
    expect(bought).toMatchObject({ ok: true, paid: PRICE });
    if (!bought.ok) return;
    expect(shardBalance(200, bought.state)).toBe(50);
    expect(ownedSongs(bought.state)).toEqual(new Set(["fillet"]));
    expect(purchaseSong(COSMETIC_CATALOG, bought.state, "fillet", 9_999, true)).toEqual({ ok: false, reason: "owned" });
  });

  it("refuses a song the player cannot afford, cannot hear, or that is not a song, and a full ledger", () => {
    const empty = emptyCosmeticState();
    expect(purchaseSong(COSMETIC_CATALOG, empty, "fillet", PRICE - 1, true)).toEqual({
      ok: false,
      reason: "insufficient",
    });
    expect(purchaseSong(COSMETIC_CATALOG, empty, "spring", 999, false)).toEqual({ ok: false, reason: "locked" });
    expect(purchaseSong(COSMETIC_CATALOG, empty, "Bad Id", 999, true)).toEqual({ ok: false, reason: "unknown" });
    const full: CosmeticState = {
      ...empty,
      owned: Object.fromEntries(Array.from({ length: MAX_OWNED }, (_, n) => [`item_${String(n)}`, 0])),
    };
    expect(purchaseSong(COSMETIC_CATALOG, full, "fillet", 999, true)).toEqual({ ok: false, reason: "full" });
    // Without a song row in the price list, nothing is sold.
    expect(purchaseSong({ ...COSMETIC_CATALOG, tiers: [] }, empty, "fillet", 999, true)).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("sells only a song the player has found whose cue can play", () => {
    expect(songPlayable(library(), "fillet", FRESH)).toBe(true);
    expect(songPlayable(library(), "spring", FRESH)).toBe(false);
    expect(songPlayable(library(["fillet"]), "fillet", FRESH)).toBe(false);
    expect(songPlayable(library(), "no-such-song", FRESH)).toBe(false);
  });
});

describe("what a place plays", () => {
  it("plays its own song only once the player owns it; until then the default pick plays there", () => {
    const songs = library();
    setMusicProgressFacts(() => FRESH);
    setMusicSource("shopkeeper");
    setSoundtrack({ "the-grounds": { source: "fillet" } });
    expect(ownPickStatus("fillet", songs)).toBe("not owned");
    expect(heardInPlace("the-grounds", songs)).toEqual({
      source: { kind: "song", workId: "shopkeeper" },
      ownedOnly: false,
    });
    own("fillet");
    expect(heardInPlace("the-grounds", songs)).toEqual({ source: { kind: "song", workId: "fillet" }, ownedOnly: true });
  });

  it("keeps the default pick, the original and a Radio channel free", () => {
    const songs = library();
    setMusicProgressFacts(() => FRESH);
    // The default pick is any found song, owned or not.
    setMusicSource("fillet");
    expect(heardInPlace("menu", songs).source).toEqual({ kind: "song", workId: "fillet" });
    setSoundtrack({ menu: { source: "default" } });
    expect(heardInPlace("menu", songs)).toEqual({ source: DEFAULT_MUSIC_SOURCE, ownedOnly: false });
    for (const value of ["default", "channel:calm"]) expect(ownPickStatus(value, songs)).not.toBe("not owned");
  });

  it("plays a place's playlist only while it holds an owned song, and then only the owned ones", () => {
    const songs = library();
    setMusicProgressFacts(() => FRESH);
    setMusicPlaylists((id) =>
      id === "mine" ? { id, name: "Mine", songIds: ["fillet", "shopkeeper"], coverId: null } : null,
    );
    setSoundtrack({ "the-grounds": { source: "playlist:mine" } });
    expect(ownPickStatus("playlist:mine", songs)).toBe("not owned");
    expect(heardInPlace("the-grounds", songs).source).toEqual(DEFAULT_MUSIC_SOURCE);
    own("shopkeeper");
    expect(heardInPlace("the-grounds", songs)).toEqual({
      source: { kind: "playlist", playlistId: "mine" },
      ownedOnly: true,
    });
  });

  it("plays the original while its own pick is not found yet, as before songs were sold", () => {
    const songs = library();
    setMusicProgressFacts(() => FRESH);
    setMusicSource("shopkeeper");
    own("spring");
    setSoundtrack({ "the-grounds": { source: "spring" } });
    expect(ownPickStatus("spring", songs)).toBe("not found");
    expect(heardInPlace("the-grounds", songs)).toEqual({ source: DEFAULT_MUSIC_SOURCE, ownedOnly: false });
  });
});

describe("where the player sees songs for sale", () => {
  const shelves = (state: CosmeticState, earned: number) => {
    setMusicProgressFacts(() => FRESH);
    return buildShardShelves({
      catalog: COSMETIC_CATALOG,
      state,
      earned,
      facts: FRESH,
      names: CONDITION_NAMES,
      collectionName: (id) => id,
      newItems: new Set(),
      deleteArmed: null,
      songs: buildMusicSongViews(library(["shopkeeper"])),
    }).shelves.find((shelf) => shelf.slot === "music");
  };

  it("sells on the MUSIC shelf only found songs that can play, each with ▶ and a place to use it once owned", () => {
    const music = shelves(emptyCosmeticState(), PRICE);
    // Fillet is found and has a cue; Shopkeeper's cue is missing; the rest are not found yet.
    expect(music?.cards.map((card) => card.id)).toEqual(["song_fillet"]);
    expect(music?.cards[0]).toMatchObject({
      state: "available",
      price: PRICE,
      affordable: true,
      song: { preview: { type: "music.preview", id: "fillet" }, use: { tab: "soundtrack:source:fillet" } },
    });
    const bought = purchaseSong(COSMETIC_CATALOG, emptyCosmeticState(), "fillet", PRICE, true);
    if (!bought.ok) throw new Error("the purchase should go through");
    const after = shelves(bought.state, PRICE)?.cards[0];
    expect(after).toMatchObject({ state: "owned", affordable: false });
    expect(after?.price).toBeUndefined();
  });

  it("prices a place's song until it is owned, sends the tap to the Shop, and keeps the default free", () => {
    setMusicProgressFacts(() => FRESH);
    const songs = library();
    const facts = (owned: readonly string[]): MusicSourceFacts => ({
      library: songs,
      songs: buildMusicSongViews(songs),
      playlists: [],
      channels: [],
      stages: [],
      owned: new Set(owned),
      songPrice: PRICE,
    });
    const settings = { menuMusic: "shopkeeper", soundtrack: { "the-grounds": { source: "fillet" } } };
    const grounds = buildSoundtrackView(settings, facts([]), false).places.find((row) => row.place === "the-grounds");
    expect(grounds).toMatchObject({ status: "Not owned yet · the default plays", source: "Shopkeeper, Keep Keeping" });
    const page = buildPlacePage("the-grounds", settings, facts([]));
    const fillet = page?.groups.flatMap((group) => group.options).find((option) => option.name === "Fillet");
    expect(fillet).toMatchObject({
      price: "◆ 150",
      action: { type: "navigate", to: "shop", tab: "shards:music:song_fillet" },
    });
    // The default source sells nothing: any found song can be it.
    const defaults = buildPlacePage("default", settings, facts([]));
    for (const option of defaults?.groups.flatMap((group) => group.options) ?? []) expect(option.price).toBeUndefined();
    expect(buildSourcePage("fillet", settings, facts([])).buy).toContain("150 Shards");
    const owned = buildSoundtrackView(settings, facts(["fillet"]), false).places.find(
      (row) => row.place === "the-grounds",
    );
    expect(owned).toMatchObject({ status: "Your pick", source: "Fillet" });
    expect(buildSourcePage("fillet", settings, facts(["fillet"])).buy).toBeUndefined();
  });
});
