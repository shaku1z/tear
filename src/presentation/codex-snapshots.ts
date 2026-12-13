import type { CardView, CodexAbilityView, CodexScreenView } from "./screens/contracts";
import type { UpgradeCategoryPresentation, UpgradePresentationSource } from "./run-screen-snapshots";
import { publishedBestiaryEntries, type BestiaryEntry } from "./bestiary-catalog";
import { promptLabel, type PromptAction } from "../domain/prompt-vocabulary";

/** The keyboard and mouse rows of the controls guide, worded by the prompt vocabulary. */
const KEYBOARD_GUIDE: readonly Readonly<{ action: PromptAction; description: string }>[] = [
  { action: "move", description: "move" },
  { action: "jump", description: "jump" },
  { action: "move-down", description: "hold — drop through platforms" },
  { action: "dash", description: "dash · aim 8-way with WASD · i-frames" },
  { action: "swing", description: "the blade — clean CUTS beat pokes" },
  { action: "throw", description: "throw / recall inside the dashed ring" },
  { action: "tether", description: "hold — draw the tether in" },
  { action: "pause", description: "pause · Escape also releases the mouse" },
  { action: "fullscreen", description: "fullscreen" },
];

/** Desktop Codex browser. Scroll and drawing share the same whole-row geometry. */
/** The Codex browse grid on the sheet: two columns of cards, six rows in view. Renderer and scroll bounds share it. */
export const CODEX_BROWSER_GRID = { columns: 2, rows: 6, cardHeight: 92, rowGap: 10 } as const;

export const ABILITY_CATEGORY_ORDER = Object.freeze([
  "offense",
  "throw",
  "parry",
  "mobility",
  "resilience",
  "utility",
] as const);
export const CODEX_TABS = Object.freeze([
  ["abilities", "ABILITIES"],
  ["bestiary", "BESTIARY"],
  ["story", "STORY"],
  ["guide", "GUIDE"],
] as const);

/** Story entries on desktop: a fixed pitch, and how many show at once. Renderer and scroll bounds share these. */
export const STORY_ENTRY_PITCH = 92,
  STORY_ROWS = 6;

/** One page of Adventure lore as the Codex's STORY tab lists it. */
export interface StoryEntry {
  /** Where it belongs: the prologue, or a chapter's numeral and title. */
  readonly chapter: string;
  readonly label: string;
  readonly text: string;
  readonly color: string;
}

/** What a stage gives the story: its chapter's pages, then the page its fallen boss leaves. */
export interface StoryStageSource {
  readonly accent: string;
  readonly chapter: Readonly<{
    number: string;
    title: string;
    pages: readonly Readonly<{ label: string; text: string }>[];
    bossOutro: Readonly<{ label: string; text: string }>;
  }>;
}

/**
 * The Adventure's lore in reading order: the prologue, then each chapter's pages and its boss's outro, then the
 * ending. Play shows only the chapter cards (`chapterBeat`) and the finale's epilogue card; the rest is read here.
 */
export function buildStoryEntries(
  prologue: readonly Readonly<{ label: string; text: string }>[],
  stages: readonly StoryStageSource[],
  prologueColor: string,
  ending: Readonly<{ label: string; text: string }>,
): readonly StoryEntry[] {
  const entry = (chapter: string, color: string) => (page: Readonly<{ label: string; text: string }>) =>
    Object.freeze({ chapter, label: page.label, text: page.text, color });
  return Object.freeze([
    ...prologue.map(entry("PROLOGUE", prologueColor)),
    ...stages.flatMap((stage) => {
      const chapter = entry(`CHAPTER ${stage.chapter.number}  ·  ${stage.chapter.title}`, stage.accent);
      return [...stage.chapter.pages.map(chapter), chapter(stage.chapter.bossOutro)];
    }),
    entry("EPILOGUE", prologueColor)(ending),
  ]);
}
export const SPECIAL_ABILITY_COLOR = "#e8a32e";

export function buildCodexScreenSnapshot(input: {
  readonly tab: string;
  readonly filter: string;
  readonly sort: string;
  readonly scroll: number;
  readonly tabs: readonly (readonly [string, string])[];
  readonly abilityCards: readonly CodexAbilityView[];
  readonly selectedEntry?: string | null;
  readonly revealSelection?: boolean;
  /** Each ability category: its id, label and (when it has one) its colour. */
  readonly abilityFilters: readonly (readonly [string, string, (string | undefined)?])[];
  readonly bestiaryCards: readonly CardView[];
  readonly bestiaryFilters: readonly CardView[];
  readonly bestiaryFilter: string;
  readonly guide?: NonNullable<CodexScreenView["guide"]>;
  readonly story?: readonly StoryEntry[];
}): Readonly<{ view: CodexScreenView; maximumScroll: number; scroll: number }> {
  const cards = input.tab === "abilities" ? input.abilityCards : input.tab === "bestiary" ? input.bestiaryCards : [];
  const filters =
    input.tab === "abilities"
      ? input.abilityFilters.map(([id, label, accent]) => ({
          id,
          label,
          selected: id === input.filter,
          ...(accent === undefined ? {} : { accent }),
        }))
      : input.tab === "bestiary"
        ? input.bestiaryFilters
        : undefined;
  const { columns, rows, cardHeight, rowGap } = CODEX_BROWSER_GRID;
  const pitch = cardHeight + rowGap;
  const selection = Math.max(
    0,
    cards.findIndex((card) => card.id === input.selectedEntry),
  );
  const ability = input.tab === "abilities" ? input.abilityCards[selection] : undefined;
  const creature = input.tab === "bestiary" ? input.bestiaryCards[selection] : undefined;
  const story = input.tab === "story" ? (input.story ?? []) : undefined;
  const maximumScroll = Math.max(
    0,
    story !== undefined
      ? (story.length - STORY_ROWS) * STORY_ENTRY_PITCH
      : (Math.ceil(cards.length / columns) - rows) * pitch,
  );
  const firstVisible = Math.round(input.scroll / pitch);
  const selectedRow = Math.floor(selection / columns);
  const reveal = cards.length > 0 && input.revealSelection === true;
  const requested = reveal
    ? Math.min(selectedRow, Math.max(firstVisible, selectedRow - rows + 1)) * pitch
    : input.scroll;
  const scroll = Math.max(0, Math.min(maximumScroll, requested));
  return Object.freeze({
    maximumScroll,
    scroll,
    view: Object.freeze({
      id: "codex",
      tab: input.tab,
      tabs: input.tabs.map(([id, label]) => ({ id, label, selected: id === input.tab })),
      cards,
      ...(ability === undefined ? {} : { ability }),
      ...(creature === undefined ? {} : { creature }),
      ...(filters === undefined ? {} : { filters }),
      filter: input.tab === "bestiary" ? input.bestiaryFilter : input.filter,
      sort: input.sort,
      ...(input.guide === undefined ? {} : { guide: input.guide }),
      ...(story === undefined ? {} : { story }),
      canScrollUp: scroll > 0,
      canScrollDown: scroll < maximumScroll,
    }),
  });
}

export function abilityBadge(
  upgrade: UpgradePresentationSource,
  uniqueColor: string,
  mutedColor: string,
): Readonly<{ label: string; color: string }> {
  if (upgrade.tiers !== undefined) return Object.freeze({ label: "✦ SPECIAL", color: SPECIAL_ABILITY_COLOR });
  if (upgrade.unique === true) return Object.freeze({ label: "★ UNIQUE", color: uniqueColor });
  return Object.freeze({ label: "STACKS", color: mutedColor });
}

export function buildCodexAbilityCards(input: {
  readonly upgrades: readonly UpgradePresentationSource[];
  readonly filter: string;
  readonly sort: string;
  readonly tierView?: Readonly<Record<string, number>> | undefined;
  readonly categories: Readonly<Record<string, UpgradeCategoryPresentation>>;
  readonly fallbackCategory: UpgradeCategoryPresentation;
  readonly uniqueColor: string;
  readonly mutedColor: string;
}): readonly CodexAbilityView[] {
  const rank = (upgrade: UpgradePresentationSource): number =>
    upgrade.tiers !== undefined ? 0 : upgrade.unique === true ? 1 : 2;
  return input.upgrades
    .filter((upgrade) => input.filter === "all" || (upgrade.cat || "utility") === input.filter)
    .sort((left, right) => {
      if (input.sort === "name") return left.name.localeCompare(right.name);
      if (input.sort === "type") return rank(left) - rank(right) || left.name.localeCompare(right.name);
      const leftCategory = ABILITY_CATEGORY_ORDER.indexOf(
        (left.cat || "utility") as (typeof ABILITY_CATEGORY_ORDER)[number],
      );
      const rightCategory = ABILITY_CATEGORY_ORDER.indexOf(
        (right.cat || "utility") as (typeof ABILITY_CATEGORY_ORDER)[number],
      );
      return leftCategory !== rightCategory ? leftCategory - rightCategory : rank(left) - rank(right);
    })
    .map((upgrade) => {
      const category = input.categories[upgrade.cat] ?? input.fallbackCategory;
      const badge = abilityBadge(upgrade, input.uniqueColor, input.mutedColor);
      const effects = [upgrade.desc, ...(upgrade.tiers?.map(({ desc }) => desc) ?? [])];
      const tierCount = effects.length;
      const tier = Math.min(input.tierView?.[upgrade.id] ?? 0, tierCount - 1);
      return Object.freeze({
        id: upgrade.id,
        label: upgrade.name,
        category: category.name,
        badge: badge.label,
        accent: category.color,
        tier,
        tierCount,
        description: effects[tier] ?? upgrade.desc,
        effects,
      });
    });
}

interface TrickPoints {
  readonly hit: number;
  readonly throwHit: number;
  readonly deflect: number;
  readonly launch: number;
  readonly slam: number;
  readonly updraft: number;
  readonly superslam: number;
  readonly parry: number;
}
interface TrickTier {
  readonly name?: string;
  readonly at: number;
  readonly mult: number;
}
export interface ControllerGuideLabels {
  readonly jump: string;
  readonly dash: string;
  readonly throw: string;
  readonly tether: string;
  readonly pause: string;
}
export function buildCodexGuide(
  points: TrickPoints,
  tiersSource: readonly TrickTier[],
  controller: ControllerGuideLabels,
  /** The platform can go fullscreen; otherwise the guide does not name the key. */
  fullscreen: boolean,
): NonNullable<CodexScreenView["guide"]> {
  const tricks = [
    ["/", "CUT", points.hit, "any clean blade hit"],
    ["➹", "THROW HIT", points.throwHit, "the thrown blade connects"],
    ["↩", "DEFLECT", points.deflect, "bat a shot away"],
    ["↑", "LAUNCH", points.launch, "fast UP swing pops them airborne"],
    ["⇂", "SLAM", points.slam, "airborne hit driving DOWN"],
    ["⇈", "UPDRAFT", points.updraft, "launch while rising"],
    ["⇊", "POWER SLAM", points.superslam, "slam during a fast descent"],
    ["✦", "PARRY", points.parry, "swing FAST through a shot — it homes back"],
  ] as const;
  const sorted = [...tricks]
    .sort((left, right) => left[2] - right[2])
    .map(([glyph, name, score, description]) => ({ glyph, name, points: score, description }));
  const tiers = tiersSource.filter((tier) => tier.name !== undefined),
    maximum = tiers.at(-1)?.at ?? 1;
  return Object.freeze({
    controls: KEYBOARD_GUIDE.filter((row) => fullscreen || row.action !== "fullscreen").map((row) => ({
      keys: [promptLabel(row.action, "keyboard") ?? ""],
      description: row.description,
    })),
    controller: [
      "left stick move · right stick swings the blade",
      `${controller.jump} jump · ${controller.dash} dash · ${controller.throw} throw · ${controller.tether} tether · ${controller.pause} pause`,
    ],
    tricks: sorted,
    ladder: tiers.map((tier) => ({ name: tier.name ?? "", multiplier: tier.mult, fraction: tier.at / maximum })),
    variety: "VARIETY: repeating the same trick earns fewer points — mix your attacks.",
  });
}

export interface BestiaryEntryDetail {
  readonly accent?: string;
  readonly stats?: readonly Readonly<{ label: string; value: string }>[];
  readonly felled?: Readonly<{ label: string; color: string }>;
  readonly affixes?: readonly Readonly<{ id: string; color: string }>[];
}

export function buildBestiaryView(
  filter: string,
  categoryColors: Readonly<Record<string, string>>,
  danger: string,
  accent: string,
  detail?: (entry: BestiaryEntry) => BestiaryEntryDetail | undefined,
): Readonly<{ filters: readonly CardView[]; cards: readonly CardView[] }> {
  const ids = [
    ["all", "ALL"],
    ["melee", "MELEE"],
    ["ranged", "RANGED"],
    ["air", "AIR"],
    ["support", "SUPPORT"],
    ["boss", "BOSS"],
  ] as const;
  return Object.freeze({
    filters: ids.map(([id, label]) => {
      const color = id === "boss" ? danger : categoryColors[id];
      return { id, label, selected: id === filter, ...(color === undefined ? {} : { accent: color }) };
    }),
    cards: publishedBestiaryEntries()
      .filter((entry) => filter === "all" || entry.category === filter)
      .map((entry) => {
        const rich = detail?.(entry);
        return {
          id: "bestiary:" + entry.id,
          label: entry.name,
          category: entry.role,
          badge: entry.boss ? "MULTI-PHASE" : entry.category.toUpperCase(),
          description: entry.desc,
          ...(entry.variants === undefined ? {} : { variants: entry.variants }),
          boss: entry.boss === true,
          previewId: "creature:" + entry.id,
          accent: rich?.accent ?? (entry.boss ? danger : (categoryColors[entry.category] ?? accent)),
          ...(rich?.stats === undefined ? {} : { stats: rich.stats }),
          ...(rich?.felled === undefined ? {} : { felled: rich.felled }),
          ...(rich?.affixes === undefined ? {} : { affixes: rich.affixes }),
        };
      }),
  });
}
