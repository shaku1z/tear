import { modeAllowsCoop } from "../../gameplay/run/mode-catalog";
import { BOSS_TEST_ROSTER } from "../../gameplay/run/content-director";
import { buildSetupSnapshot } from "../../presentation/menu-setup-snapshots";
import { firstRunProfileFacts, isFirstRunProfile } from "../../gameplay/progression/first-run-guidance";
import { hasOwnKey, ownValue } from "../../domain/records";
import { CONDITION_NAMES } from "../../gameplay/progression/condition-names";
import { COSMETIC_CATALOG } from "../../gameplay/progression/cosmetic-catalog";
import { buildShardShelves } from "../../presentation/shard-shelves-snapshot";
import { buildShopSnapshot, SHOP_TABS } from "../../presentation/shop-snapshot";
import type { MenuScreenServices, MenuScreenState } from "../screens/menu-screen-adapters";
import { createArmedConfirm } from "../interface/armed-confirm";
import {
  deleteLoadout,
  loadoutIdentity,
  loadoutPlace,
  loadoutSummaries,
  MIN_LOADOUT_NAME,
  renameLoadout,
} from "../../domain/cosmetic-loadouts";
import {
  MAX_LOADOUT_NAME,
  type CosmeticCatalog,
  type CosmeticChange,
  type CosmeticState,
} from "../../domain/cosmetic-types";
import type { NameTarget } from "../../domain/display-names";
import type { ShopScreenView } from "../../presentation/screens/contracts";
import type { createShopCombatPreview } from "./shop-combat-preview";
import { getMusicLibrary } from "../../audio/music/library";
import { getMusicPreview } from "../../audio/music/preview";
import { refreshMusicSource, songPlayable } from "../../audio/music/music-source";
import { songWorkId } from "../../domain/music-ownership";
import { buildMusicSongViews } from "../../presentation/music-song-views";

const collectionName = (id: string): string =>
  COSMETIC_CATALOG.collections.find((entry) => entry.id === id)?.name ?? id;

export function createLiveSetupShopRenderers(state: MenuScreenState, services: MenuScreenServices) {
  const { dependencies: d, renderers } = services;
  let previewStartedAt = 0;
  let combatPreview: ReturnType<typeof createShopCombatPreview> | undefined;
  let previewLoading: Promise<void> | undefined;
  const upgradeFilters = new Map<string, { item: string | null; scroll: number }>();
  let recallUpgradeFilter = false;
  /** Items that were new when the SHARDS tab opened: they keep their NEW badge for this visit only. */
  let freshItems: ReadonlySet<string> = new Set();
  /** DELETE's question; any other change to the cosmetics, a tab change or leaving the Shop withdraws it. */
  const deleteConfirm = createArmedConfirm(() => performance.now());
  /** DELETE asks about a loadout, not a place: a merge that moves another loadout there withdraws the question. */
  const loadoutAt = (id: string): string => {
    const loadout = ownValue(d.PROFILE.cosmetics().loadouts, id);
    return loadout ? loadoutIdentity(id, loadout) : id;
  };
  /**
   * A change to the loadout `identity` names, made where it sits when the change commits, so a merge or delete
   * that moves loadouts in the meantime cannot point it at another. Nothing changes once it is gone.
   */
  const toLoadout =
    (identity: string, change: (cosmetics: CosmeticState, id: string, now: number) => CosmeticState | null) =>
    (_catalog: CosmeticCatalog, cosmetics: CosmeticState, now: number): CosmeticState | null => {
      const id = loadoutPlace(cosmetics, identity);
      return id === undefined ? null : change(cosmetics, id, now);
    };
  const changeCosmetics = (change: CosmeticChange): void => {
    deleteConfirm.cancel();
    void d.PROFILE.changeCosmetics(change).then((result) => {
      if (result === "committed") d.SFX.ui();
    });
  };
  const shards = () => {
    const signedIn = d.Cloud.loggedIn();
    const library = getMusicLibrary();
    return buildShardShelves({
      catalog: COSMETIC_CATALOG,
      state: d.PROFILE.cosmetics(),
      earned: d.PROFILE.shards(),
      facts: d.PROFILE.facts(),
      names: CONDITION_NAMES,
      collectionName,
      newItems: freshItems,
      ...(!d.UI.density.touch
        ? {
            preview: {
              name: d.PROFILE.username() || (signedIn ? d.Cloud.displayName() : "GUEST"),
              signedIn,
              lowGraphics: d.GFX.low,
            },
          }
        : {}),
      ...(library ? { songs: buildMusicSongViews(library, { preview: getMusicPreview() }) } : {}),
      deleteArmed:
        loadoutSummaries(d.PROFILE.cosmetics()).find((loadout) => deleteConfirm.view(loadoutAt(loadout.id)).armed)
          ?.id ?? null,
    });
  };
  const preparePreview = (view: ShopScreenView): ShopScreenView => {
    const { shards: shelf, browser } = view;
    if (!shelf?.preview || !browser) return view;
    if (!combatPreview) {
      previewLoading ??= import("./shop-combat-preview")
        .then(({ createShopCombatPreview: create }) => {
          combatPreview = create(d);
        })
        .catch((error: unknown) => {
          console.warn("Shards combat preview could not load", error);
        });
      return view;
    }
    combatPreview.prepare(shelf, browser.selection, Math.max(0, state.time() - previewStartedAt));
    return { ...view, shards: { ...shelf, preview: { ...shelf.preview, combat: combatPreview.draw } } };
  };
  /** Grants anything already earned, then badges and marks as seen what the player holds but has not seen. */
  const openShards = async (): Promise<void> => {
    await d.PROFILE.claimCosmeticGrants();
    const cosmetics = d.PROFILE.cosmetics();
    const unseen = Object.keys(cosmetics.owned).filter((id) => !hasOwnKey(cosmetics.seen, id));
    freshItems = new Set(unseen);
    if (unseen.length > 0) await d.PROFILE.markCosmeticsSeen(unseen);
  };
  return Object.freeze({
    renderSetup(): void {
      const selected = state.selection();
      const bounties =
        selected.mode === "bossonly"
          ? undefined
          : d.DAILY.today().map((challenge) => {
              const done = d.DAILY.isDone(challenge),
                progress = d.DAILY.progress(challenge);
              return {
                label: challenge.txt(challenge.goal),
                detail: done
                  ? "✓ DONE"
                  : `${String(progress)}/${String(challenge.goal)} · +${String(challenge.shards)}⬡`,
                done,
              };
            });
      renderers.setup(
        buildSetupSnapshot({
          selectedMode: selected.mode,
          selectedDifficulty: selected.difficulty,
          tutorialDone: d.PROFILE.stat("tutorialDone"),
          firstRun: isFirstRunProfile(firstRunProfileFacts(d.PROFILE)),
          // The Square/X shortcut glyph only means something while a controller owns input.
          selectedWeapon: selected.weapon,
          selectedBoss: selected.boss,
          startGlyph: d.Input.mode === "gamepad" ? d.PAD.glyph(2) : "",
          modes: d.CONFIG.modes,
          difficulties: d.CONFIG.difficulties,
          weapons: d.WEAPONS,
          bosses: BOSS_TEST_ROSTER,
          ...(bounties === undefined ? {} : { bounties }),
          ...(modeAllowsCoop(selected.mode)
            ? {
                coop: { joined: d.COOP_SEATS.joined().length, joining: d.COOP_SEATS.joining() },
              }
            : {}),
          surfaces: d.surfaces,
          best: services.getBest(selected.mode, selected.difficulty),
          formatTime: services.formatTime,
        }),
      );
    },
    renderMultiplayer(): void {
      const selected = state.selection();
      const label = (list: readonly Readonly<{ id: string; label?: string; name?: string }>[], id: string) => {
        const found = list.find((entry) => entry.id === id);
        return (found?.label ?? found?.name ?? id).toUpperCase();
      };
      const room = services.onlineRoom?.();
      renderers.multiplayer({
        id: "multiplayer",
        mode: "ENDLESS",
        runSummary: [
          "ENDLESS",
          label(d.CONFIG.difficulties, selected.difficulty),
          label(d.WEAPONS, selected.weapon),
        ].join(" · "),
        local: { joined: d.COOP_SEATS.joined().length, joining: d.COOP_SEATS.joining() },
        ...(room === undefined ? {} : { online: room }),
      });
    },
    renderShop(): void {
      const current = state.shop(),
        realCoins = d.META.coins();
      const result = buildShopSnapshot({
        tab: current.tab,
        ...(!d.UI.density.touch
          ? {
              desktopBrowser: {
                selection: current.browse,
                width: services.width,
                buttonHeight: d.UI.t.metric.btnH,
                ...(recallUpgradeFilter
                  ? { recall: upgradeFilters.get(current.browse?.category ?? "all") ?? { item: null, scroll: 0 } }
                  : {}),
              },
            }
          : {}),
        ...(current.tab === "shards" ? { shards: shards() } : {}),
        items: d.SHOP,
        realCoins,
        displayedCoins: current.displayedCoins,
        shopBuys: d.PROFILE.stat("shopBuys"),
        lifetimeSpent: d.META.data.lifetimeSpent,
        lifetimeEarned: d.META.data.lifetimeEarned || 0,
        height: services.height,
        scroll: state.scroll(),
        now: state.time(),
        ...(current.flash ? { flash: current.flash } : {}),
        level: (id) => d.META.level(id),
        cost: (item) => {
          const source = d.SHOP.find((entry) => entry.id === item.id);
          return source ? d.META.cost(source) : 0;
        },
        canBuy: (item) => {
          const source = d.SHOP.find((entry) => entry.id === item.id);
          return !!source && d.META.canBuy(source);
        },
      });
      recallUpgradeFilter = false;
      state.setShop({
        ...current,
        displayedCoins: result.displayedCoins,
        ...(result.view.browser ? { browse: result.view.browser.selection } : {}),
      });
      // A phone composition (compact density) measures and clamps its own scroll extent.
      if (!d.UI.density.compact) state.setScroll(result.scroll);
      renderers.shop(preparePreview(result.view));
    },
    buyShopItem(id: string): void {
      const item = d.SHOP.find((entry) => entry.id === id);
      if (!item || !d.META.buy(item)) return;
      d.SFX.ui();
      state.setShop({ ...state.shop(), flash: { id: item.id, time: state.time() } });
      d.shopPurchaseProgressPersistence.recordPurchase();
      services.checkAchievements();
    },
    selectShopTab(id: string): void {
      const tab = SHOP_TABS.find(([entry]) => entry === id)?.[0];
      if (tab === undefined || tab === state.shop().tab) return;
      d.SFX.ui();
      deleteConfirm.cancel();
      previewStartedAt = state.time();
      const current = state.shop();
      if (current.tab === "upgrades" && current.browse)
        upgradeFilters.set(current.browse.category, { item: current.browse.item, scroll: state.scroll() });
      recallUpgradeFilter = tab === "upgrades";
      state.setShop({ ...state.shop(), tab, browse: undefined });
      state.setScroll(0);
      if (tab === "shards") void openShards();
      else combatPreview?.clear();
    },
    selectShopCategory(id: string): void {
      const current = state.shop();
      if (current.browse?.category === id) return;
      deleteConfirm.cancel();
      previewStartedAt = state.time();
      const upgrading = current.tab === "upgrades";
      if (upgrading && current.browse)
        upgradeFilters.set(current.browse.category, { item: current.browse.item, scroll: state.scroll() });
      recallUpgradeFilter = upgrading;
      state.setShop({ ...current, browse: { category: id, item: upgrading ? (current.browse?.item ?? null) : null } });
      state.setScroll(0);
      d.SFX.ui();
    },
    inspectShopItem(id: string | null): void {
      const current = state.shop();
      if (!current.browse || current.browse.item === id) return;
      deleteConfirm.cancel();
      previewStartedAt = state.time();
      state.setShop({ ...current, browse: { ...current.browse, item: id } });
      d.SFX.ui();
    },
    openShopAt(target: string): void {
      const [tab, category, item] = target.split(":");
      if (tab !== "shards" || category === undefined) return;
      if (state.shop().tab !== "shards") void openShards();
      deleteConfirm.cancel();
      previewStartedAt = state.time();
      state.setShop({ ...state.shop(), tab: "shards", browse: { category, item: item ?? null } });
      state.setScroll(0);
    },
    buyCosmetic(id: string): void {
      const workId = songWorkId(id);
      if (workId !== null) {
        // A song is sold once, and only one the player has found that can play: asked again at commit.
        const library = getMusicLibrary();
        if (!library) return;
        void d.PROFILE.buySong(workId, (facts) => songPlayable(library, workId, facts)).then((result) => {
          if (result !== "committed") return;
          d.SFX.ui();
          refreshMusicSource();
        });
        return;
      }
      void d.PROFILE.buyCosmetic(id).then(async (result) => {
        if (result !== "committed") return;
        d.SFX.ui();
        await d.PROFILE.markCosmeticsSeen([id]);
      });
    },
    changeCosmetics,
    leaveShop(): void {
      deleteConfirm.cancel();
      combatPreview?.clear();
    },
    pressDeleteLoadout(id: string): void {
      const identity = loadoutAt(id);
      if (deleteConfirm.press(identity)) changeCosmetics(toLoadout(identity, deleteLoadout));
      else d.SFX.ui();
    },
    loadoutNameTarget(id: string): NameTarget | null {
      const loadout = loadoutSummaries(d.PROFILE.cosmetics()).find((entry) => entry.id === id);
      if (!loadout) return null;
      const identity = loadoutAt(id);
      return {
        subject: "loadout",
        initial: loadout.name,
        minLength: MIN_LOADOUT_NAME,
        maxLength: MAX_LOADOUT_NAME,
        commit: (name) => {
          changeCosmetics(toLoadout(identity, (cosmetics, at, now) => renameLoadout(cosmetics, at, name, now)));
        },
      };
    },
  });
}
