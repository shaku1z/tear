import type { ShopTab } from "../../presentation/shop-snapshot";
import type { ShopBrowseSelection } from "../../presentation/screens/contracts";

export interface LiveShopFeedbackSnapshot {
  /** The Shop page on show; it stays while the player goes elsewhere and comes back. */
  readonly tab: ShopTab;
  readonly browse?: ShopBrowseSelection | undefined;
  readonly displayedCoins: number | null;
  readonly flash: Readonly<{ id: string; time: number }> | null;
}

export interface LiveShopFeedbackState {
  snapshot(): LiveShopFeedbackSnapshot;
  set(value: LiveShopFeedbackSnapshot): void;
}

/** Owns frame-presentation feedback from the live shop without coupling it to the host closure. */
export function createLiveShopFeedbackState(): LiveShopFeedbackState {
  let tab: ShopTab = "upgrades";
  let browse: ShopBrowseSelection | undefined;
  let displayedCoins: number | null = null;
  let flash: Readonly<{ id: string; time: number }> | null = null;
  return Object.freeze({
    snapshot: (): LiveShopFeedbackSnapshot =>
      Object.freeze({
        tab,
        displayedCoins,
        flash,
        ...(browse === undefined ? {} : { browse }),
      }),
    set: (value: LiveShopFeedbackSnapshot): void => {
      tab = value.tab;
      browse = value.browse;
      displayedCoins = value.displayedCoins;
      flash = value.flash;
    },
  });
}
