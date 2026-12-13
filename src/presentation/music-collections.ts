import type {
  MusicChannelView,
  MusicCollectionView,
  MusicCoverView,
  MusicFeatureView,
  MusicPlaylistView,
  MusicShelfView,
  MusicSongView,
} from "./screens/contracts";
import type { MusicRoutingManifest, MusicRoutingRule } from "../audio/music/music-routing-types";
import { STAGES } from "../gameplay/stages";
import { stageCover } from "./music-cover-art";

/** The stage facts the collections need: its id, name, boss, hue and chapter glyph. */
export interface MusicStageFacts {
  readonly id: string;
  readonly name: string;
  readonly boss: string;
  readonly accent: string;
  readonly glyph: string;
}

/** The campaign's stages in order, as the MUSIC screen pictures them. */
export const CAMPAIGN_STAGES: readonly MusicStageFacts[] = STAGES.map((stage) => ({
  id: stage.id,
  name: stage.name,
  boss: stage.boss,
  accent: stage.accent,
  glyph: stage.chapter.symbol,
}));

/** "The Verdant Sanctum" is routed as "the-verdant-sanctum". */
export const stageSlug = (name: string): string => name.toLowerCase().replace(/\s+/gu, "-");

/** The id of a stage's collection, as the rail and the Stages shelf open it. */
export const stageCollectionId = (stage: MusicStageFacts): string => `stage:${stageSlug(stage.name)}`;

/** The rules that play a song, highest priority first; a weighted pool counts for each of its songs. */
export function musicRoutes(workId: string, routing: Pick<MusicRoutingManifest, "rules">): readonly MusicRoutingRule[] {
  const plays = (rule: MusicRoutingRule): boolean =>
    rule.selection.type === "primary"
      ? rule.selection.workId === workId
      : rule.selection.entries.some((entry) => entry.workId === workId);
  return [...routing.rules].filter(plays).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

/** The catalog owns stage membership. Earlier catalogs use the song’s highest-priority stage route. */
export function songStage(
  workId: string,
  routing: Pick<MusicRoutingManifest, "rules">,
  stages: readonly MusicStageFacts[] = CAMPAIGN_STAGES,
  statedStage?: string,
): MusicStageFacts | null {
  const stated = stages.find((entry) => stageSlug(entry.name) === statedStage);
  if (stated) return stated;
  for (const { match } of musicRoutes(workId, routing)) {
    const stage = stages.find((entry) => stageSlug(entry.name) === match.biome || entry.boss === match.bossId);
    if (stage) return stage;
  }
  return null;
}

const isBossSong = (workId: string, routing: Pick<MusicRoutingManifest, "rules">): boolean =>
  musicRoutes(workId, routing).some((rule) => Boolean(rule.match.bossId));

/**
 * A mixed collection's cover (a Radio channel's too): up to four bands of its members' distinct
 * hues, one glyph, and up to four of their stage paintings (a 2x2 grid).
 */
export function splitCover(songs: readonly MusicSongView[], glyph: string): MusicCoverView {
  const hues: string[] = [];
  const art: string[] = [];
  for (const song of songs) {
    const hue = song.art?.hues[0];
    if (hue && !hues.includes(hue)) hues.push(hue);
    const painting = song.art?.art?.[0];
    if (painting && !art.includes(painting)) art.push(painting);
  }
  if (hues.length === 0 && art.length === 0) return null;
  return art.length === 0 ? { hues: hues.slice(0, 4), glyph } : { hues: hues.slice(0, 4), glyph, art: art.slice(0, 4) };
}

const total = (songs: readonly MusicSongView[]): number => songs.reduce((sum, song) => sum + (song.seconds ?? 0), 0);

function collection(
  id: string,
  title: string,
  kicker: string,
  cover: MusicCoverView,
  songs: readonly MusicSongView[],
): MusicCollectionView {
  return { id, title, kicker, cover, songs, seconds: total(songs) };
}

export interface MusicCollections {
  readonly all: MusicCollectionView;
  /** Stages with at least one song, in campaign order. */
  readonly stages: readonly MusicCollectionView[];
  readonly bosses: MusicCollectionView;
  readonly menus: MusicCollectionView;
}

/**
 * Every collection, built from the catalog and the routing (never hand-listed): the whole
 * soundtrack, one per stage (its gameplay songs, then its boss song), the boss themes and the
 * songs that play outside the stages.
 */
export function buildMusicCollections(
  songs: readonly MusicSongView[],
  routing: Pick<MusicRoutingManifest, "rules">,
  stages: readonly MusicStageFacts[] = CAMPAIGN_STAGES,
): MusicCollections {
  const stageOf = new Map(
    songs.map((song) => [
      song.id,
      song.stageId === undefined
        ? songStage(song.id, routing, stages)
        : stages.find((stage) => stage.id === song.stageId),
    ]),
  );
  const stageCollections = stages.flatMap((stage) => {
    const members = songs
      .filter((song) => stageOf.get(song.id) === stage)
      .sort((a, b) => Number(isBossSong(a.id, routing)) - Number(isBossSong(b.id, routing)));
    if (members.length === 0) return [];
    return [collection(stageCollectionId(stage), stage.name, "Stage", stageCover(stage), members)];
  });
  const bosses = songs.filter((song) => isBossSong(song.id, routing));
  const menus = songs.filter((song) => !stageOf.get(song.id));
  return {
    all: collection("all", "TEAR: BLADE", "Soundtrack", splitCover(songs, "♪"), songs),
    stages: stageCollections,
    bosses: collection("bosses", "Boss themes", "Collection", splitCover(bosses, "◆"), bosses),
    menus: collection("menus", "Menus & between runs", "Collection", null, menus),
  };
}

/**
 * A player's playlist as a collection: its songs in the player's order, the painting they chose
 * or the 2x2 of its songs' stages, and the "Playlist" kicker, so its page is the album page.
 */
export function playlistCollection(
  playlist: Readonly<{ id: string; name: string }>,
  songs: readonly MusicSongView[],
  chosen: MusicCoverView,
): MusicPlaylistView {
  const cover = chosen ?? splitCover(songs, "♪");
  return { ...collection(`playlist:${playlist.id}`, playlist.name, "Playlist", cover, songs), playlistId: playlist.id };
}

/** Every collection a page can open, by id. */
export function findMusicCollection(collections: MusicCollections, id: string): MusicCollectionView | null {
  const every = [collections.all, collections.bosses, collections.menus, ...collections.stages];
  return every.find((entry) => entry.id === id) ?? null;
}

/**
 * Home, top to bottom: what is playing now, the stages to open, the player's playlists that hold
 * songs, the boss themes and the songs between runs. Empty collections drop out; the whole soundtrack is the page's last row.
 */
const foundIn = (collection: MusicCollectionView): readonly MusicSongView[] =>
  collection.songs.filter((song) => song.unlockHint === undefined);

/**
 * Home's featured cards. The first is the stage of the song playing now (else the stage the player has
 * found most of), named by up to three of its found songs; the second the Radio channel they picked (else
 * the fullest one). A locked song never names a card, and a stage with nothing found is never featured.
 */
export function musicFeatures(
  collections: MusicCollections,
  playing: MusicSongView | null,
  channels: readonly MusicChannelView[],
): MusicFeatureView[] {
  const features: MusicFeatureView[] = [];
  const current = collections.stages.find((stage) => stage.songs.some((song) => song.id === playing?.id));
  const fullest = [...collections.stages].sort((a, b) => foundIn(b).length - foundIn(a).length)[0];
  const stage = current ?? fullest;
  if (stage && foundIn(stage).length > 0)
    features.push({
      kind: "collection",
      kicker: current ? "Playing from" : "Featured stage",
      collection: stage,
      line: foundIn(stage)
        .slice(0, 3)
        .map((song) => song.title)
        .join(" · "),
    });
  const channel = channels.find((entry) => entry.picked) ?? [...channels].sort((a, b) => b.songs - a.songs)[0];
  if (channel) features.push({ kind: "channel", kicker: channel.picked ? "Your Radio" : "Radio", channel });
  return features;
}

export function buildMusicShelves(
  collections: MusicCollections,
  playing: MusicSongView | null,
  playlists: readonly MusicPlaylistView[] = [],
  channels: readonly MusicChannelView[] = [],
): MusicShelfView[] {
  const features = musicFeatures(collections, playing, channels);
  const shelves: MusicShelfView[] = features.length > 0 ? [{ layout: "features", features }] : [];
  if (collections.stages.length > 0)
    shelves.push({ layout: "tiles", heading: "Stages", collections: collections.stages });
  const listening = playlists.filter((list) => list.songs.length > 0);
  if (listening.length > 0)
    shelves.push({ layout: "tiles", heading: "Playlists", collections: listening, open: "playlists" });
  for (const group of [collections.bosses, collections.menus])
    if (group.songs.length > 0)
      shelves.push({ layout: "rows", heading: group.title, open: group.id, songs: group.songs });
  return shelves;
}
