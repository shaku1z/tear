import { commandPlayer } from "../../domain/envelopes";
import type { LiveReplayTapSeams } from "../replay/live-replay-tap-slot";
import type { LiveCampaignTrainingAssembly } from "../campaign/live-campaign-training-assembly";
import { createLiveMusicObservation, projectLiveMusicRun } from "../interface/music-observation-adapter";
import type { LiveScreenNavigation } from "../interface/live-screen-navigation";
import { isMenuScreen } from "../../domain/screen-catalog";
import type { LiveReplayPracticeSessionState } from "../replay/practice-session";
import type { LiveRunOrchestration } from "../run/run-orchestration-composition";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { GameBlade, GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { LiveAuthoritativeInputAdapter } from "../../gameplay/runtime/authoritative-input-adapter";
import type { LiveInputAuthorityState } from "../world/input-authority-state";
import type { LiveWorldComposition } from "../world/world-composition";
import type { LiveCombatFrameContext } from "./combat-frame-context";
import type { createLiveOnlineRun } from "../run/live-online-run";

const NO_SCENE_INPUT = Object.freeze({ key: false, touch: false, pad: false, click: false });

type BrowserParityTickWindow = Window & {
  __TEAR_PARITY_TICK__?: { before?(tick: number): void; after?(tick: number): void };
};

export interface LiveCombatFramePortsOptions {
  readonly dependencies: GameRuntimeDependencies;
  readonly world: LiveWorldComposition;
  readonly campaignTraining: Pick<LiveCampaignTrainingAssembly, "campaign" | "addFloater">;
  readonly orchestration: Pick<LiveRunOrchestration, "modeWaves">;
  readonly navigation: Pick<LiveScreenNavigation, "screen">;
  readonly inputAuthority: Pick<LiveInputAuthorityState, "allowsDeviceAimCapture">;
  readonly input: Pick<LiveAuthoritativeInputAdapter, "clear">;
  readonly replayPractice: Pick<LiveReplayPracticeSessionState, "active">;
  readonly surface: Readonly<{ width: number; height: number }>;
  readonly run: () => GameRun;
  readonly player: () => GamePlayer;
  readonly blade: () => GameBlade;
  readonly replayTap: Pick<LiveReplayTapSeams, "frame" | "sealed" | "stepped">;
  /** Collaborators constructed after the combat host. */
  readonly stateHash: () => string;
  readonly online?: () => ReturnType<typeof createLiveOnlineRun> | undefined;
  readonly stepSeconds?: () => number;
}

/**
 * The combat host's frame context: prelude time effects, device aim and
 * semantic action drain, per-tick observation hooks, and music snapshots.
 * TearScore updates are snapshot-driven at 8 Hz; semantic events are emitted immediately.
 */
export function createLiveCombatFramePorts(options: LiveCombatFramePortsOptions): LiveCombatFrameContext {
  const {
    dependencies,
    world,
    navigation,
    inputAuthority,
    run: liveRun,
    player: livePlayer,
    blade: liveBlade,
  } = options;
  const { Attract, CONFIG, DIAG, Input, SFX, browserWindow, clamp, lerp } = dependencies;
  const { state: hostState, lifecycle: RUN_LIFECYCLE, music: musicDirector } = world;
  const { impact, feel } = world.context.transient;
  const CINEMA = world.context.cinema;
  const { stage: stageRuntime } = options.campaignTraining.campaign;
  const { addFloater } = options.campaignTraining;
  const { width: W, height: H } = options.surface;
  let canonicalTickStartedAt: number | null = null;
  const musicObservation = createLiveMusicObservation({
    director: musicDirector,
    appState: () => navigation.screen(),
    run: () => hostState.run(),
    player: () => hostState.player(),
    enemies: () => hostState.enemies(),
    projectiles: () => hostState.projectiles(),
    bossIntro: () => hostState.bossIntro(),
    stageName: () => stageRuntime.current.name,
    stageIndex: () => stageRuntime.index,
    totalWaves: options.orchestration.modeWaves,
    waveActive: () => RUN_LIFECYCLE.isWaveActive,
    runPhase: () => RUN_LIFECYCLE.phase,
    topComboThreshold: () => CONFIG.players[0].trick.tiers.at(-1)?.at ?? 1,
  });
  /** Each blade's own pointer aim while its aim is captured ahead of the simulation. */
  const pointers = new WeakMap<object, Readonly<{ x: number; y: number }>>();
  /** `ahead`: captured for a tick after the one the simulation runs next (online input delay). */
  const capture = (tick: number, ahead = false) => {
    const seat = options.online?.()?.seat ?? 0;
    const player = hostState.players()[seat] ?? livePlayer();
    const blade = hostState.blades()[seat] ?? liveBlade();
    if (inputAuthority.allowsDeviceAimCapture() && Input.aimIsLive()) {
      const hand = blade.handPos(player);
      let aim;
      if (ahead) {
        aim = blade.aheadAim(hand, pointers.get(blade) ?? null);
        pointers.set(blade, aim);
      } else {
        pointers.delete(blade);
        aim = blade.captureDeviceAim(hand);
      }
      const radius = Math.max(1, player.tuning.blade.aimRadius);
      Input.semantic.setAimVector(aim.x / radius, aim.y / radius);
    }
    const players = hostState.players().length;
    return Input.drainSemanticActions(tick).filter((action) => commandPlayer(action) < players);
  };
  return {
    director: musicDirector,
    getRun: () => projectLiveMusicRun(hostState.run()),
    readPreludeState: () => {
      return {
        slowMotion: impact.slowMotion,
        timeScale: feel.timeScale,
        worldZoom: feel.worldZoom,
        worldZoomTarget: feel.worldZoomTarget,
        zoom: feel.zoom,
        flash: feel.flash,
        bannerTime: feel.bannerSeconds,
        stageBannerSeconds: stageRuntime.bannerSeconds,
        rankPopTime: feel.rankPopupSeconds,
      };
    },
    writePreludeState(frameState) {
      impact.slowMotion = frameState.slowMotion;
      feel.timeScale = frameState.timeScale;
      feel.worldZoom = frameState.worldZoom;
      feel.zoom = frameState.zoom;
      feel.flash = frameState.flash;
      feel.bannerSeconds = frameState.bannerTime;
      stageRuntime.bannerSeconds = frameState.stageBannerSeconds;
      feel.rankPopupSeconds = frameState.rankPopTime;
    },
    parrySlowScale: CONFIG.juice.parrySlowScale,
    cinemaActive: () => CINEMA.active,
    playgroundSlow: () => liveRun().pg.slow === true,
    lerp,
    clamp,
    timeScale: () => feel.timeScale,
    hitStop: () => impact.hitStop,
    setHitStop: (value) => {
      impact.hitStop = value;
    },
    state: () => navigation.screen(),
    canStep: (tick) => options.online?.()?.tickReady(tick, (captured) => capture(captured, captured > tick)) ?? true,
    drainActions: (tick) => options.online?.()?.actions(tick) ?? capture(tick),
    recordSealedActions: (tick, actions) => {
      options.replayTap.sealed(tick, actions);
      if (__TEAR_TEST_BUILD__) canonicalTickStartedAt = performance.now();
    },
    beforeSimulationStep: (tick) => {
      if (options.online?.()?.active && CINEMA.active) {
        const seconds = options.stepSeconds?.() ?? 0;
        options.replayTap.frame(tick - 1, seconds, NO_SCENE_INPUT, true);
        CINEMA.update(seconds, NO_SCENE_INPUT);
      }
      if (__TEAR_TEST_BUILD__) (browserWindow as BrowserParityTickWindow).__TEAR_PARITY_TICK__?.before?.(tick);
    },
    afterSimulationStep: (tick: number) => {
      if (__TEAR_TEST_BUILD__ && canonicalTickStartedAt !== null) {
        DIAG.record("canonicalTick", performance.now() - canonicalTickStartedAt);
        DIAG.count("ticks");
        DIAG.count("canonicalTickMs", performance.now() - canonicalTickStartedAt);
        canonicalTickStartedAt = null;
      }
      options.replayTap.stepped(tick, options.stateHash);
      const online = options.online?.();
      if (online?.active) online.stepped(tick, options.stateHash);
      void dependencies.practiceEncounterPersistence
        ?.observe({
          run: liveRun(),
          actors: hostState.enemies(),
          tick,
          playing: navigation.screen() === "playing",
          waveActive: RUN_LIFECYCLE.isWaveActive,
          blockingCinema: CINEMA.active && CINEMA.blocksCombat,
          replayPractice: options.replayPractice.active() !== null,
          width: W,
          height: H,
        })
        ?.then((status) => {
          if (status !== "committed")
            addFloater(livePlayer().x, livePlayer().y - 70, "ENCOUNTER SAVE NOT CONFIRMED", true, "#e0a326");
        });
      if (__TEAR_TEST_BUILD__) {
        const hook = (browserWindow as BrowserParityTickWindow).__TEAR_PARITY_TICK__;
        hook?.after?.(tick);
      }
    },
    clearSimulationInput: () => {
      options.input.clear();
    },
    gauge: (name, value) => {
      DIAG.gauge(name, value);
    },
    musicObservation,
    musicThemePort: () => SFX,
    musicThemeInput: () => ({
      menu: isMenuScreen(navigation.screen()),
      attractReady: Attract.ready,
      attractStage: Attract.ready ? Attract.stage().name : "menu",
      runMode: hostState.run()?.mode ?? "endless",
      stageName: stageRuntime.current.name,
      bossWave: hostState.run()?.isBossWave === true,
      appState: navigation.screen(),
    }),
  };
}
