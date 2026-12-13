/**
 * Songs bought with Shards. A song the player owns is kept in the cosmetic ledger like any item they paid
 * for, under `song_<work id>` (the work id's hyphens as underscores: work ids never hold an underscore, so
 * the two convert both ways), so one record holds every Shards purchase and one balance pays for them.
 * Its price is the `song` row of the Shards price list (`tiers.json`).
 *
 * Owning a song lets a place have it as its own pick (alone or in a playlist given to a place). Listening,
 * the Radio, playlists, the default pick and the original soundtrack never need it.
 */
import { MAX_OWNED, SONG_ITEM_PREFIX, type CosmeticCatalog, type CosmeticState } from "./cosmetic-types";
import { shardBalance, type PurchaseResult } from "./cosmetics";
import { isMusicId } from "./identifiers";
import { hasOwnKey } from "./records";

/** The Shop's shelf of songs, on the SHARDS tab. */
export const MUSIC_SHELF = "music";
/** The Shards price list row every song sells at. */
export const SONG_TIER = "song";

/** `once-at-a-time` is kept as `song_once_at_a_time`; null for a value that is not a song id. */
export function songItemId(workId: string): string | null {
  return isMusicId(workId) ? `${SONG_ITEM_PREFIX}${workId.replaceAll("-", "_")}` : null;
}

/** The song a ledger id holds, or null for any other item. */
export function songWorkId(itemId: string): string | null {
  if (!itemId.startsWith(SONG_ITEM_PREFIX)) return null;
  const workId = itemId.slice(SONG_ITEM_PREFIX.length).replaceAll("_", "-");
  return isMusicId(workId) ? workId : null;
}

/** The songs the player owns, by work id. */
export function ownedSongs(state: CosmeticState): ReadonlySet<string> {
  return new Set(Object.keys(state.owned).flatMap((id) => songWorkId(id) ?? []));
}

/** What a song costs; Infinity when the price list has no song row (nothing is sold then). */
export const songPrice = (catalog: CosmeticCatalog): number =>
  catalog.tiers.find((tier) => tier.id === SONG_TIER)?.price ?? Number.POSITIVE_INFINITY;

/**
 * Buys one song. `playable` says the player has found it and it can play (its cue is published): a song
 * that cannot play is never sold. Owning it already refuses, so nothing is ever paid twice.
 */
export function purchaseSong(
  catalog: CosmeticCatalog,
  state: CosmeticState,
  workId: string,
  earned: number,
  playable: boolean,
): PurchaseResult {
  const id = songItemId(workId);
  const price = songPrice(catalog);
  if (id === null || !Number.isFinite(price)) return { ok: false, reason: "unknown" };
  if (hasOwnKey(state.owned, id)) return { ok: false, reason: "owned" };
  if (!playable) return { ok: false, reason: "locked" };
  if (Object.keys(state.owned).length >= MAX_OWNED) return { ok: false, reason: "full" };
  if (shardBalance(earned, state) < price) return { ok: false, reason: "insufficient" };
  return { ok: true, paid: price, state: { ...state, owned: { ...state.owned, [id]: price } } };
}
