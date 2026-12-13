/**
 * The Soundtrack page and the Assign to soundtrack flow, built from the saved soundtrack (`soundtrack.ts`):
 * which places there are, what plays in each and how, in player words.
 */
import type { MusicLibrary } from "../audio/music/library";
import { normalizeBiome } from "../audio/music/music-routing-resolver";
import { heardSource, parseMusicSource } from "../audio/music/music-source";
import { MENU_PLACE, MUSIC_BEHAVIORS, readSoundtrack } from "../audio/music/soundtrack";
import { CAMPAIGN_STAGES, splitCover } from "./music-collections";
import { stageCover } from "./music-cover-art";
import type {
  MusicAssignView,
  MusicChannelView,
  MusicCoverView,
  MusicPlaylistView,
  MusicSongView,
  MusicSoundtrackView,
} from "./screens/contracts";

/** Assign's target for the default source: every place that sets none. */
export const DEFAULT_PLACE = "default";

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

/** The Assign draft the screen holds: one source (a saved pick value), places ticked, a behavior or null (inherit). */
export type MusicAssignDraft = Readonly<{
  source: string;
  places: readonly string[];
  behavior: string | null;
  /** The places ticked when it opened: unticking one returns it to the default. */
  was: readonly string[];
  /** The sources it can step through. */
  choices: readonly string[];
}>;

/** What the page knows about sources, to name and picture them. */
export type MusicSourceFacts = Readonly<{
  library: MusicLibrary | null;
  songs: readonly MusicSongView[];
  playlists: readonly MusicPlaylistView[];
  channels: readonly MusicChannelView[];
}>;

export type MusicSoundtrackSettings = Readonly<{ menuMusic?: string; musicMode?: string; soundtrack?: unknown }>;

const ORIGINAL = "Original soundtrack";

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

const behaviorLabel = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/** The Soundtrack page: the default source, then every place with its own choice or the default's. */
export function buildSoundtrackView(settings: MusicSoundtrackSettings, facts: MusicSourceFacts): MusicSoundtrackView {
  const soundtrack = readSoundtrack(settings.soundtrack);
  const fallback = settings.menuMusic ?? "default";
  return {
    defaultSource: describeSource(fallback, facts).name,
    places: SOUNDTRACK_PLACES.map(({ place, name, cover }) => {
      const own = soundtrack[place];
      const value = own?.source ?? fallback;
      // A choice not heard yet stays saved; the page says what plays meanwhile.
      const unheard = heardSource(parseMusicSource(value), facts.library).kind === "default" && value !== "default";
      return {
        place,
        name,
        cover,
        custom: own !== undefined,
        status: unheard ? "Not heard yet · the original plays" : own ? "Custom assignment" : "Inherits default",
        source: describeSource(value, facts).name,
        behavior: own?.behavior ? behaviorLabel(own.behavior) : "Default mode",
      };
    }),
  };
}

/** The Assign to soundtrack sheet, from its draft. */
export function buildAssignView(draft: MusicAssignDraft, facts: MusicSourceFacts): MusicAssignView {
  const count = draft.places.length,
    cleared = draft.was.filter((place) => !draft.places.includes(place)).length;
  return {
    source: describeSource(draft.source, facts),
    canStep: draft.choices.length > 1,
    places: [{ place: DEFAULT_PLACE, name: "Everywhere else (default)" }, ...SOUNDTRACK_PLACES].map(
      ({ place, name }) => ({ place, name, on: draft.places.includes(place) }),
    ),
    behaviors: ["inherit", ...MUSIC_BEHAVIORS].map((value) => ({
      value,
      label: value === "inherit" ? "Default" : behaviorLabel(value),
      selected: (draft.behavior ?? "inherit") === value,
    })),
    apply:
      count > 0
        ? `Assign to ${String(count)} ${count === 1 ? "place" : "places"}`
        : cleared > 0
          ? `Return ${String(cleared)} to the default`
          : "",
  };
}
