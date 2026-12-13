import { draftStreamOf } from "../../simulation/run-random";
import type { KeptReplay } from "../replay/live-replay-production";
import type { LiveReplayTapSeams } from "../replay/live-replay-tap-slot";
import { createLiveRace } from "../replay/race-composition";
import { createFigurePresentation } from "../replay/replay-frame";
import type { PreparedVictory } from "../../gameplay/run/outcome-planner";
import { BestScoreRepository } from "../../gameplay/scoring/best-scores";
import { createLiveEconomyRuntime } from "../../gameplay/scoring/live-economy-runtime";
import type { GameBlade, GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { GameRuntimeDependencies } from "./game-runtime-dependencies";
import type { AppScreen } from "../../domain/screen-catalog";
import { initializeLivePlatformBootstrap } from "./platform-bootstrap";
import { createTeamRewardRuntime } from "../../gameplay/run/reward-runtime";
import { eligibleTierChoices } from "../../gameplay/run/reward-selection";
import { asPlayer } from "../../gameplay/runtime/tear-world-context";
import type { LiveGameHostState } from "../world/game-host-state";
import { LiveRunControllerRegistry } from "../run/run-controller-api";
import { SettingsController } from "../screens/settings-controller";

export interface LiveSessionServicesOptions {
  readonly dependencies: GameRuntimeDependencies;
  /**
   * This device's player in an online room, where each device has one; undefined when every player plays here.
   * Online, coins go to this profile, so they grow with this player's own Fortune, and the reward screen is this
   * player's own, open at the same time as the teammate's.
   */
  readonly ownSeat?: () => number | undefined;
  readonly replayTap: Pick<LiveReplayTapSeams, "decision">;
  readonly run: () => GameRun;
  readonly player: () => GamePlayer;
  readonly blade: () => GameBlade;
  /** The world's players; `player()` and `blade()` are the acting player's. */
  readonly state: () => Pick<LiveGameHostState, "run" | "players" | "actingPlayer" | "setActingPlayer" | "enemies">;
  readonly screen: () => AppScreen;
  readonly setScreen: (screen: AppScreen, options?: Readonly<{ fresh?: boolean }>) => void;
  readonly achievementTracking: () => boolean;
  readonly resetUi: (intent: Readonly<{ enter: boolean; focus: boolean; scroll: boolean }>) => void;
  readonly requestPointerLock: () => void;
  readonly renamePrompted: () => boolean;
  readonly renameActive: () => boolean;
  readonly markRenamePrompted: () => void;
  readonly beginRename: (firstRun: boolean) => void;
}

/** Composes settings, progression economy, rewards, scores, and controller registry. */
export function createLiveSessionServices(options: LiveSessionServicesOptions) {
  const d = options.dependencies;
  const settingsController = new SettingsController({
    config: d.CONFIG,
    accessibility: d.A11Y,
    graphics: d.GFX,
    input: d.Input,
    gamepad: d.PAD,
    audio: d.SFX,
    statistics: d.privacy.statistics,
    store: d.CG.store,
    navigator: d.browserNavigator,
    matchMedia: (query) => d.browserWindow.matchMedia(query),
  });
  const controllers = new LiveRunControllerRegistry<GameRun, KeptReplay, PreparedVictory>();
  initializeLivePlatformBootstrap(d, settingsController, {
    screen: options.screen,
    prompted: options.renamePrompted,
    active: options.renameActive,
    markPrompted: options.markRenamePrompted,
    begin: options.beginRename,
  });
  const economy = createLiveEconomyRuntime({
    run: options.run,
    playerMods: () => {
      const seat = options.ownSeat?.();
      return (seat === undefined ? undefined : options.state().players()[seat])?.mods ?? options.player().mods;
    },
    remoteCoinMultiplier: () => d.REMOTE.coinMult,
    meta: d.META,
    shop: d.SHOP,
    shopId: (item) => item.id,
    achievementTracking: options.achievementTracking,
    addProfileStat: d.profileStatsPersistence.add,
  });
  /** What a pick changes: the acting player's own (each player's reward runs as that player). */
  const upgradePorts = () => ({
    config: d.CONFIG,
    tuning: options.player().tuning,
    player: options.player(),
    blade: options.blade(),
    mods: options.player().mods,
  });
  const as = <Result>(slot: number, step: () => Result): Result => asPlayer(options.state(), slot, step);
  const reward = createTeamRewardRuntime<GameRuntimeDependencies["UPGRADES"][number]>({
    observeDecision: (slot, decision, before) => {
      options.replayTap.decision(decision, before, slot);
    },
    run: options.run,
    ...(options.ownSeat === undefined ? {} : { ownSeat: options.ownSeat }),
    seats: () =>
      options
        .state()
        .players()
        .map((member, slot) => ({
          departed: member.departed === true,
          get mods() {
            return as(slot, () => options.player().mods);
          },
          applyUpgrade: (choice) => {
            as(slot, () => {
              d.applyUpgrade(choice, upgradePorts());
            });
          },
          tierUp: (choice) => {
            as(slot, () => {
              d.tierUp(choice.id, upgradePorts());
            });
          },
          rewardEffect: (event) => {
            const player = as(slot, options.player);
            d.GAMEPLAY_EVENTS.emit({ kind: "effect", effect: event, x: player.x, y: player.y });
          },
        })),
    roll: (slot, request) =>
      as(slot, () =>
        d.rollUpgrades(request.count, options.player().mods, {
          random: d.GAME_RANDOM_STREAMS.stream(draftStreamOf(slot)),
          forceSpecial: request.forceSpecial,
          excludeIds: request.excludeIds,
        }),
      ),
    tierChoices: (slot) =>
      as(slot, () => {
        const { mods } = options.player();
        return eligibleTierChoices(d.UPGRADES, mods.owned, mods.tier);
      }),
    transitionPorts: {
      emitLoadout: (choiceId, tier, wave) => {
        d.GAMEPLAY_EVENTS.emit({ kind: "loadout", choiceId, tier, wave });
      },
      consumeInput: () => {
        d.Input.consumeDelta();
      },
      resetUi: options.resetUi,
      setScreen: options.setScreen,
      startNextWave: controllers.api.startNextWave,
      requestPointer: options.requestPointerLock,
    },
  });
  const race = createLiveRace(() => options.state().run(), createFigurePresentation(d.UI, d.COSMETICS));
  const bestScores = new BestScoreRepository(d.CG.store);
  return Object.freeze({
    settingsController,
    settings: settingsController.settings,
    applySettings: settingsController.api.apply,
    controllers,
    economy,
    reward,
    bestScores,
    race,
  });
}

export type LiveSessionServices = ReturnType<typeof createLiveSessionServices>;
