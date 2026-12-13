import type {
  MusicPoolEntry,
  MusicRoutingContext,
  MusicRoutingManifest,
  MusicRoutingRule,
} from "./music-routing-types";

/** A biome as routing and the soundtrack key it: "The Verdant Sanctum" and "verdant" are "the-verdant-sanctum". */
export function normalizeBiome(value: string): string {
  const lower = value.trim().toLowerCase().replace(/\s+/gu, "-");
  const aliases: Readonly<Record<string, string>> = {
    grounds: "the-grounds",
    "the-grounds": "the-grounds",
    undercroft: "the-undercroft",
    "the-undercroft": "the-undercroft",
    crimson: "the-crimson-fields",
    "the-crimson-fields": "the-crimson-fields",
    pale: "the-pale-traverse",
    "pale-traverse": "the-pale-traverse",
    "the-pale-traverse": "the-pale-traverse",
    void: "the-voidspire",
    voidspire: "the-voidspire",
    "the-voidspire": "the-voidspire",
    tear: "the-tear",
    "the-tear": "the-tear",
  };
  return aliases[lower] ?? lower;
}

function matches(rule: MusicRoutingRule, context: MusicRoutingContext): boolean {
  const match = rule.match;
  if (match.scene !== undefined && match.scene !== context.scene) return false;
  if (match.biome !== undefined && normalizeBiome(match.biome) !== normalizeBiome(context.biomeId)) return false;
  if (match.bossId !== undefined && match.bossId !== context.bossId) return false;
  if (match.bossRequired === true && !context.bossId) return false;
  if (match.firstRun === true && context.firstRun !== true) return false;
  return true;
}

function specificity(rule: MusicRoutingRule): number {
  const match = rule.match;
  return (
    (match.scene === undefined ? 0 : 1) +
    (match.firstRun === true ? 4 : 0) +
    (match.biome === undefined ? 0 : 8) +
    (match.bossRequired ? 16 : 0) +
    (match.bossId === undefined ? 0 : 32)
  );
}

function choosePool(
  candidates: readonly MusicPoolEntry[],
  seed: number,
  isUnlocked: (workId: string) => boolean,
): string | null {
  const usable = candidates
    .filter((entry) => entry.weight > 0 && (entry.requiresUnlock !== true || isUnlocked(entry.workId)))
    .sort((a, b) => a.workId.localeCompare(b.workId));
  const total = usable.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return null;
  let roll = ((Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296) * total;
  for (const entry of usable) {
    roll -= entry.weight;
    if (roll <= 0) return entry.workId;
  }
  return usable.at(-1)?.workId ?? null;
}

/** Pure resolver: every caller gets the same result for the same context/seed. */
export function resolveMusicRoute(manifest: MusicRoutingManifest, context: MusicRoutingContext, seed = 1): string {
  let matchesForContext = manifest.rules.filter((rule) => matches(rule, context));
  // A boss or terminal moment with no dedicated route inherits its biome's
  // normal gameplay bed, exactly as the legacy map did.
  if (matchesForContext.length === 0 && context.scene !== "gameplay" && context.scene !== "menu") {
    matchesForContext = manifest.rules.filter((rule) => matches(rule, { ...context, scene: "gameplay" }));
  }
  if (matchesForContext.length === 0) {
    // A stage with no song of its own (today: The Pale Traverse) plays the default work.
    return manifest.defaultWorkId;
  }
  const maxSpecificity = Math.max(...matchesForContext.map(specificity));
  const scoped = matchesForContext.filter((rule) => specificity(rule) === maxSpecificity);
  const maxPriority = Math.max(...scoped.map((rule) => rule.priority ?? 0));
  const ranked = scoped.filter((rule) => (rule.priority ?? 0) === maxPriority).sort((a, b) => a.id.localeCompare(b.id));
  const primary = ranked.find((rule) => rule.selection.type === "primary");
  if (primary?.selection.type === "primary") return primary.selection.workId;
  const pool = ranked.flatMap((rule) => (rule.selection.type === "weighted-pool" ? rule.selection.entries : []));
  return choosePool(pool, seed, context.isUnlocked ?? (() => false)) ?? manifest.defaultWorkId;
}
