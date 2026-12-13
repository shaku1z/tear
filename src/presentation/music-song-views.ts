/**
 * Every song as the player sees it, wherever it is shown (the Music screen, the Shards shop): its title,
 * where it plays, its art, and what unlocks it while it is not found. A song not found shows no title or
 * art anywhere.
 */
import type { MusicLibrary } from "../audio/music/library";
import { musicListener } from "../audio/music/music-source";
import type { MusicRoutingManifest, MusicRoutingRule } from "../audio/music/music-routing-types";
import { conditionText } from "../domain/unlock-condition";
import { CONDITION_NAMES } from "../gameplay/progression/condition-names";
import { bossName } from "../gameplay/run/content-director";
import { musicRoutes, songStage } from "./music-collections";
import { hasCoverPainting, stageCover } from "./music-cover-art";
import type { MusicCoverView, MusicSongView } from "./screens/contracts";

/** "the-verdant-sanctum" reads as "The Verdant Sanctum": routing biome ids are the stage names, hyphenated. */
const biomeLabel = (biome: string): string =>
  biome
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
/** Where one routing rule plays its songs, in player words. */
function rulePlace(rule: MusicRoutingRule, names: (id: string) => string): string {
  const { match } = rule;
  if (match.bossId) return `Boss · ${names(match.bossId) || biomeLabel(match.bossId)}`;
  if (match.biome) return biomeLabel(match.biome);
  return match.scene === "menu" ? "Menu" : biomeLabel(match.scene ?? "");
}

/**
 * Where a song plays in the game, from the routing rules: the biome, "Boss · <name>", or
 * "Menu" for the menu/default song, joined with " · " when it plays in several places,
 * and empty when no rule plays it.
 */
export function musicWherePlays(
  workId: string,
  routing: Pick<MusicRoutingManifest, "defaultWorkId" | "rules">,
  names: (id: string) => string = bossName,
): string {
  const places: string[] = routing.defaultWorkId === workId ? ["Menu"] : [];
  for (const rule of musicRoutes(workId, routing)) {
    const place = rulePlace(rule, names);
    if (place && !places.includes(place)) places.push(place);
  }
  return places.join(" · ");
}

/** A track cover can override its stage painting while retaining the stage’s hue and glyph. */
function songArt(stage: ReturnType<typeof songStage>, cover: string | undefined): MusicCoverView {
  const base = stage ? stageCover(stage) : null;
  if (cover === undefined || !hasCoverPainting(cover)) return base;
  return { hues: base?.hues ?? [], glyph: base?.glyph ?? "♪", art: [cover] };
}

/** Every song in the library, in catalog order; `preview` and `playing` mark what sounds now. */
export function buildMusicSongViews(
  library: MusicLibrary,
  now: Readonly<{ preview?: string | null; playing?: string; bossName?: (id: string) => string }> = {},
): MusicSongView[] {
  const { found } = musicListener(library);
  return library.songs.map((song, index) => {
    const stage = songStage(song.id, library.routing, undefined, song.stage);
    if (!found(song.id)) {
      return {
        id: song.id,
        number: index + 1,
        title: "",
        where: "",
        art: null,
        ...(stage === null ? {} : { stageId: stage.id }),
        seconds: null,
        previewing: false,
        playing: false,
        unlockHint:
          song.unlock.type === "unreadable"
            ? "Unlock requirement unavailable"
            : conditionText(song.unlock, CONDITION_NAMES),
      };
    }
    return {
      id: song.id,
      number: index + 1,
      title: song.title,
      where: musicWherePlays(song.id, library.routing, now.bossName),
      art: songArt(stage, song.cover),
      ...(stage === null ? {} : { stageId: stage.id }),
      seconds: song.seconds ?? null,
      previewing: song.id === now.preview,
      playing: song.id === now.playing,
    };
  });
}
