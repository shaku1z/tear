import {
  currencyEarned,
  currencyLedger,
  mergeCurrencyLedgers,
  type AcknowledgedStorage,
  type CompletionStatus,
} from "../../domain/reward-receipts";
import { asRecord } from "../../domain/records";
import type { SaveProblemReporter } from "../../domain/save-problems";
import { GameMath } from "../../domain/geometry";
/** The key the coins and upgrades are stored under. */
export const META_STORE_KEY = "tear_meta";
export const META_RANK_LIMITS = Object.freeze({
  tough: 8,
  sharp: 8,
  swift: 6,
  recovery: 6,
  headstart: 1,
  greed: 5,
  reach: 5,
  throwarm: 6,
  thickskin: 6,
  warding: 2,
  aircharge: 1,
  lifeline: 4,
  phoenix: 1,
  momentum: 5,
  aerialbracing: 5,
  slinggrip: 5,
  recallwindow: 4,
  hazardboots: 5,
  secondbreath: 4,
  reserve: 1,
  reroll: 3,
  expanded: 1,
} as const);
export interface MetaStorePort {
  readonly acknowledged?: AcknowledgedStorage;
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export interface MetaCloudPort {
  loggedIn(): boolean;
  push(): Promise<void>;
}

export interface ProgressionRandomPort {
  next(): number;
}

/** The part of one player's tuning their META ranks change (`PlayerTuning` in player-tuning.ts). */
export interface ProgressionTuning {
  readonly blade: {
    damageScale: number;
    maxDamage: number;
    aimRadius: number;
    length: number;
    maxReach: number;
    readonly throw: { damage: number; damageFromSpeed: number };
  };
  readonly player: { moveSpeed: number; dmgTakenMult: number };
  readonly dash: { cooldown: number };
}

export interface ProgressionPlayer {
  maxHp: number;
  hp: number;
  maxShield: number;
  shield: number;
  maxDashCharges: number;
  dashCharges: number;
  shopRevives: number;
  dashMomentumMult: number;
  airborneDmgMult: number;
  secondBreathDuration: number;
  hazardDmgMult: number;
}

export interface ProgressionBlade {
  throwCooldownMult: number;
  recallWindow: number;
}

export interface ProgressionMods {
  waveHeal: number;
  reservePick: boolean;
  draftRerolls: number;
  expandedDraft: boolean;
}

export interface ProgressionApplyContext {
  readonly player: ProgressionPlayer;
  readonly blade: ProgressionBlade;
  readonly mods: ProgressionMods;
  /** The owner's own tuning, which their ranks change. */
  readonly tuning: ProgressionTuning;
  readonly [key: string]: unknown;
}

export interface UpgradeDefinition {
  readonly unique?: boolean;
}

export type ShopCategory = "vit" | "blade" | "tempo" | "fortune";

export interface ShopItem<ApplyContext extends ProgressionApplyContext = ProgressionApplyContext> {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly summary: string;
  readonly maxLevel: number;
  readonly cat: ShopCategory;
  readonly glyph: string;
  readonly baseCost?: number;
  readonly costs?: readonly number[];
  now(level: number): string;
  apply(level: number, context: ApplyContext): void;
}

export interface MetaData {
  readonly [key: string]: unknown;
  lifetimeEarned: number;
  lifetimeSpent: number;
  buy: Record<string, number>;
  rewardReceipts?: unknown;
}

export interface MetaProgression<ApplyContext extends ProgressionApplyContext = ProgressionApplyContext> {
  data: MetaData;
  load(): MetaData;
  save(): void;
  grantReward(id: string, coins: number): Promise<CompletionStatus>;
  flushAcknowledged(): Promise<CompletionStatus>;
  coins(): number;
  level(id: string): number;
  addCoins(amount: number): void;
  cost(item: ShopItem<ApplyContext>): number;
  canBuy(item: ShopItem<ApplyContext>): boolean;
  buy(item: ShopItem<ApplyContext>): boolean;
  apply(context: ApplyContext): void;
  merge(remote: unknown): void;
}

export interface MetaProgressionDependencies<
  Upgrade extends UpgradeDefinition = UpgradeDefinition,
  ApplyContext extends ProgressionApplyContext = ProgressionApplyContext,
> {
  readonly store: MetaStorePort;
  readonly cloud: MetaCloudPort;
  readonly random: ProgressionRandomPort;
  readonly upgrades: readonly Upgrade[];
  readonly applyUpgrade: (upgrade: Upgrade, context: ApplyContext) => void;
  /** Told when the stored coins and upgrades cannot be read, so the player can be told. */
  readonly reportProblem?: SaveProblemReporter;
}

function amount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function migrateMetaData(value: unknown): MetaData {
  const source = asRecord(value) ?? {};
  const legacyCoins = source.lifetimeEarned === undefined ? amount(source.coins) : 0;
  const purchases: Record<string, number> = {};
  const rawPurchases = asRecord(source.buy);
  if (rawPurchases) {
    for (const [id, level] of Object.entries(rawPurchases)) purchases[id] = Math.floor(amount(level));
  }
  const extensions = { ...source };
  delete extensions.coins;
  return {
    ...extensions,
    lifetimeEarned: source.lifetimeEarned === undefined ? legacyCoins : amount(source.lifetimeEarned),
    lifetimeSpent: source.lifetimeEarned === undefined ? 0 : amount(source.lifetimeSpent),
    buy: purchases,
  };
}

export function mergeMetaData(local: MetaData, remote: unknown): MetaData {
  const incoming = migrateMetaData(remote),
    merged: MetaData = { ...incoming, ...local, buy: { ...local.buy } };
  merged.lifetimeEarned = Math.max(local.lifetimeEarned, incoming.lifetimeEarned);
  merged.lifetimeSpent = Math.max(local.lifetimeSpent, incoming.lifetimeSpent);
  for (const [id, level] of Object.entries(incoming.buy)) merged.buy[id] = Math.max(merged.buy[id] ?? 0, level);
  if (local.rewardReceipts !== undefined || incoming.rewardReceipts !== undefined) {
    const left = currencyLedger(local.rewardReceipts),
      right = currencyLedger(incoming.rewardReceipts);
    left.floor = Math.max(left.floor, local.lifetimeEarned);
    right.floor = Math.max(right.floor, incoming.lifetimeEarned);
    const ledger = mergeCurrencyLedgers(left, right);
    merged.rewardReceipts = ledger;
    merged.lifetimeEarned = currencyEarned(ledger);
  }
  return merged;
}

/** What the shop's effects reach: one world's configuration, its draft random stream and the upgrades. */
export type MetaShopDependencies<
  Upgrade extends UpgradeDefinition = UpgradeDefinition,
  ApplyContext extends ProgressionApplyContext = ProgressionApplyContext,
> = Pick<MetaProgressionDependencies<Upgrade, ApplyContext>, "random" | "upgrades" | "applyUpgrade">;

/**
 * The META shop over one world. The live game builds it over its configuration; a detached world builds
 * it over its own, so a run's ranks change the world that plays the run.
 */
export function createMetaShop<Upgrade extends UpgradeDefinition, ApplyContext extends ProgressionApplyContext>(
  dependencies: MetaShopDependencies<Upgrade, ApplyContext>,
): readonly ShopItem<ApplyContext>[] {
  const { random } = dependencies;
  return Object.freeze([
    {
      id: "tough",
      summary: "+12 starting HP",
      name: "Toughness",
      desc: "+12 starting max HP per level.",
      baseCost: 325,
      maxLevel: META_RANK_LIMITS.tough,
      cat: "vit",
      glyph: "❤",
      now: (level) => `+${String(12 * level)} HP`,
      apply: (level, { player }) => {
        player.maxHp += 12 * level;
        player.hp = player.maxHp;
      },
    },
    {
      id: "sharp",
      summary: "+6% blade damage",
      name: "Sharpness",
      desc: "+6% blade damage and +5% blade damage cap per level.",
      baseCost: 375,
      maxLevel: META_RANK_LIMITS.sharp,
      cat: "blade",
      glyph: "⚔",
      now: (level) => `+${String(Math.round((GameMath.powInt(1.06, level) - 1) * 100))}% dmg`,
      apply: (level, { tuning }) => {
        tuning.blade.damageScale *= GameMath.powInt(1.06, level);
        tuning.blade.maxDamage = Math.round(tuning.blade.maxDamage * GameMath.powInt(1.05, level));
      },
    },
    {
      id: "swift",
      summary: "+4% move speed",
      name: "Swiftness",
      desc: "+4% move speed per level.",
      baseCost: 350,
      maxLevel: META_RANK_LIMITS.swift,
      cat: "tempo",
      glyph: "≫",
      now: (level) => `+${String(Math.round((GameMath.powInt(1.04, level) - 1) * 100))}% speed`,
      apply: (level, { tuning }) => {
        tuning.player.moveSpeed *= GameMath.powInt(1.04, level);
      },
    },
    {
      id: "recovery",
      summary: "−6% dash cooldown",
      name: "Conditioning",
      desc: "-6% dash cooldown per level.",
      baseCost: 375,
      maxLevel: META_RANK_LIMITS.recovery,
      cat: "tempo",
      glyph: "↯",
      now: (level) => `−${String(Math.round((1 - GameMath.powInt(0.94, level)) * 100))}% dash cd`,
      apply: (level, { tuning }) => {
        tuning.dash.cooldown *= GameMath.powInt(0.94, level);
      },
    },
    {
      id: "headstart",
      summary: "Free starting upgrade",
      name: "Head Start",
      desc: "Begin each run with a random upgrade.",
      baseCost: 3000,
      maxLevel: META_RANK_LIMITS.headstart,
      cat: "fortune",
      glyph: "✦",
      now: () => "1 free upgrade",
      apply: (_level, context) => {
        const pool = dependencies.upgrades.filter((upgrade) => !upgrade.unique);
        const upgrade = pool[Math.floor(random.next() * pool.length)];
        if (upgrade) dependencies.applyUpgrade(upgrade, context);
      },
    },
    {
      id: "greed",
      summary: "+8% score coins",
      name: "Coin Magnet",
      desc: "+8% score-derived coins per level.",
      baseCost: 650,
      maxLevel: META_RANK_LIMITS.greed,
      cat: "fortune",
      glyph: "◆",
      now: (level) => `+${String(8 * level)}% score coins`,
      apply: () => {
        return;
      },
    },
    {
      id: "reach",
      summary: "+ Blade reach & length",
      name: "Long Arm",
      desc: "+ blade reach & length per level.",
      baseCost: 425,
      maxLevel: META_RANK_LIMITS.reach,
      cat: "blade",
      glyph: "↔",
      now: (level) => `+${String(12 * level)} reach`,
      apply: (level, { tuning }) => {
        tuning.blade.aimRadius += 12 * level;
        tuning.blade.length += 6 * level;
        tuning.blade.maxReach += 12 * level;
      },
    },
    {
      id: "throwarm",
      summary: "+8% throw damage",
      name: "Throwing Arm",
      desc: "+8% thrown-blade damage per level.",
      baseCost: 400,
      maxLevel: META_RANK_LIMITS.throwarm,
      cat: "blade",
      glyph: "➹",
      now: (level) => `+${String(Math.round((GameMath.powInt(1.08, level) - 1) * 100))}% throw dmg`,
      apply: (level, { tuning }) => {
        tuning.blade.throw.damage *= GameMath.powInt(1.08, level);
        tuning.blade.throw.damageFromSpeed *= GameMath.powInt(1.08, level);
      },
    },
    {
      id: "thickskin",
      summary: "−4% damage taken",
      name: "Thick Skin",
      desc: "Take -4% damage per level.",
      baseCost: 475,
      maxLevel: META_RANK_LIMITS.thickskin,
      cat: "vit",
      glyph: "▣",
      now: (level) => `−${String(Math.round((1 - GameMath.powInt(0.96, level)) * 100))}% dmg taken`,
      apply: (level, { tuning }) => {
        tuning.player.dmgTakenMult *= GameMath.powInt(0.96, level);
      },
    },
    {
      id: "warding",
      summary: "+1 starting shield",
      name: "Warding",
      desc: "Begin each run with a one-hit shield per level.",
      baseCost: 1100,
      maxLevel: META_RANK_LIMITS.warding,
      cat: "fortune",
      glyph: "⬡",
      now: (level) => `${String(level)} shield${level > 1 ? "s" : ""}`,
      apply: (level, { player }) => {
        player.maxShield = Math.max(player.maxShield, level);
        player.shield = player.maxShield;
      },
    },
    {
      id: "aircharge",
      summary: "+1 mid-air dash",
      name: "Aether Step",
      desc: "Start with an extra mid-air dash charge.",
      baseCost: 3500,
      maxLevel: META_RANK_LIMITS.aircharge,
      cat: "tempo",
      glyph: "⇈",
      now: () => "+1 air dash",
      apply: (level, { player }) => {
        player.maxDashCharges += level;
        player.dashCharges = player.maxDashCharges;
      },
    },
    {
      id: "lifeline",
      summary: "+5 HP per wave",
      name: "Lifeline",
      desc: "Recover +5 HP on each wave clear per level.",
      baseCost: 550,
      maxLevel: META_RANK_LIMITS.lifeline,
      cat: "vit",
      glyph: "✚",
      now: (level) => `+${String(5 * level)} HP / wave`,
      apply: (level, { mods }) => {
        mods.waveHeal += 5 * level;
      },
    },
    {
      id: "phoenix",
      summary: "Revive with 35% HP",
      name: "Second Wind",
      desc: "Once per run, revive with 35% HP when you would fall.",
      baseCost: 6000,
      maxLevel: META_RANK_LIMITS.phoenix,
      cat: "vit",
      glyph: "❁",
      now: () => "1 revive",
      apply: (level, { player }) => {
        player.shopRevives += level;
      },
    },
    {
      id: "momentum",
      summary: "+6% dash momentum",
      name: "Momentum Transfer",
      desc: "Retain 6% more horizontal momentum after a dash per level.",
      baseCost: 450,
      maxLevel: META_RANK_LIMITS.momentum,
      cat: "tempo",
      glyph: "↠",
      now: (level) => `+${String(Math.round((GameMath.powInt(1.06, level) - 1) * 100))}% dash carry`,
      apply: (level, { player }) => {
        player.dashMomentumMult *= GameMath.powInt(1.06, level);
      },
    },
    {
      id: "aerialbracing",
      summary: "−3% airborne damage",
      name: "Aerial Bracing",
      desc: "Take 3% less damage while airborne per level.",
      baseCost: 500,
      maxLevel: META_RANK_LIMITS.aerialbracing,
      cat: "vit",
      glyph: "△",
      now: (level) => `−${String(Math.round((1 - GameMath.powInt(0.97, level)) * 100))}% air damage`,
      apply: (level, { player }) => {
        player.airborneDmgMult *= GameMath.powInt(0.97, level);
      },
    },
    {
      id: "slinggrip",
      summary: "−4% throw recovery",
      name: "Sling Grip",
      desc: "Thrown-blade release recovery is 4% shorter per level.",
      baseCost: 500,
      maxLevel: META_RANK_LIMITS.slinggrip,
      cat: "blade",
      glyph: "➶",
      now: (level) => `−${String(Math.round((1 - GameMath.powInt(0.96, level)) * 100))}% release recovery`,
      apply: (level, { blade }) => {
        blade.throwCooldownMult *= GameMath.powInt(0.96, level);
      },
    },
    {
      id: "recallwindow",
      summary: "Recall 0.10s sooner",
      name: "Recall Window",
      desc: "Recall a distant blade 0.10s earlier per level.",
      baseCost: 550,
      maxLevel: META_RANK_LIMITS.recallwindow,
      cat: "blade",
      glyph: "↶",
      now: (level) => `${(0.1 * level).toFixed(2)}s early recall`,
      apply: (level, { blade }) => {
        blade.recallWindow += 0.1 * level;
      },
    },
    {
      id: "hazardboots",
      summary: "−6% hazard damage",
      name: "Hazard Boots",
      desc: "Take 6% less floor and environmental hazard damage per level.",
      baseCost: 450,
      maxLevel: META_RANK_LIMITS.hazardboots,
      cat: "vit",
      glyph: "▱",
      now: (level) => `−${String(Math.round((1 - GameMath.powInt(0.94, level)) * 100))}% hazard damage`,
      apply: (level, { player }) => {
        player.hazardDmgMult *= GameMath.powInt(0.94, level);
      },
    },
    {
      id: "secondbreath",
      summary: "Heal at low HP",
      name: "Second Breath",
      desc: "Once per stage below 30% HP, regenerate 1.25% max HP/s for 4s per level.",
      baseCost: 750,
      maxLevel: META_RANK_LIMITS.secondbreath,
      cat: "vit",
      glyph: "♨",
      now: (level) => `${String(5 * level)}% HP over ${String(4 * level)}s`,
      apply: (level, { player }) => {
        player.secondBreathDuration = 4 * level;
      },
    },
    {
      id: "reserve",
      summary: "Save a draft card",
      name: "Reserve Pick",
      desc: "Reserve one unchosen card for your next normal draft.",
      baseCost: 6500,
      maxLevel: META_RANK_LIMITS.reserve,
      cat: "fortune",
      glyph: "▣",
      now: () => "1 reserved draft card",
      apply: (level, { mods }) => {
        mods.reservePick = level > 0;
      },
    },
    {
      id: "reroll",
      summary: "+1 draft reroll",
      name: "Reroll",
      desc: "Gain one normal-draft reroll charge per level, shared across the run.",
      costs: [3000, 5500, 9000],
      maxLevel: META_RANK_LIMITS.reroll,
      cat: "fortune",
      glyph: "⟳",
      now: (level) => `${String(level)} reroll${level === 1 ? "" : "s"} / run`,
      apply: (level, { mods }) => {
        mods.draftRerolls += level;
      },
    },
    {
      id: "expanded",
      summary: "Four draft choices",
      name: "Expanded Draft",
      desc: "Normal drafts offer four cards instead of three.",
      baseCost: 10000,
      maxLevel: META_RANK_LIMITS.expanded,
      cat: "fortune",
      glyph: "▥",
      now: () => "4-card normal drafts",
      apply: (level, { mods }) => {
        mods.expandedDraft = level > 0;
      },
    },
  ]);
}

/** Applies META ranks in shop order: the one way a run's meta upgrades reach its world. */
export function applyMetaRanks<ApplyContext extends ProgressionApplyContext>(
  shop: readonly ShopItem<ApplyContext>[],
  ranks: Readonly<Record<string, number>>,
  context: ApplyContext,
): void {
  for (const item of shop) {
    const level = ranks[item.id] ?? 0;
    if (level > 0) item.apply(level, context);
  }
}
export function createMetaProgression<Upgrade extends UpgradeDefinition, ApplyContext extends ProgressionApplyContext>(
  dependencies: MetaProgressionDependencies<Upgrade, ApplyContext>,
): Readonly<{ META: MetaProgression<ApplyContext>; SHOP: readonly ShopItem<ApplyContext>[] }> {
  const shop = createMetaShop<Upgrade, ApplyContext>(dependencies);

  function assertProgressionContext(context: ApplyContext | null | undefined): asserts context is ApplyContext {
    const candidate = context as Partial<ApplyContext>;
    if (context === undefined || context === null) {
      throw new TypeError("Meta progression context is required");
    }
    if (candidate.player === undefined) {
      throw new TypeError("Meta progression context missing player");
    }
    if (candidate.blade === undefined) {
      throw new TypeError("Meta progression context missing blade");
    }
    if (candidate.mods === undefined) {
      throw new TypeError("Meta progression context missing mods");
    }
  }
  const commit = async (
    change: (candidate: MetaData) => void = () => undefined,
    newReceipt: () => boolean = () => false,
  ): Promise<CompletionStatus> => {
    if (!dependencies.store.acknowledged) return "unavailable";
    const result = await dependencies.store.acknowledged.update(META_STORE_KEY, (text) => {
      const candidate = mergeMetaData(structuredClone(meta.data), text === null ? {} : (JSON.parse(text) as unknown));
      change(candidate);
      return JSON.stringify(candidate);
    });
    if (result.status !== "committed") return result.status;
    const committed = migrateMetaData(JSON.parse(result.value) as unknown);
    if (newReceipt() && meta.data.rewardReceipts === undefined)
      meta.data.rewardReceipts = currencyLedger(undefined, meta.data.lifetimeEarned);
    meta.data = mergeMetaData(meta.data, committed);
    return "committed";
  };
  const meta: MetaProgression<ApplyContext> = {
    data: migrateMetaData({}),
    load() {
      let parsed: unknown;
      try {
        parsed = JSON.parse(dependencies.store.get(META_STORE_KEY) ?? "{}");
      } catch {
        parsed = {};
        dependencies.reportProblem?.("meta-unreadable");
      }
      const migrated = migrateMetaData(parsed);
      this.data = migrated;
      const source = asRecord(parsed);
      if (source?.coins !== undefined && source.lifetimeEarned === undefined) this.save();
      return this.data;
    },
    save() {
      if (dependencies.store.acknowledged) {
        void commit();
        return;
      }
      try {
        dependencies.store.set(META_STORE_KEY, JSON.stringify(this.data));
      } catch {
        /* offline memory remains playable */
      }
    },
    flushAcknowledged: () => commit(),
    async grantReward(id, coins) {
      if (!/^achievement:[a-z0-9_]+$/u.test(id) || !Number.isSafeInteger(coins) || coins < 0) return "unknown";
      let already = false;
      const receiptExists = (): boolean => already;
      const status = await commit(
        (candidate) => {
          const ledger = currencyLedger(candidate.rewardReceipts, candidate.lifetimeEarned);
          if (ledger.receipts[id] !== undefined && ledger.receipts[id] !== coins)
            throw new Error("Conflicting reward receipt");
          already = ledger.receipts[id] !== undefined;
          if (!already)
            ledger.baseline =
              currencyEarned(ledger) - Object.values(ledger.receipts).reduce((sum, value) => sum + value, 0);
          ledger.receipts[id] = coins;
          candidate.rewardReceipts = ledger;
          candidate.lifetimeEarned = currencyEarned(ledger);
        },
        () => !already,
      );
      return status === "committed" && receiptExists() ? "already" : status;
    },
    coins() {
      return Math.max(0, this.data.lifetimeEarned - this.data.lifetimeSpent);
    },
    level(id) {
      return this.data.buy[id] ?? 0;
    },
    addCoins(value) {
      const added = amount(value);
      this.data.lifetimeEarned += added;
      if (this.data.rewardReceipts !== undefined) {
        try {
          const ledger = currencyLedger(this.data.rewardReceipts);
          ledger.baseline =
            currencyEarned(ledger) - Object.values(ledger.receipts).reduce((sum, coins) => sum + coins, 0) + added;
          this.data.rewardReceipts = ledger;
        } catch {
          /* unsupported ledger remains intact */
        }
      }
      this.save();
    },
    cost(item) {
      const level = this.level(item.id);
      if (item.costs) return item.costs[Math.min(level, item.costs.length - 1)] ?? 0;
      const base = item.baseCost ?? 0;
      return Math.round((base * (1 + 0.28 * level + 0.09 * level * level)) / 25) * 25;
    },
    canBuy(item) {
      return this.level(item.id) < item.maxLevel && this.coins() >= this.cost(item);
    },
    buy(item) {
      if (!this.canBuy(item)) return false;
      this.data.lifetimeSpent += this.cost(item);
      this.data.buy[item.id] = this.level(item.id) + 1;
      this.save();
      if (dependencies.cloud.loggedIn()) void dependencies.cloud.push();
      return true;
    },
    apply(context) {
      assertProgressionContext(context);
      applyMetaRanks(shop, this.data.buy, context);
    },
    merge(remote) {
      this.data = mergeMetaData(this.data, remote);
    },
  };

  return Object.freeze({ META: meta, SHOP: shop });
}
