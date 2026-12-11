import { calculateCoinAward } from "./coin-awards";

export interface EconomyRunState {
  readonly race?: unknown;
  readonly wave: number;
  readonly diff: string;
  readonly coinMod: number;
}

export interface EconomyMetaPort {
  addCoins(amount: number): void;
  coins(): number;
  level(id: string): number;
}

export interface LiveEconomyRuntimeOptions<TShop> {
  readonly run: () => EconomyRunState;
  /** The earning player's own upgrades (Fortune and Bounty Hunter). */
  readonly playerMods: () => Readonly<{ owned?: Readonly<Record<string, number>> }>;
  readonly remoteCoinMultiplier: () => number;
  readonly coinMagnetLevel?: () => number;
  readonly meta: EconomyMetaPort;
  readonly shop: readonly TShop[];
  readonly shopId: (item: TShop) => string;
  readonly achievementTracking: () => boolean;
  readonly addProfileStat: (stat: "coinsEarned", amount: number) => void;
}

export interface LiveEconomyRuntimeApi {
  readonly awardCoins: (score: number) => number;
  readonly telemetry: (earned: number) => Readonly<Record<string, number>>;
}

export function createLiveEconomyRuntime<TShop>(options: LiveEconomyRuntimeOptions<TShop>): LiveEconomyRuntimeApi {
  const coinMagnetLevel = options.coinMagnetLevel ?? (() => options.meta.level("greed"));
  const fortune = (): number => options.playerMods().owned?.fortune ?? 0;
  return Object.freeze({
    awardCoins: (score: number) => {
      const run = options.run();
      if (run.race !== undefined) return 0;
      const { earned } = calculateCoinAward({
        score,
        wave: run.wave || 0,
        difficultyId: run.diff,
        baseDifficultyMultiplier: run.coinMod || 1,
        remoteMultiplier: options.remoteCoinMultiplier(),
        coinMagnetLevel: coinMagnetLevel(),
        fortuneLevel: fortune(),
      });
      options.meta.addCoins(earned);
      if (options.achievementTracking()) options.addProfileStat("coinsEarned", earned);
      return earned;
    },
    telemetry: (earned: number) => ({
      earned,
      wallet: options.meta.coins(),
      coinMagnet: coinMagnetLevel(),
      fortune: fortune(),
      bounty: options.playerMods().owned?.bounty ?? 0,
      shopRanks: options.shop.reduce((count, item) => count + options.meta.level(options.shopId(item)), 0),
    }),
  });
}
