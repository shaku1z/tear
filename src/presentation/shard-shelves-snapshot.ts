/**
 * The SHARDS tab of the Shop as plain data: the loadout row, a strip per collection, then one shelf per
 * cosmetic slot that has items, the game's own look first, then each item with what the player can do with
 * it. Pure: the app passes the catalog, the saved state and the profile facts in; the renderer turns each
 * card and loadout into one control.
 */
import { activeLoadout, LOADOUT_IDS, loadoutSummaries } from "../domain/cosmetic-loadouts";
import {
  collectionProgress,
  itemStatus,
  loadoutOf,
  priceOf,
  shardBalance,
  shardsEarned,
  type CollectionProgress,
  type ItemStatus,
} from "../domain/cosmetics";
import type {
  CosmeticCatalog,
  CosmeticItem,
  CosmeticSlot,
  CosmeticState,
  Look,
  ParamSpec,
} from "../domain/cosmetic-types";
import {
  conditionMet,
  conditionText,
  type ConditionNames,
  type ProgressFacts,
  type UnlockCondition,
} from "../domain/unlock-condition";
import type {
  ShardCardView,
  ShardCollectionView,
  ShardShelfView,
  ShardSwatchView,
  ShardsView,
} from "./screens/shard-contracts";
import { TYPE_SCALE } from "./ui-tokens";
import { MUSIC_SHELF, ownedSongs, songItemId, songPrice } from "../domain/music-ownership";
import { soundtrackSource } from "./music-soundtrack-pages";
import type { MusicSongView } from "./screens/contracts";

/**
 * Shelf geometry, shared by the renderer and the desktop scroll extent so they cannot disagree. A shelf is
 * its label row and then rows of cards; shelves stand `shelfGap` apart. The loadout row and each collection
 * strip are one `bar` tall with `gap` under it.
 */
export const SHARD_SHELF = Object.freeze({
  head: 34,
  gap: 16,
  shelfGap: 22,
  bar: 36,
  columns: Object.freeze({ desktop: 6, phone: 2 }),
});

/** Card parts, from the card's top-left corner: padding, the preview's height, the button, note lines. */
export const SHARD_CARD = Object.freeze({ pad: 12, swatch: 76, button: 36, noteLines: 2 });

export interface ShardCardLayout {
  /** Baselines of the name, the tier tag and the first note line, from the card's top. */
  readonly nameY: number;
  readonly tierY: number;
  readonly noteY: number;
  /** Baseline-to-baseline distance of the note's lines. */
  readonly noteLine: number;
  readonly button: number;
  readonly height: number;
}

/** Baseline-to-baseline distance for card text at `size` (the compact page's rule). */
const cardLine = (size: number): number => Math.round(size * 1.25);

/**
 * Where a card's text rows sit for the given type sizes, and the card height that holds them. Touch density
 * raises the type, so the rows follow the sizes instead of fixed offsets. `minTarget` is the density's
 * smallest control; the button is never shorter.
 */
export function shardCardLayout(type: Readonly<{ body: number; micro: number }>, minTarget = 0): ShardCardLayout {
  const noteLine = cardLine(type.micro),
    button = Math.max(SHARD_CARD.button, minTarget);
  const nameY = SHARD_CARD.pad + SHARD_CARD.swatch + cardLine(type.body),
    tierY = nameY + noteLine,
    noteY = tierY + noteLine;
  const noteBottom = noteY + (SHARD_CARD.noteLines - 1) * noteLine;
  return Object.freeze({
    nameY,
    tierY,
    noteY,
    noteLine,
    button,
    height: noteBottom + SHARD_CARD.pad + button + SHARD_CARD.pad,
  });
}

/** Cards per row at a density. */
export const shelfColumns = (compact: boolean): number => SHARD_SHELF.columns[compact ? "phone" : "desktop"];

/** Height of every shelf laid out at `columns` cards a row, at the authored (desktop) type sizes by default. */
export function shardShelvesHeight(
  view: ShardsView,
  columns: number,
  cardHeight = shardCardLayout(TYPE_SCALE).height,
): number {
  const rows = view.shelves.map((shelf) => Math.ceil(shelf.cards.length / columns));
  // A row of cards is the card plus the gap under it (see the renderer's grid).
  const cards = rows.reduce((sum, count) => sum + count * (cardHeight + SHARD_SHELF.gap), 0);
  const shelves =
    view.shelves.length * SHARD_SHELF.head + cards + Math.max(0, view.shelves.length - 1) * SHARD_SHELF.shelfGap;
  return shardHeaderHeight(view) + shelves;
}

/** Height of what stands above the shelves: the loadout row, then the collection strips. */
export function shardHeaderHeight(view: ShardsView): number {
  const bar = SHARD_SHELF.bar + SHARD_SHELF.gap;
  const loadouts = SHARD_SHELF.head + bar + SHARD_SHELF.shelfGap;
  const collections =
    view.collections.length === 0 ? 0 : SHARD_SHELF.head + view.collections.length * bar + SHARD_SHELF.shelfGap;
  return loadouts + collections;
}

export interface ShardShelvesInput {
  readonly catalog: CosmeticCatalog;
  readonly state: CosmeticState;
  /** Shards earned over time (the profile's `shards`); the balance is derived from it. */
  readonly earned: number;
  readonly facts: ProgressFacts;
  readonly names: ConditionNames;
  /** Names of collections by id, for "complete the ... collection". */
  readonly collectionName: (id: string) => string;
  /** Held items to badge NEW (the app keeps the set for one visit to the tab). */
  readonly newItems: ReadonlySet<string>;
  /** The loadout whose DELETE waits for its confirming press, if any. */
  readonly deleteArmed: string | null;
  readonly preview?: Omit<NonNullable<ShardsView["preview"]>, "catalog" | "equipped">;
  /** Every song as the player sees it (`music-song-views.ts`); the found ones are sold on the MUSIC shelf. */
  readonly songs?: readonly MusicSongView[];
}

function songShelf(input: ShardShelvesInput, balance: number): ShardShelfView | null {
  const owned = ownedSongs(input.state),
    price = songPrice(input.catalog);
  // Only songs the player has found and can hear are sold (a song whose cue is missing has no length).
  const found = (input.songs ?? []).filter((song) => song.unlockHint === undefined && song.seconds !== null);
  if (found.length === 0 || !Number.isFinite(price)) return null;
  return {
    slot: MUSIC_SHELF,
    label: "MUSIC",
    hookReady: true,
    cards: found.flatMap((song): ShardCardView[] => {
      const id = songItemId(song.id);
      if (id === null) return [];
      const mine = owned.has(song.id);
      return [
        {
          id,
          slot: MUSIC_SHELF,
          label: song.title,
          tier: "SONG",
          state: mine ? "owned" : "available",
          ...(mine ? {} : { price }),
          affordable: !mine && balance >= price,
          note: song.where ? `Plays in ${song.where}.` : "",
          // A seen mark is kept for catalog items only, so a song would show NEW again after a merge.
          isNew: false,
          swatch: { colors: [...(song.art?.hues ?? [])] },
          song: {
            cover: song.art,
            previewing: song.previewing,
            preview: song.previewing ? { type: "music.stopPreview" } : { type: "music.preview", id: song.id },
            // Its page opens at the top, wherever MUSIC was left.
            use: { ...soundtrackSource(song.id), resetScroll: true },
          },
        },
      ];
    }),
  };
}

/** The colours and text a look is made of, read from the family's own parameter list: no per-family code. */
export function lookSwatch(look: Look, params: Readonly<Record<string, ParamSpec>>): ShardSwatchView {
  const colors: string[] = [];
  let text: string | undefined;
  for (const [key, spec] of Object.entries(params)) {
    const value = look[key];
    if (spec.type === "color" && typeof value === "string") colors.push(value);
    if (spec.type === "colors" && Array.isArray(value))
      colors.push(...value.filter((entry): entry is string => typeof entry === "string"));
    if (spec.type === "text" && typeof value === "string") text = value;
  }
  return text === undefined ? { colors } : { colors, text };
}

function acquireNote(item: CosmeticItem, input: ShardShelvesInput): string {
  const how = item.acquire.find((entry) => entry.how !== "shards");
  if (!how) return "";
  switch (how.how) {
    case "achievement":
      return `Unlock ${input.names.achievement(how.id)}`;
    case "boss":
      return `Defeat ${input.names.boss(how.id)}`;
    case "collection":
      return `Complete the ${input.collectionName(how.id)} collection`;
    default:
      return "Not available yet";
  }
}

function noteFor(item: CosmeticItem, status: ItemStatus, input: ShardShelvesInput): string {
  if (status !== "locked" && status !== "elsewhere") return "";
  const collection = input.catalog.collections.find((entry) => entry.id === item.collection);
  const needs = [collection?.unlock, item.unlock]
    .filter((condition): condition is UnlockCondition => condition !== undefined)
    .filter((condition) => !conditionMet(condition, input.facts))
    .map((condition) => conditionText(condition, input.names))
    .filter((text) => text !== "");
  return needs[0] ?? acquireNote(item, input);
}

function itemCard(
  item: CosmeticItem,
  slot: CosmeticSlot,
  input: ShardShelvesInput,
  balance: number,
  params: Readonly<Record<string, ParamSpec>>,
): ShardCardView {
  const status = itemStatus(input.catalog, input.state, item, input.facts);
  const price = priceOf(input.catalog, item);
  const forSale = item.acquire.some((entry) => entry.how === "shards") && !isHeld(status);
  return {
    id: item.id,
    slot: slot.id,
    label: item.name,
    tier: item.tier.toUpperCase(),
    state: status,
    ...(forSale ? { price } : {}),
    affordable: status === "available" && balance >= price,
    note: noteFor(item, status, input),
    isNew: isHeld(status) && input.newItems.has(item.id),
    swatch: lookSwatch(item.look, params),
    ...(item.collection === undefined ? {} : { collection: input.collectionName(item.collection) }),
  };
}

function collectionStrip(progress: CollectionProgress, input: ShardShelvesInput): ShardCollectionView {
  const { collection, reward } = progress;
  const locked = !progress.unlocked && !progress.complete;
  return {
    id: collection.id,
    name: collection.name,
    owned: progress.owned,
    total: progress.members.length,
    complete: progress.complete,
    ...(reward ? { reward: reward.name } : {}),
    note: locked ? conditionText(collection.unlock, input.names) : "",
  };
}

/** Whether the player holds the item. */
const isHeld = (status: ItemStatus): boolean => status === "owned" || status === "equipped";

export function buildShardShelves(input: ShardShelvesInput): ShardsView {
  const { catalog } = input;
  const balance = shardBalance(input.earned, input.state);
  const equipped = activeLoadout(input.state)?.slots ?? {};
  const shelves: ShardShelfView[] = [];
  for (const slot of catalog.slots) {
    const items = catalog.items.filter((item) => item.slot === slot.id);
    if (items.length === 0) continue;
    const params = catalog.families.find((family) => family.id === slot.family)?.params ?? {};
    const wearing = equipped[slot.id]?.id;
    const wearingOwned = wearing !== undefined && wearing !== null && input.state.owned[wearing] !== undefined;
    const defaultCard: ShardCardView = {
      id: null,
      slot: slot.id,
      label: "DEFAULT",
      tier: "",
      state: wearingOwned ? "owned" : "equipped",
      affordable: false,
      note: "",
      isNew: false,
      swatch: lookSwatch(slot.default, params),
    };
    shelves.push({
      slot: slot.id,
      label: slot.label,
      hookReady: slot.hook === "ready",
      cards: [defaultCard, ...items.map((item) => itemCard(item, slot, input, balance, params))],
    });
  }
  const music = songShelf(input, balance);
  if (music) shelves.push(music);
  const loadouts = loadoutSummaries(input.state);
  const active = loadouts.find((loadout) => loadout.active)?.id;
  return {
    balance,
    earned: shardsEarned(input.earned),
    shelves,
    ...(input.preview
      ? { preview: { ...input.preview, catalog: input.catalog, equipped: loadoutOf(input.catalog, input.state) } }
      : {}),
    loadouts,
    canAddLoadout: loadouts.length < LOADOUT_IDS.length,
    deleteArmed: active !== undefined && input.deleteArmed === active,
    collections: collectionProgress(catalog, input.state, input.facts).map((entry) => collectionStrip(entry, input)),
  };
}
