import type { OnlineRunView } from "../run/live-online-run";
import type { MultiplayerRoomPorts } from "./screen-action-bindings";
import type { OnlineRoomView } from "../../presentation/screens/contracts";
import { NO_POINTER } from "../../domain/pointer-ownership";
import { blendHex as blendCol, easeOut as ez } from "../../presentation/world/primitives";
import type { TeamNotice } from "../../presentation/world/contracts";
import type { LiveCampaignTrainingAssembly } from "../campaign/live-campaign-training-assembly";
import type { LiveCanonicalCombatHost } from "../combat/live-canonical-state";
import type { ReplayPracticeLaunchResult } from "../replay/practice-launch";
import type { ReplayPracticeChild } from "../../replay/practice-child";
import type { RewardDecision } from "../../gameplay/run/reward-runtime";
import type { RunResultInfo } from "../../gameplay/run/outcome-planner";
import type { LiveReviveCountdownState } from "../run/revive-countdown-state";
import type { LiveRunOrchestration } from "../run/run-orchestration-composition";
import { startingStageId } from "../run/wave-composition";
import { createLiveShopFeedbackState } from "../run/shop-feedback-state";
import type { LiveBrowserRuntime } from "../shell/browser-runtime";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { GameBlade, GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { LiveSessionServices } from "../shell/session-services-composition";
import type { LiveWorldComposition } from "../world/world-composition";
import type { LiveWorldSessionState } from "../world/world-session-state";
import type { LiveHudFeedbackState } from "./hud-feedback-state";
import { createLiveInterfaceComposition } from "./interface-composition";
import type { LiveInterfaceFrameState } from "./interface-frame-state";
import type { LiveInterfaceInteractionState } from "./interface-interaction-state";
import { createLiveScreenActions } from "./live-screen-actions";
import { normalBrowserReplayFiles } from "../replay/browser-replay-files";
import type { LiveScreenNavigation } from "./live-screen-navigation";
import { renderRegisteredScreen } from "./screen-registry";
import { isMenuScreen } from "../../domain/screen-catalog";
import { PRACTICE_TABS } from "../../gameplay/training/practice-tabs";
import { isBiomeRunMode } from "../../gameplay/run/session";

/** The Drills tabs in the shape the shared tab stepper reads (Q/E, bumpers). */
const PRACTICE_TAB_STEPS = Object.freeze(PRACTICE_TABS.map(({ id }) => [id] as const));

export interface LiveInterfaceAssemblyOptions {
  readonly dependencies: GameRuntimeDependencies;
  readonly browser: LiveBrowserRuntime;
  readonly world: LiveWorldComposition;
  readonly session: LiveWorldSessionState;
  readonly services: LiveSessionServices;
  readonly campaignTraining: LiveCampaignTrainingAssembly;
  readonly orchestration: Pick<LiveRunOrchestration, "bossById">;
  readonly combat: Pick<LiveCanonicalCombatHost, "simulation">;
  readonly navigation: LiveScreenNavigation;
  readonly frame: LiveInterfaceFrameState;
  readonly interaction: LiveInterfaceInteractionState;
  readonly reviveCountdown: LiveReviveCountdownState;
  readonly hudFeedback: LiveHudFeedbackState;
  readonly launchReplayPractice: (child: ReplayPracticeChild) => ReplayPracticeLaunchResult;
  readonly abandonRun: (reason: string) => void;
  /** The online room: its actions and what the Multiplayer screen shows of it. */
  readonly multiplayer?: (MultiplayerRoomPorts & Readonly<{ view: () => OnlineRoomView }>) | undefined;
  readonly onlineSeat?: () => number | undefined;
  /** An online run's word about the teammate (`TeamNotice`). */
  readonly teamNotice?: () => TeamNotice | undefined;
  readonly onlineReward?: ((decision: RewardDecision) => boolean) | undefined;
  /** Online, the whole seconds left on this player's reward (`RunScreenServices.rewardSeconds`). */
  readonly rewardSeconds?: () => number | undefined;
  /** Online, what the pause menu and results say about the shared run (`RunScreenServices.onlineRun`). */
  readonly onlineRun?: () => OnlineRunView | undefined;
  readonly persistentEffects: () => boolean;
  readonly currentOutcome: () => RunResultInfo;
  readonly run: () => GameRun;
  readonly player: () => GamePlayer;
  readonly blade: () => GameBlade;
}

/**
 * Builds the live interface composition (wipe, world surface, screens, frame
 * and world presentation) over the runtime owners, then installs the screen
 * transition hooks that depend on it.
 */
export function assembleLiveInterface(options: LiveInterfaceAssemblyOptions) {
  const {
    dependencies,
    browser,
    world,
    session,
    services,
    campaignTraining,
    navigation,
    run: liveRun,
    player: livePlayer,
  } = options;
  const {
    A11Y,
    Attract,
    Backdrop,
    Scenes,
    GFX,
    Input,
    OVERSCAN,
    PAD,
    SAFE,
    SFX,
    THEME,
    UI,
    browserDocument,
    browserIndexedDb,
    browserWindow,
    clamp,
    cosmeticRandom,
  } = dependencies;
  const {
    canvas,
    context: ctx,
    width: W,
    height: H,
    viewport,
    resizeCanvas,
    installPrompt,
    lockHint,
    hint: hintEl,
    fullscreenButton,
    fullscreenAvailable,
    pantheonDebugOverlay: PANTHEON_DEBUG_OVERLAY,
  } = browser;
  const { state: hostState, environment } = world;
  const { impact, feel } = world.context.transient;
  const CINEMA = world.context.cinema;
  const { screen, setScreen } = navigation;
  const interfaceFrame = options.frame;
  const interfaceInteraction = options.interaction;
  const { reviveCountdown, hudFeedback } = options;
  const { settingsController, settings, reward: rewardRuntime } = services;
  const { awardCoins } = services.economy;
  const { read: getBest, record: saveBest } = services.bestScores.api;
  const { stage: stageRuntime, story } = campaignTraining.campaign;
  const TUT = campaignTraining.training.tutorial;
  const { renderMenu: renderPgMenu, renderLab: renderPgLab } = campaignTraining.training.presentation;
  const { addFloater } = campaignTraining;
  const { addShake, addFlash } = campaignTraining.weapon;
  const { color: trickColor, formatTime: fmtTime, check: achCheck } = campaignTraining.style;
  const { simulation } = options.combat;
  const requestLock = browser.requestPointerLock;
  const screenRect = () => presentationHost.screenRectangle();
  const biomeMode = () => isBiomeRunMode(liveRun().mode);
  const shopFeedback = createLiveShopFeedbackState();
  const actions = createLiveScreenActions({
    dependencies,
    session,
    services,
    campaignTraining,
    navigation,
    interaction: interfaceInteraction,
    run: liveRun,
    requestPointerLock: requestLock,
    multiplayer: options.multiplayer,
  });
  const interfaceComposition = createLiveInterfaceComposition(
    {
      wipe: {
        canvas,
        context: ctx,
        createCanvas: () => browserDocument.createElement("canvas"),
        reducedEffects: () => GFX.low,
        flashScale: () => A11Y.flashScale,
        random: cosmeticRandom,
        ease: ez,
      },
      worldSurface: {
        canvas: ctx,
        ui: UI,
        width: W,
        height: H,
        get cssPerLogicalPixel() {
          return viewport.cssPerLogicalPixel;
        },
        get safe() {
          return { top: SAFE.t, right: SAFE.r, bottom: SAFE.b, left: SAFE.l };
        },
        get ink() {
          return THEME.ink;
        },
        get darkTheme() {
          return THEME.dark;
        },
        get timeSeconds() {
          return world.context.services.clock.seconds();
        },
        get lowGraphics() {
          return GFX.low;
        },
        get reducedMotion() {
          return A11Y.reducedMotion;
        },
        get highContrast() {
          return A11Y.highContrast;
        },
      },
      screens: {
        surfaces: dependencies.surfaces,
        renderer: {
          canvas: ctx,
          ui: UI,
          width: W,
          height: H,
          screenRectangle: screenRect,
          safeInsets: () => SAFE,
          time: interfaceFrame.seconds,
          enterAmount: interfaceFrame.enterAmount,
          enterSeconds: interfaceFrame.enterSeconds,
          deltaSeconds: interfaceFrame.deltaSeconds,
          mouse: () => Input.pointer() ?? NO_POINTER,
          scroll: interfaceInteraction.scroll,
          focus: interfaceInteraction.focus,
          touch: () => Input.touchActive(),
          reducedMotion: () => A11Y.reducedMotion,
          pixelScale: () => viewport.pixelScale,
          enqueue: interfaceInteraction.enqueue,
        },
        replay: {
          dependencies,
          canvas: ctx,
          width: W,
          height: H,
          screenRectangle: screenRect,
          deltaSeconds: interfaceFrame.deltaSeconds,
          setScreen: (next, context) => setScreen(next, context),
          document: browserDocument,
          browserIndexedDb,
          launchReplayPractice: options.launchReplayPractice,
          // RACE: a live run from the record's own mode, difficulty, seed and start.
          launchRace: (record, engine) => {
            options.services.race.begin(record, engine, () => {
              options.campaignTraining.startRunWithPreflight(record.run.start.mode, record.run.start.difficulty);
            });
          },
        },
        library: {
          dependencies,
          canvas: ctx,
          height: H,
          time: interfaceFrame.seconds,
          enterSeconds: interfaceFrame.enterSeconds,
          scroll: interfaceInteraction.scroll,
          setScroll: interfaceInteraction.setScroll,
          clamp,
          ease: ez,
          formatTime: fmtTime,
          getBest,
          browserIndexedDb,
          replayFiles: normalBrowserReplayFiles(),
        },
        settings: {
          dependencies,
          document: browserDocument,
          window: browserWindow,
          canvas,
          width: W,
          overscan: () => OVERSCAN,
          screen,
          setScreen: (next, context) => setScreen(next, context),
          settingsController,
          settings,
          scroll: interfaceInteraction.scroll,
          setScroll: interfaceInteraction.setScroll,
          clamp,
          installPrompt,
        },
        actions,
        runState: {
          screen,
          setScreen: (next) => {
            setScreen(next);
          },
          run: liveRun,
          player: livePlayer,
          players: () => hostState.players(),
          scroll: interfaceInteraction.scroll,
          setScroll: interfaceInteraction.setScroll,
          continueSeconds: reviveCountdown.seconds,
          setContinueSeconds: reviveCountdown.setSeconds,
          replayAvailable: () => session.lastReplay() !== null,
          outcome: options.currentOutcome,
        },
        runServices: {
          dependencies,
          reward: rewardRuntime,
          onlineReward: options.onlineReward,
          ...(options.rewardSeconds === undefined ? {} : { rewardSeconds: options.rewardSeconds }),
          ...(options.onlineRun === undefined ? {} : { onlineRun: options.onlineRun }),
          formatTime: fmtTime,
          clamp,
          trickColor,
          saveBest,
          awardCoins,
          cinema: CINEMA,
          cancelFinale: campaignTraining.campaign.runtime.cancelFinale,
          terminateRun: (reason) => {
            options.abandonRun(reason);
          },
          addFloater,
          addShake,
          addFlash,
          requestPointer: requestLock,
          persistentEffects: options.persistentEffects,
          tutorialSession: () =>
            (liveRun().mode === "tutorial" ||
              (liveRun().mode === "playground" && TUT.session().phase === "free-practice")) &&
            TUT.session().phase !== "inactive"
              ? TUT.session()
              : undefined,
          stepPracticeTab: (practice) => {
            presentationHost.stepTab(PRACTICE_TAB_STEPS, practice.practiceTab ?? "lessons", (tab) => {
              TUT.showPracticeTab(tab);
            });
          },
        },
        menuState: {
          selection: () => session.selection(),
          scroll: interfaceInteraction.scroll,
          setScroll: interfaceInteraction.setScroll,
          time: interfaceFrame.seconds,
          shop: () => shopFeedback.snapshot(),
          setShop: (value) => {
            shopFeedback.set(value);
          },
        },
        menuServices: {
          dependencies,
          width: W,
          height: H,
          getBest,
          formatTime: fmtTime,
          clamp,
          checkAchievements: achCheck,
          ...(options.multiplayer ? { onlineRoom: options.multiplayer.view } : {}),
        },
        playground: { renderMenu: renderPgMenu, renderLab: renderPgLab },
      },
      frameState: {
        screen,
        previousScreen: interfaceFrame.previousScreen,
        setPreviousScreen: interfaceFrame.setPreviousScreen,
        deltaSeconds: interfaceFrame.deltaSeconds,
        enterSeconds: interfaceFrame.enterSeconds,
        setEnterSeconds: interfaceFrame.setEnterSeconds,
        enterAmount: interfaceFrame.enterAmount,
        setEnterAmount: interfaceFrame.setEnterAmount,
        scroll: interfaceInteraction.scroll,
        setScroll: interfaceInteraction.setScroll,
        arrival: navigation.arrival,
        focus: interfaceInteraction.focus,
        setFocus: interfaceInteraction.setFocus,
        controls: interfaceInteraction.buttons,
        resetControls: interfaceInteraction.resetButtons,
        biomeMode,
        enemies: () => hostState.enemies(),
        flash: () => feel.flash,
        stageBeat: () => hostState.stageBeat(),
        bannerSeconds: () => feel.bannerSeconds,
        rankPopup: () => ({ seconds: feel.rankPopupSeconds, text: feel.rankPopupText, multiplier: liveRun().mult }),
        timeSeconds: interfaceFrame.seconds,
      },
      frameServices: {
        canvas,
        context: ctx,
        width: W,
        height: H,
        overscan: () => OVERSCAN,
        safeTop: () => SAFE.t,
        resizeIfNeeded: resizeCanvas,
        input: Input,
        ui: UI,
        stage: stageRuntime,
        cinema: CINEMA,
        reducedMotion: () => A11Y.reducedMotion,
        flashScale: () => A11Y.flashScale,
        touchActive: () => Input.touchActive(),
        controller: () => ({ active: PAD.active, toastSeconds: PAD.toastT, toastText: PAD.toastText }),
        confirmGlyph: () => PAD.glyph(0),
        pointerLocked: () => Input.locked,
        lockHint,
        inputHint: hintEl,
        fullscreenButton,
        fullscreenAvailable,
        controlHintContext: () => ({
          runSeconds: screen() === "playing" ? liveRun().runTime : 0,
          completedRuns: dependencies.PROFILE.stat("runs"),
        }),
        clamp,
        ease: ez,
        blendColor: blendCol,
        setTheme: (background, playLike) => {
          THEME.set(playLike && biomeMode() ? background : "#ffffff");
          UI.ink = THEME.ink;
          // On the main menu no run is showing a stage: painted backgrounds give their memory back.
          if (screen() === "menu") Scenes.leave();
          // On the setup screen the run's first stage may be known: prepare it, whichever stage it is.
          else if (screen() === "setup") {
            const first = startingStageId(session.selectedMode(), session.selectedBoss(), dependencies.STAGES);
            if (first !== undefined) Scenes.prefetch(first);
          }
        },
        themeInk: () => THEME.ink,
        backdropPost: (context, stage, camera, screen) => {
          Backdrop.post(context, stage, camera, screen);
        },
        stageBackground: (stage) => Scenes.paper(stage.id) ?? stage.bg,
        drawMenuAttract: (_, keepOut) => {
          Attract.draw(ctx, keepOut);
        },
        renderScreen: (next) => {
          renderRegisteredScreen(next, interfaceComposition.screens.renderers);
        },
        isMenuScreen,
        playInterfaceSound: () => {
          SFX.ui();
        },
        hoverAnimation: interfaceInteraction.hoverAnimations(),
        trickColor,
      },
      worldState: {
        run: liveRun,
        player: () => hostState.players()[options.onlineSeat?.() ?? 0] ?? livePlayer(),
        blade: () => hostState.blades()[options.onlineSeat?.() ?? 0] ?? options.blade(),
        players: () => hostState.players(),
        blades: () => hostState.blades(),
        enemies: () => hostState.enemies(),
        projectiles: () => hostState.projectiles(),
        floaters: () => hostState.floaters(),
        slowZones: () => hostState.slowZones(),
        temporaryWalls: () => hostState.temporaryWalls(),
        environment: () => environment.snapshot(),
        screen,
        zoom: () => feel.zoom,
        shake: () => impact.shake,
        lastUiDelta: interfaceFrame.deltaSeconds,
        bannerSeconds: () => feel.bannerSeconds,
        bossIntro: () => hostState.bossIntro(),
        hud: hudFeedback.snapshot,
        hudClockSeconds: hudFeedback.clockSeconds,
        ...(options.teamNotice ? { teamNotice: options.teamNotice } : {}),
        advanceHud: hudFeedback.advance,
      },
      worldServices: {
        dependencies,
        canvas: ctx,
        width: W,
        height: H,
        debug: PANTHEON_DEBUG_OVERLAY,
        stage: stageRuntime,
        tutorial: TUT,
        trainingCallouts: campaignTraining.training.callouts,
        // A race's raced run, at the tick the live run has simulated.
        raceFigure: () => options.services.race.figure(simulation.tick),
        finale: () => story.finale,
        formatTime: fmtTime,
        trickColor,
        ease: ez,
      },
      onBiomeTransition: (begin) => {
        Attract.onBiomeChange = begin;
      },
    },
    {
      simulationTick: () => simulation.tick,
      browserWindow,
      gfx: () => settings.gfx,
      debugAvailable: PANTHEON_DEBUG_OVERLAY,
    },
  );
  const { frame: presentationHost, screens: screenComposition } = interfaceComposition;
  const { replay: replayAdapters } = screenComposition;
  navigation.bind({
    cancelPendingReplayOpen: replayAdapters.cancelPendingOpen,
    leaveShop: screenComposition.leaveShop,
    ...(options.multiplayer ? { leaveRoom: options.multiplayer.leave } : {}),
  });
  return interfaceComposition;
}
