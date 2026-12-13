import { getWeapon } from "../../gameplay/weapons";
import type { TearWorldConfiguration } from "../../gameplay/runtime/tear-world-configuration";
import { tracksAchievements } from "../../gameplay/progression/achievement-runtime";
import { dismissBootScreen } from "../../platform/browser-boot-screen";
import { createFrameFaultHandler } from "../../platform/browser-error-screen";
import { createScreenPresence } from "../../platform/screen-presence";
import { assembleLiveCampaignTraining } from "../campaign/live-campaign-training-assembly";
import { createLiveBossPhasePractice } from "../campaign/boss-phase-practice";
import { createAttackPresentation } from "../combat/attack-presentation";
import { createLiveCombatComposition } from "../combat/combat-composition";
import type { LiveCombatCoordinatorContext } from "../combat/combat-frame-context";
import { createLiveCanonicalStateCapture, type LiveCanonicalCombatHost } from "../combat/live-canonical-state";
import { createLiveCombatActionPorts } from "../combat/live-combat-action-ports";
import { createLiveCombatFramePorts } from "../combat/live-combat-frame-ports";
import { assembleLiveStateSetup } from "../engineering/live-state-setup-assembly";
import { createLiveTestBuildJournals } from "../engineering/test-build-journals";
import {
  installLiveBossDebugWhenEnabled,
  installLiveTearBenchBridgeWhenRequested,
} from "../engineering/test-build-runtime-hooks";
import { createLiveHudFeedbackState } from "../interface/hud-feedback-state";
import { createLiveInterfaceFrameState } from "../interface/interface-frame-state";
import { createLiveInterfaceInteractionState } from "../interface/interface-interaction-state";
import { assembleLiveInterface } from "../interface/live-interface-assembly";
import { createLiveScreenNavigation } from "../interface/live-screen-navigation";
import { isAppScreen, isMenuScreen } from "../../domain/screen-catalog";
import { createLiveReplayPracticeSessionState } from "../replay/practice-session";
import { createLiveReplayPractice } from "../replay/live-practice";
import { createTearRunScreenFactPublisher } from "../../gameplay/runtime/gameplay-event-publishers";
import { subscribeLiveGameplayEventFanOut } from "../run/live-gameplay-event-fanout";
import { createLiveRunAbandonment } from "../run/live-run-abandonment";
import type { createLiveOnlineRun, PlayerLook } from "../run/live-online-run";
import { configuredRoomRelay, invitedRoom, roomCodeIn } from "../../online/relay-url";
import { groupRoomCode } from "../../online/wire";
import { rewardDecisionAction, routeRewardAction } from "../world/detached/action-routing";
import { rewardPicks, type RewardDecision } from "../../gameplay/run/reward-runtime";
import { assembleLiveRunOrchestration } from "../run/live-run-orchestration-assembly";
import { createLiveReviveCountdownState } from "../run/revive-countdown-state";
import { liveTutorialCoachFrame } from "../training/tutorial-coach-frame";
import { createLiveTutorialPracticeStart } from "../training/tutorial-practice-start";
import { createLiveAuthoritativeInputAdapter } from "../../gameplay/runtime/authoritative-input-adapter";
import { bindBiomeActors } from "../../gameplay/environment/biome-actors/bind-biome-actors";
import { playerActorIds } from "../../gameplay/environment/biome-actors/actor-entities";
import { countCanonicalStateCost } from "../world/canonical-state-cost";
import { createLiveInputAuthorityState } from "../world/input-authority-state";
import { departRunPlayer } from "../../gameplay/runtime/tear-world-context";
import { createLiveBrowserRuntime } from "./browser-runtime";
import { loadoutOf } from "../../domain/cosmetics";
import { COSMETIC_CATALOG } from "../../gameplay/progression/cosmetic-catalog";
import { resolveCosmeticStyles } from "../../presentation/cosmetic-styles";
import type { GameRuntimeDependencies } from "./game-runtime-dependencies";
import type { GameBlade, GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import { createLiveProductionWorld } from "./production-world";
import { createBackgroundClock } from "../../platform/background-clock";
import { RuntimeFrameDriver } from "./runtime-frame-driver";
import { createLiveSessionServices } from "./session-services-composition";
import { createLiveReplayTapSlot } from "../replay/live-replay-tap-slot";
import { createLiveReplayProduction, keepsReplayRecord, replayRunTotals } from "../replay/live-replay-production";
import { liveReplayRecorder } from "../replay/live-replay-recorder-slot";

/**
 * Composes the live game: browser surface, the replay record, session services,
 * the production world, campaign and training, run orchestration, the combat
 * host, State Setup, interface and the frame loop. Each owner is constructed
 * here in a fixed order; collaborators built later are reached through lazy
 * ports, so construction order and side effects stay exactly as listed.
 */
export function startLiveGame(
  dependencies: GameRuntimeDependencies,
  configuration: TearWorldConfiguration<GameRuntimeDependencies["CONFIG"]>,
): void {
  const {
    A11Y,
    APP,
    Attract,
    CG,
    CLOCK,
    CONFIG,
    DIAG,
    FX,
    GAMEPLAY_EVENTS,
    GFX,
    Input,
    PAD,
    COOP_SEATS,
    SFX,
    THEME,
    UI,
    browserDocument,
    browserIndexedDb,
    browserWindow,
  } = dependencies;
  const browserRuntime = createLiveBrowserRuntime(dependencies);
  const { canvas, viewport, requestPointerLock: requestLock } = browserRuntime;
  const inputAuthority = createLiveInputAuthorityState(requestLock);
  const requestOwnedPointerLock = inputAuthority.requestPointerLock;
  const replayTap = createLiveReplayTapSlot();
  GAMEPLAY_EVENTS.subscribe(replayTap.observe);
  // Every run is recorded on this device (src/app/replay/live-replay-production.ts).
  const replayProduction = createLiveReplayProduction({
    slot: replayTap,
    recorder: liveReplayRecorder,
    build: dependencies.build,
    // The looks run-start-host puts on the players' blades, read at the same moment.
    look: playerLook,
    now: () => new Date().toISOString(),
    indexedDb: () => browserIndexedDb ?? null,
  });
  subscribeLiveGameplayEventFanOut({
    events: GAMEPLAY_EVENTS,
    recordsTelemetry: () => persistentEffects() && tracksAchievements(hostState.run()),
    profileStats: dependencies.profileStatsPersistence,
  });
  function liveRun(): GameRun {
    // Menu services intentionally ask before a run exists and treat the absent
    // value as the menu state. Keep that lazy contract while reading the world
    // state owner rather than reviving a host closure.
    return hostState.run() as GameRun;
  }
  const preserveLazyValue = <T>(value: T | undefined): T => value as T;
  function liveBlade(): GameBlade {
    return preserveLazyValue(hostState.blade());
  }
  function livePlayer(): GamePlayer {
    return preserveLazyValue(hostState.player());
  }
  const interfaceInteraction = createLiveInterfaceInteractionState();
  let online: ReturnType<typeof createLiveOnlineRun> | undefined;
  /** This player's name and the Shards loadout they wear. */
  function ownLook(): PlayerLook {
    return {
      playerName: dependencies.Cloud.displayName(),
      cosmetics: loadoutOf(COSMETIC_CATALOG, dependencies.PROFILE.cosmetics()),
    };
  }
  /**
   * Who the player at `index` of a starting run is and what they wear: each side of an online room its own, a
   * solo or first local player this profile's, and a local second player nothing of their own.
   */
  function playerLook(index: number): PlayerLook | undefined {
    if (online?.active) return online.lookOf(index);
    return index === 0 ? ownLook() : undefined;
  }
  const sessionServices = createLiveSessionServices({
    dependencies,
    ownSeat: () => online?.seat,
    replayTap,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    state: () => hostState,
    screen: () => navigation.screen(),
    setScreen: (screen, options) => {
      navigation.setScreen(screen, options?.fresh === true ? { fresh: true } : undefined);
    },
    achievementTracking: () => campaignTraining.style.tracks(),
    resetUi: (intent) => {
      if (intent.enter) interfaceFrame.setEnterSeconds(0);
      if (intent.focus) interfaceInteraction.setFocus(0);
      if (intent.scroll) interfaceInteraction.setScroll(0);
    },
    requestPointerLock: requestOwnedPointerLock,
    renamePrompted: () => interfaceComposition.screens.settings.renamePrompted(),
    renameActive: () => interfaceComposition.screens.settings.renameActive(),
    markRenamePrompted: () => {
      interfaceComposition.screens.settings.markRenamePrompted();
    },
    beginRename: (firstRun) => {
      interfaceComposition.screens.settings.beginRename(firstRun);
    },
  });
  const { settings, controllers: runControllers, race } = sessionServices;
  const { endRun } = runControllers.api;
  // Time dilation, camera framing (the void run pulls world zoom OUT), banner
  // and rank readouts, hit stop, slow motion, shake, the blade-throw cooldown,
  // dash ghosting, and the opening audio cadence are per-world transient
  // records owned by the world context below, not live-host closures.
  const navigation = createLiveScreenNavigation({
    app: APP,
    input: Input,
    runScreenFact: createTearRunScreenFactPublisher(GAMEPLAY_EVENTS, () => RUN_LIFECYCLE.snapshot(), liveRun),
    place: () => ({ focus: interfaceInteraction.focus(), scroll: interfaceInteraction.scroll() }),
  });
  const interfaceFrame = createLiveInterfaceFrameState();
  const currentOutcome = () => {
    const outcome = session.outcome();
    if (outcome === null) throw new Error("Outcome screen requires a completed run");
    return outcome;
  };
  const reviveCountdown = createLiveReviveCountdownState();
  const hudFeedback = createLiveHudFeedbackState();
  // One call builds this world: replaceable state, entity construction, run
  // lifecycle, services, and transient records. World state owns the active
  // player, blade, actors, and run while the session retains menu-time state.
  const productionWorld = createLiveProductionWorld({ dependencies, configuration, worldId: "live-production" });
  const { session, world } = productionWorld;
  const {
    state: hostState,
    context: worldContext,
    entities: worldEntities,
    lifecycle: RUN_LIFECYCLE,
    environment,
  } = world;
  browserWindow.addEventListener("pagehide", (event) => {
    if (!event.persisted) world.dispose();
  });
  bindBiomeActors({
    environment,
    config: CONFIG,
    players: () => hostState.players(),
    blades: () => hostState.blades(),
    enemies: () => hostState.enemies(),
    projectiles: () => hostState.projectiles(),
    entityId: (entity, prefix) => combatHost.combatEntityRuntime.id(entity, prefix),
  });
  const runAbandonment = createLiveRunAbandonment({
    world,
    events: GAMEPLAY_EVENTS,
    input: Input,
    run: liveRun,
    replayRunEnded: (run) => {
      const keep = keepsReplayRecord(replayPracticeSession.active() !== null);
      void replayProduction.runEnded(() => replayRunTotals(run), keep);
    },
  });
  const relay = configuredRoomRelay();
  let onlineLoading: Promise<ReturnType<typeof createLiveOnlineRun>> | undefined;
  const loadOnline = () => {
    if (!relay) return;
    return (onlineLoading ??= import("../run/live-online-run").then(({ createLiveOnlineRun: create }) => {
      online = create(
        {
          browserWindow,
          build: [dependencies.build.target, __TEAR_BUILD_MODE__, __TEAR_BUILD_SOURCE_FINGERPRINT__].join(":"),
          look: ownLook,
          shopRanks: dependencies.SHOP.reduce((total, item) => total + item.maxLevel, 0),
          tick: () => combatHost.simulationRuntime.scheduler.tick,
          terminal: () => RUN_LIFECYCLE.snapshot().phase === "terminated",
          prepare: replayProduction.ensure,
          weapon: (id) => {
            const weapon = getWeapon(id);
            return { name: weapon.name.toUpperCase(), glyph: weapon.glyph };
          },
          difficultyName: (id) =>
            (dependencies.CONFIG.difficulties.find((entry) => entry.id === id)?.label ?? id).toUpperCase(),
          identity: (cosmetics) => {
            const { title, banner } = resolveCosmeticStyles(COSMETIC_CATALOG, cosmetics, true);
            return {
              ...(title.worn ? { title: title.text } : {}),
              ...(banner.worn ? { banner: { colors: banner.colors, pattern: banner.pattern } } : {}),
            };
          },
          paused: () => navigation.screen() === "paused",
          keepAwake: (on) => {
            dependencies.SFX.keepPlayingWhenHidden(on);
          },
          showRoom: () => {
            if (APP.canTransition("multiplayer")) navigation.setScreen("multiplayer");
          },
          choices: () => runControllers.resolveStart("endless", session.selectedDifficulty()),
          start: (choices) => {
            COOP_SEATS.setJoining(false);
            COOP_SEATS.leave();
            runControllers.api.startRun("endless", choices.difficulty, choices);
          },
          stop: (reason) => {
            runAbandonment.abandon(reason);
            if (CINEMA.active) CINEMA.cancel("online-room-ended");
            if (!APP.canTransition("menu") && APP.canTransition("playing")) navigation.setScreen("playing");
            if (APP.canTransition("menu")) navigation.setScreen("menu");
          },
          rewardScreen: (seat) => sessionServices.reward.seatScreen(seat),
          pickForMe: () => {
            // Time ran out: one of this player's valid picks, made as if they had chosen it.
            const picks = rewardPicks(sessionServices.reward.snapshot());
            const pick = picks[Math.floor(Math.random() * picks.length)];
            if (pick) onlineReward(pick);
          },
          depart: (slot) => {
            if (!departRunPlayer(hostState.players(), slot)) return;
            replayTap.boundaryAction?.({ type: "player-left" }, slot);
            sessionServices.reward.depart(slot);
          },
          applyReward: (slot, action) => {
            const reward = sessionServices.reward;
            const seat = reward.seat(slot);
            if (!seat || reward.seatScreen(slot) === "playing") return false;
            return routeRewardAction(
              {
                screen: () => reward.seatScreen(slot),
                reward: seat.snapshot,
                chooseUpgrade: seat.selectDraft,
                chooseReserve: seat.selectReserve,
                chooseTier: seat.selectTier,
                rerollDraft: seat.reroll,
              },
              action,
            );
          },
        },
        relay,
      );
      return online;
    }));
  };
  const onlineReward = (decision: RewardDecision): boolean => {
    if (!online?.active) return false;
    const before = sessionServices.reward.snapshot();
    const action = before === null ? undefined : rewardDecisionAction(decision, before);
    if (action) online.reward(action);
    return true;
  };
  // One world owns the transient records read by combat, State Setup, and diagnostics.
  const { transient } = worldContext;
  const CINEMA = worldContext.cinema;
  const replayPracticeSession = createLiveReplayPracticeSessionState();
  const persistentEffects = () => replayPracticeSession.active() === null && !race.active();
  const journals = createLiveTestBuildJournals(SFX);
  const practiceStart = createLiveTutorialPracticeStart();
  const campaignTraining = assembleLiveCampaignTraining({
    dependencies,
    world,
    surface: browserRuntime,
    services: sessionServices,
    navigation,
    interaction: interfaceInteraction,
    practiceStart,
    journals,
    persistentEffects,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    requestPointerLock: requestOwnedPointerLock,
    browserWindow,
    browserDocument,
    orchestration: () => orchestration,
    combat: () => combatHost,
    presentation: () => interfaceComposition,
  });
  const { stage: stageRuntime, story } = campaignTraining.campaign;
  const TUT = campaignTraining.training.tutorial;
  const attackPresentation = createAttackPresentation({
    scope: liveBlade,
    tick: () => Math.max(0, Math.round(CLOCK.sim * 120)),
    effects: FX,
    settings: { GFX, A11Y, THEME },
  });
  const orchestration = assembleLiveRunOrchestration({
    dependencies,
    onlineRun: () => online?.seat !== undefined,
    playerLook: (index) => playerLook(index)?.cosmetics,
    replayRecorder: replayProduction,
    world,
    session,
    services: sessionServices,
    campaignTraining,
    surface: browserRuntime,
    navigation,
    practiceStart,
    replayPractice: replayPracticeSession,
    attackPresentation,
    hudFeedback,
    journals,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    requestPointerLock: requestOwnedPointerLock,
    combat: () => combatHost,
    presentation: () => interfaceComposition,
  });
  TUT.bindBossPractice(
    createLiveBossPhasePractice({
      config: CONFIG,
      state: hostState,
      stage: {
        get index() {
          return stageRuntime.index;
        },
        set index(value) {
          stageRuntime.restoreIndex(value);
        },
        get platforms() {
          return stageRuntime.platforms;
        },
        set platforms(value) {
          stageRuntime.platforms = value;
        },
      },
      selectStage: (index) => {
        stageRuntime.load(index);
        environment.setStage(stageRuntime.current.id, "stage-transition");
      },
      resetEnvironment: () => {
        environment.clear("new-run");
      },
      createEnemy: (id, x, y, run) => worldEntities.createEnemy(id, x, y, run),
      cinematicActive: () => CINEMA.active,
      cancelCinema: () => {
        if (CINEMA.active) CINEMA.cancel("practice-reset");
      },
    }),
  );
  const frameDriver = new RuntimeFrameDriver(
    browserWindow,
    createFrameFaultHandler({
      document: browserDocument,
      build: dependencies.build,
      reload: () => {
        browserWindow.location.reload();
      },
      report: (error) => {
        console.error("TEAR stopped: a frame threw.", error);
      },
    }),
    undefined,
    // In a room the friend's game waits on this one, so it keeps stepping while the page cannot be seen.
    { clock: createBackgroundClock(), active: () => online?.roomOpen === true },
  );
  const combatAdapters = createLiveCombatActionPorts({
    dependencies,
    surface: browserRuntime,
    world,
    campaignTraining,
    orchestration,
    services: sessionServices,
    attackPresentation,
    navigation,
    reviveCountdown,
    browserDocument,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    combat: () => combatHost,
    input: () => liveInputAdapter,
  });
  const liveInputAdapter = createLiveAuthoritativeInputAdapter({
    players: () => hostState.players(),
    blades: () => hostState.blades(),
    player: livePlayer,
  });
  const frameContext = createLiveCombatFramePorts({
    dependencies,
    world,
    campaignTraining,
    orchestration,
    navigation,
    inputAuthority,
    input: liveInputAdapter,
    replayPractice: replayPracticeSession,
    surface: browserRuntime,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    replayTap,
    stateHash: () => combatHost.authoritativeStep.lastResult?.stateHash ?? "",
    online: () => online,
    stepSeconds: () => combatHost.simulationRuntime.stepSeconds,
  });
  const coordinatorContext = {
    onlinePlaying: () => online?.active === true,
    applicationFrame: (seconds, confirm, cinemaActive) => {
      replayTap.frame(combatHost.simulationRuntime.scheduler.tick, seconds, confirm, cinemaActive);
    },
    now: () => performance.now(),
    state: () => navigation.screen(),
    setState: (screen) => {
      if (isAppScreen(screen)) navigation.setScreen(screen);
    },
    input: Input,
    pad: typeof PAD === "undefined" ? null : PAD,
    seats: COOP_SEATS,
    // As the first player's reader sees the controllers: one joined as another player is absent.
    navigator: COOP_SEATS.navigator,
    document: browserDocument,
    canvas,
    cinema: CINEMA,
    clipper: dependencies.Clipper ?? null,
    autoPauseDisconnect: () => settings.autoPauseDisconnect,
    screen: createScreenPresence(browserWindow, browserDocument),
    requestPointerLock: requestOwnedPointerLock,
    exitReplay: () => {
      interfaceComposition.screens.replay.exit();
    },
    advanceClocks: (dt, currentState) => {
      interfaceFrame.advance(dt);
      session.setWinSeconds(currentState === "win" ? session.winSeconds() + dt : 0);
    },
    advanceContinue: (dt) => {
      if (navigation.screen() === "continue" && reviveCountdown.seconds() > 0 && reviveCountdown.elapse(dt) <= 0)
        endRun();
    },
    updateAttract: (dt, menu) => {
      if (menu) {
        if (!Attract.ready) Attract.reset();
        Attract.update(dt);
      } else Attract.ready = false;
    },
    isMenuScreen,
    gameplayStart: () => {
      CG.gameplayStart();
    },
    gameplayStop: () => {
      CG.gameplayStop();
    },
    cssPerLogicalPixel: () => viewport.cssPerLogicalPixel,
    setUiDensity: (density) => {
      UI.setDensity(density);
    },
    render: () => {
      interfaceComposition.renderPresentationFrame(interfaceFrame.deltaSeconds());
    },
    handleUi: () => {
      interfaceComposition.frame.handleUi();
    },
    diagnostics: DIAG,
    entityCounts: () => ({
      enemies: hostState.enemies().length,
      projectiles: hostState.projectiles().length,
      effects: FX.list.length,
    }),
  } satisfies LiveCombatCoordinatorContext;
  const captureLiveCanonicalState = createLiveCanonicalStateCapture({
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
    players: () => hostState.players(),
    blades: () => hostState.blades(),
    enemies: () => hostState.enemies(),
    environment,
    tutorial: TUT,
  });
  const combatHost: LiveCanonicalCombatHost = createLiveCombatComposition({
    frameDriver,
    gameplayEvents: GAMEPLAY_EVENTS,
    environment,
    adapters: combatAdapters,
    lifecycle: {
      advanceClock: (dt) => {
        worldContext.services.clock.advance(dt);
      },
      captureProtection: () => {
        transient.assignProtection(story.protection());
      },
      applyProtection: () => {
        story.applyProtection(transient.protection);
      },
    },
    frame: frameContext,
    coordinator: coordinatorContext,
    authoritative: {
      actionPort: {
        apply(input, tick, actions) {
          TUT.captureCoachCommands(actions.map((entry) => entry.command));
          liveInputAdapter.actionPort.apply(input, tick, actions);
        },
      },
      afterWorldStep: (tick, input) => {
        TUT.afterWorldStep(
          liveTutorialCoachFrame(TUT, tick, hostState, combatHost.combatEntityRuntime, stageRuntime.index),
          input.snapshot(),
        );
      },
      snapshot: (tick, input) =>
        __TEAR_TEST_BUILD__
          ? countCanonicalStateCost(captureLiveCanonicalState(tick, input), DIAG)
          : captureLiveCanonicalState(tick, input),
    },
  });
  const { combatEntityRuntime: combatRuntime } = combatHost;
  GAMEPLAY_EVENTS.setTickSource(() => combatHost.simulationRuntime.scheduler.tick);
  environment.setAvailableActorIdsSource(() => {
    if (__TEAR_TEST_BUILD__) DIAG.count("environmentCleanupSets");
    return new Set([
      stageRuntime.current.id,
      ...playerActorIds(hostState.players().length, (slot) => hostState.players()[slot]?.departed !== true),
      ...hostState.enemies().map((enemy) => combatRuntime.id(enemy, "enemy")),
      ...hostState.projectiles().map((projectile) => combatRuntime.id(projectile, "projectile")),
    ]);
  });
  const liveStateSetup = assembleLiveStateSetup({
    dependencies,
    world,
    campaignTraining,
    combat: combatHost,
    input: liveInputAdapter,
    navigation,
    interaction: interfaceInteraction,
    replayPractice: replayPracticeSession,
    reward: sessionServices.reward,
    hudFeedback,
    run: liveRun,
  });
  const replayPractice = createLiveReplayPractice({
    stateSetup: liveStateSetup,
    practice: replayPracticeSession,
    world,
    navigation,
    input: Input,
    requestPointerLock: requestLock,
  });
  const interfaceComposition = assembleLiveInterface({
    dependencies,
    browser: browserRuntime,
    world,
    session,
    services: sessionServices,
    campaignTraining,
    orchestration,
    combat: combatHost,
    navigation,
    frame: interfaceFrame,
    interaction: interfaceInteraction,
    reviveCountdown,
    hudFeedback,
    launchReplayPractice: replayPractice.launch,
    multiplayer: relay
      ? {
          view: () => online?.view() ?? { phase: "idle", host: false, players: [] },
          host: () => {
            void loadOnline()?.then((room) => {
              room.host();
            });
          },
          join: (code) => {
            void loadOnline()?.then((room) => {
              room.join(code);
            });
          },
          readCode: (text) => {
            const code = roomCodeIn(text);
            return code === null ? undefined : groupRoomCode(code);
          },
          copy: (what) => {
            online?.copy(what);
          },
          next: (choice) => online?.next(choice) ?? false,
          restart: () => online?.restart() ?? false,
          start: () => {
            online?.start();
          },
          leave: () => {
            online?.leave();
          },
        }
      : undefined,
    onlineSeat: () => online?.seat,
    teamNotice: () => online?.teamNotice,
    onlineReward,
    rewardSeconds: () => online?.rewardSeconds,
    onlineRun: () => online?.runView,
    abandonRun: (reason) => {
      online?.leave();
      runAbandonment.abandon(reason);
    },
    persistentEffects,
    currentOutcome,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
  });
  const testBuildHookSources = {
    dependencies,
    replayTap,
    replayProduction,
    configuration,
    browser: browserRuntime,
    world,
    session,
    services: sessionServices,
    campaignTraining,
    orchestration,
    combat: combatHost,
    interface: interfaceComposition,
    navigation,
    interaction: interfaceInteraction,
    reviveCountdown,
    inputAuthority,
    stateSetup: liveStateSetup,
    abandonment: runAbandonment,
    journals,
    canonicalState: captureLiveCanonicalState,
    frameDriver,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
  };
  installLiveTearBenchBridgeWhenRequested(testBuildHookSources);
  installLiveBossDebugWhenEnabled(testBuildHookSources);
  // An invite link opens the room at start, and when it is pasted into a game already open in this tab (only the
  // fragment changes, so the page does not reload). One that arrives during a run waits in the address bar until
  // the player is back where the room screen can open.
  let inviteWaiting = false;
  const takeInvite = () => {
    inviteWaiting = false;
    if (!relay || !invitedRoom(new URL(browserWindow.location.href))) return;
    if (online?.active === true || !APP.canTransition("multiplayer")) {
      inviteWaiting = true;
      return;
    }
    void loadOnline()?.then((room) => {
      room.checkInvite();
    });
  };
  browserWindow.addEventListener("hashchange", takeInvite);
  takeInvite();
  let firstFrameDrawn = false;
  frameDriver.start(({ deltaSeconds, intervalSeconds }) => {
    combatHost.frameCoordinator.run(deltaSeconds, intervalSeconds);
    online?.update();
    if (inviteWaiting) takeInvite();
    if (!firstFrameDrawn) {
      firstFrameDrawn = true;
      dismissBootScreen(browserDocument);
    }
  });
}
