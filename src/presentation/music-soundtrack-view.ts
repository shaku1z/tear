/**
 * The Soundtrack pages, built from the saved soundtrack (`soundtrack.ts`): the overview (the default, then
 * every place), a place's own page (how it plays and what plays) and a source's page (where it plays).
 * Every choice is one tap that saves at once; nothing waits for an Apply.
 */
import type { MusicLibrary } from "../audio/music/library";
import { normalizeBiome } from "../audio/music/music-routing-resolver";
import { heardSource, parseMusicSource } from "../audio/music/music-source";
import { MENU_PLACE, MUSIC_BEHAVIORS, readSoundtrack } from "../audio/music/soundtrack";
import type { ScreenAction } from "../domain/screen-actions";
import { MUSIC_SHELF, songItemId } from "../domain/music-ownership";
import { CAMPAIGN_STAGES, splitCover } from "./music-collections";
import { stageCover } from "./music-cover-art";
import { soundtrackPlace } from "./music-soundtrack-pages";
import type {
  MusicChannelView,
  MusicCollectionView,
  MusicCoverView,
  MusicPlacePageView,
  MusicPlaylistView,
  MusicSongView,
  MusicSoundtrackView,
  MusicSourceOption,
  MusicSourcePageView,
} from "./screens/contracts";

export { DEFAULT_PLACE, readSoundtrackPage, soundtrackPlace, soundtrackSource } from "./music-soundtrack-pages";
import { DEFAULT_PLACE } from "./music-soundtrack-pages";

/** The places a soundtrack sets, as every list shows them: the menu, then the stages in campaign order. */
export const SOUNDTRACK_PLACES: readonly Readonly<{ place: string; name: string; cover: MusicCoverView }>[] = [
  {
    place: MENU_PLACE,
    name: "Main Menu",
    cover: { hues: [], ...(CAMPAIGN_STAGES[0] ? stageCover(CAMPAIGN_STAGES[0]) : null), glyph: "⌂" },
  },
  ...CAMPAIGN_STAGES.map((stage) => ({
    place: normalizeBiome(stage.name),
    name: stage.name,
    cover: stageCover(stage),
  })),
];

/** What the pages know about sources, to name, picture and play them. */
export type MusicSourceFacts = Readonly<{
  library: MusicLibrary | null;
  songs: readonly MusicSongView[];
  playlists: readonly MusicPlaylistView[];
  channels: readonly MusicChannelView[];
  stages: readonly MusicCollectionView[];
  /** The songs the player owns (bought with Shards): only those can be a place's own. */
  owned?: ReadonlySet<string>;
  /** What a song costs in Shards; absent when songs are not sold. */
  songPrice?: number;
}>;

export type MusicSoundtrackSettings = Readonly<{ menuMusic?: string; musicMode?: string; soundtrack?: unknown }>;

const ORIGINAL = "Original soundtrack";
const label = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);
const count = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? "" : "s"}`;
const set = (place: string, change: Readonly<{ source?: string; behavior?: string }>): ScreenAction => ({
  type: "music.soundtrackSet",
  place,
  ...change,
});
const preview = (queue: readonly string[]): ScreenAction | null =>
  queue[0] === undefined ? null : { type: "music.preview", id: queue[0], ...(queue.length > 1 ? { queue } : {}) };

/** A source in player words and pictures: its name, what it is, its cover. */
export function describeSource(
  value: string,
  facts: MusicSourceFacts,
): Readonly<{ name: string; kind: string; cover: MusicCoverView }> {
  const source = parseMusicSource(value);
  if (source.kind === "song") {
    const song = facts.songs.find((entry) => entry.id === source.workId);
    // A song not found yet has no title on the page: it is named as what it is.
    const title = song?.title ?? "";
    return { name: title.length > 0 ? title : "A song not found yet", kind: "Song", cover: song?.art ?? null };
  }
  if (source.kind === "playlist") {
    const list = facts.playlists.find((entry) => entry.playlistId === source.playlistId);
    return { name: list?.title ?? "A removed playlist", kind: "Playlist", cover: list?.cover ?? null };
  }
  if (source.kind === "channel") {
    const channel = facts.channels.find((entry) => entry.id === source.channelId);
    return { name: `${channel?.name ?? "A channel"} · Radio`, kind: "Radio", cover: channel?.cover ?? null };
  }
  return { name: ORIGINAL, kind: "Tear", cover: splitCover(facts.songs.slice(0, 8), "♪") };
}

/** The songs a source plays, for ▶ Listen; the original is the place's own music. */
function listenTo(value: string, place: string, facts: MusicSourceFacts): ScreenAction | null {
  const source = heardSource(parseMusicSource(value), facts.library);
  if (source.kind === "song") return preview([source.workId]);
  if (source.kind === "playlist")
    return preview(
      facts.playlists.find((list) => list.playlistId === source.playlistId)?.songs.map((song) => song.id) ?? [],
    );
  if (source.kind === "channel") return preview(facts.channels.find((c) => c.id === source.channelId)?.queue ?? []);
  const found = (songs: readonly MusicSongView[]): string[] =>
    songs.filter((song) => song.unlockHint === undefined).map((song) => song.id);
  const stage = facts.stages.find((collection) => collection.id === `stage:${place}`);
  if (stage) return preview(found(stage.songs));
  const menu = facts.library?.routing.defaultWorkId;
  return preview(found(facts.songs.filter((song) => song.id === menu)));
}

type Places = Readonly<{
  soundtrack: ReturnType<typeof readSoundtrack>;
  fallback: string;
  mode: string;
}>;
const places = (settings: MusicSoundtrackSettings): Places => ({
  soundtrack: readSoundtrack(settings.soundtrack),
  fallback: settings.menuMusic ?? "default",
  mode: settings.musicMode ?? "adaptive",
});
/** The place's own pick, as the player chose it; undefined when it has none. */
const ownPick = (place: string, at: Places): string | undefined =>
  place === DEFAULT_PLACE ? at.fallback : at.soundtrack[place]?.source;
/** What a place plays now: its own pick, the default's while that pick is not owned. */
function playsIn(place: string, at: Places, facts: MusicSourceFacts): string {
  const own = ownPick(place, at);
  return own === undefined || (place !== DEFAULT_PLACE && !unheard(own, facts) && !ownedHere(own, facts))
    ? at.fallback
    : own;
}
const unheard = (value: string, facts: MusicSourceFacts): boolean =>
  value !== "default" && heardSource(parseMusicSource(value), facts.library).kind === "default";
/** Whether a place's own pick has what it needs: a song owned, a playlist holding one owned song. */
function ownedHere(value: string, facts: MusicSourceFacts): boolean {
  // Pages not told what the player owns say nothing about owning.
  const source = parseMusicSource(value),
    owned = facts.owned;
  if (owned === undefined) return true;
  if (source.kind === "song") return owned.has(source.workId);
  if (source.kind === "playlist")
    return (
      facts.playlists.find((list) => list.playlistId === source.playlistId)?.songs.some((song) => owned.has(song.id)) ??
      false
    );
  return true;
}
/** The tag on a song to buy before a place can play it; empty when songs are not sold. */
const priceTag = (facts: MusicSourceFacts): string =>
  facts.songPrice === undefined ? "" : `⬡ ${String(facts.songPrice)}`;
/** Opens a song on the Shop's MUSIC shelf. */
const toShop = (workId: string): ScreenAction => ({
  type: "navigate",
  to: "shop",
  tab: `shards:${MUSIC_SHELF}:${songItemId(workId) ?? ""}`,
  resetScroll: true,
});

/** The saved value of every source that plays somewhere: the default and each place's own. */
export function soundtrackSources(settings: MusicSoundtrackSettings): readonly string[] {
  const at = places(settings);
  return [
    ...new Set([at.fallback, ...Object.values(at.soundtrack).flatMap((own) => (own.source ? [own.source] : []))]),
  ];
}

/** The Soundtrack page: the default source, then every place with its own choice or the default's. */
export function buildSoundtrackView(
  settings: MusicSoundtrackSettings,
  facts: MusicSourceFacts,
  resetArmed: boolean,
): MusicSoundtrackView {
  const at = places(settings);
  const rows = SOUNDTRACK_PLACES.map(({ place, name, cover }) => {
    const own = at.soundtrack[place],
      value = playsIn(place, at, facts);
    return {
      place,
      name,
      cover,
      custom: own !== undefined,
      // A choice not heard yet stays saved; the page says what plays meanwhile.
      status:
        own?.source && unheard(own.source, facts)
          ? "Not found yet · the original plays"
          : own?.source && !ownedHere(own.source, facts)
            ? "Not owned yet · the default plays"
            : own?.source
              ? "Your pick"
              : "Same as default",
      source: describeSource(value, facts).name,
      behavior: own?.behavior ? label(own.behavior) : `${label(at.mode)} · default`,
      open: soundtrackPlace(place),
    };
  });
  return {
    defaultSource: describeSource(at.fallback, facts).name,
    defaultBehavior: label(at.mode),
    openDefault: soundtrackPlace(DEFAULT_PLACE),
    places: rows,
    customCount: rows.filter((row) => row.custom).length,
    resetArmed,
  };
}

/** A place's own page: the behaviors, then every source it can play, grouped, the current one ticked. */
export function buildPlacePage(
  place: string,
  settings: MusicSoundtrackSettings,
  facts: MusicSourceFacts,
): MusicPlacePageView | null {
  const at = places(settings),
    isDefault = place === DEFAULT_PLACE;
  const entry = isDefault
    ? { name: "Default source", cover: describeSource(at.fallback, facts).cover }
    : SOUNDTRACK_PLACES.find((candidate) => candidate.place === place);
  if (!entry) return null;
  const own = isDefault ? { source: at.fallback, behavior: at.mode } : at.soundtrack[place];
  const value = playsIn(place, at, facts),
    behavior = own?.behavior ?? null,
    current = describeSource(value, facts).name;
  const option = (
    source: string,
    name: string,
    note: string,
    cover: MusicCoverView,
    selected = own?.source === source,
  ): MusicSourceOption => ({ name, note, cover, selected, action: set(place, { source }) });
  // A place's own song must be owned: one not owned shows its price and opens it in the Shop.
  const songOption = (song: MusicSongView): MusicSourceOption => {
    const base = option(song.id, song.title, song.where, song.art);
    if (isDefault || ownedHere(song.id, facts) || priceTag(facts) === "") return base;
    return base.selected
      ? { ...base, note: "Not owned yet · the default plays here", price: priceTag(facts), action: toShop(song.id) }
      : { ...base, note: `Buy in the Shop to play it here`, price: priceTag(facts), action: toShop(song.id) };
  };
  // A playlist given to a place plays the songs in it the player owns.
  const listNote = (list: MusicPlaylistView): string => {
    const all = count(list.songs.length, "song");
    if (isDefault || priceTag(facts) === "") return all;
    const mine = list.songs.filter((song) => facts.owned?.has(song.id) === true).length;
    return mine === list.songs.length ? all : `${all} · ${String(mine)} owned play here`;
  };
  const found = facts.songs.filter((song) => song.unlockHint === undefined);
  const lists = facts.playlists.filter((list) => list.songs.length > 0);
  const groups: MusicPlacePageView["groups"][number][] = [
    {
      label: "",
      options: [
        ...(isDefault
          ? []
          : [
              option(
                "inherit",
                "Same as default",
                describeSource(at.fallback, facts).name,
                describeSource(at.fallback, facts).cover,
                own?.source === undefined,
              ),
            ]),
        option(
          "default",
          ORIGINAL,
          isDefault ? "Each place plays its own music" : "This place's own music",
          describeSource("default", facts).cover,
        ),
      ],
    },
  ];
  // A choice that cannot play now (a song not found yet) stays listed while it is the pick.
  if (own?.source && own.source !== "default" && unheard(own.source, facts))
    groups[0] = {
      label: "",
      options: [
        ...(groups[0]?.options ?? []),
        option(own.source, current, "Not found yet · the original plays", describeSource(own.source, facts).cover),
      ],
    };
  if (facts.channels.length > 0)
    groups.push({
      label: "Radio",
      options: facts.channels.map((c) => option(`channel:${c.id}`, c.name, count(c.songs, "song"), c.cover)),
    });
  if (lists.length > 0)
    groups.push({
      label: "Your playlists",
      options: lists.map((list) => option(list.id, list.title, listNote(list), list.cover)),
    });
  if (found.length > 0)
    groups.push({
      label: "Songs",
      options: found.map(songOption),
    });
  const behaviors = [...(isDefault ? [] : ["inherit"]), ...MUSIC_BEHAVIORS].map((mode) => ({
    label: mode === "inherit" ? `Default (${label(at.mode)})` : label(mode),
    selected: (behavior ?? "inherit") === mode,
    action: set(place, { behavior: mode }),
  }));
  const hidden = facts.songs.length - found.length;
  const how = behavior ? label(behavior) : `${label(at.mode)} (default)`;
  return {
    name: entry.name,
    cover: entry.cover,
    summary: isDefault
      ? `Plays wherever a place has no choice of its own: ${current} · ${how}`
      : `${own?.source && value === own.source ? "Your pick" : "Same as default"}: ${current} · ${how}`,
    behaviors,
    groups,
    listen: listenTo(value, place, facts),
    reset: !isDefault && own !== undefined ? { type: "music.soundtrackReset", place } : null,
    locked: hidden > 0 ? `${count(hidden, "song")} not found yet join this list as you find them.` : "",
  };
}

/** A source's page: the default and every place, ticked where the source plays. */
export function buildSourcePage(
  value: string,
  settings: MusicSoundtrackSettings,
  facts: MusicSourceFacts,
): MusicSourcePageView {
  const at = places(settings),
    shown = describeSource(value, facts);
  const targets = [
    { place: DEFAULT_PLACE, name: "Everywhere else (default)", cover: describeSource(at.fallback, facts).cover },
    ...SOUNDTRACK_PLACES,
  ];
  const channel = parseMusicSource(value);
  // A song not owned plays only as the default; every place needs it bought.
  const buying = channel.kind === "song" && !ownedHere(value, facts) && priceTag(facts) !== "" ? channel : null;
  const needsBuying = buying !== null;
  return {
    ...(needsBuying
      ? { buy: `To play it in a place of its own, buy it in the Shop for ${String(facts.songPrice)} Shards.` }
      : {}),
    // The kicker already says Radio: the title is the channel's own name.
    name:
      channel.kind === "channel"
        ? (facts.channels.find((entry) => entry.id === channel.channelId)?.name ?? shown.name)
        : shown.name,
    kind: shown.kind,
    cover: shown.cover,
    listen: listenTo(value, MENU_PLACE, facts),
    places: targets.map(({ place, name, cover }) => {
      const on = place === DEFAULT_PLACE ? at.fallback === value : at.soundtrack[place]?.source === value;
      if (buying && place !== DEFAULT_PLACE)
        return {
          name,
          cover,
          on,
          note: on
            ? "Not owned yet · the default plays"
            : `Now: ${describeSource(playsIn(place, at, facts), facts).name}`,
          price: priceTag(facts),
          // Unticking still works; ticking opens the song in the Shop.
          action: on ? set(place, { source: "inherit" }) : toShop(buying.workId),
        };
      return {
        name,
        cover,
        on,
        note: on ? "Plays here" : `Now: ${describeSource(playsIn(place, at, facts), facts).name}`,
        // Unticking returns the place to the default; unticking the default returns it to the original.
        action: set(place, { source: on ? "inherit" : value }),
      };
    }),
  };
}
