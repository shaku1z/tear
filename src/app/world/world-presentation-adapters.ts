import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type {
  GameBlade,
  GameEnemy,
  GameFloater,
  GamePlayer,
  GameProjectile,
  GameRun,
  GameSlowZone,
  GameTemporaryWall,
} from "../../gameplay/runtime/game-runtime-state";
import type { LiveTutorialRuntime } from "../../gameplay/training/live-tutorial-runtime";
import type { ArenaPlatform } from "../../gameplay/training/arena-rules";
import type { AchievementToastController } from "../interface/achievement-toast-controller";
import type { TouchOnboardingController } from "../training/touch-onboarding-controller";
import type { WorldRendererRegistry } from "../../presentation/world";
import type { TeamNotice, WorldRect } from "../../presentation/world/contracts";
import { formatEnemyLabel } from "../../presentation/world/entity-layer";
import { renderWorldFrame, type WorldBounds, type WorldCamera } from "../../presentation/world/world-frame";
import type { SceneDrawInput, SceneLibrary } from "../../presentation/scenes/scene-library";
import { buildTouchControlsSnapshot, buildTutorialCardSnapshot } from "../../presentation/world/overlay-snapshots";
import { createWorldIndicators, type WorldIndicatorState } from "./world-indicators";
import {
  buildEntityLayerSnapshot,
  buildFinaleWorldSnapshot,
  buildPantheonDebugSnapshot,
  buildSceneEffectsSnapshot,
  type VisualEnemySource,
} from "../../presentation/world/runtime-snapshots";
import { padPromptLabel } from "../../presentation/world/tutorial-input-prompts";
import { promptDevice, promptLabels } from "../../domain/prompt-vocabulary";
import { trainingExercise } from "../../gameplay/training/training-exercises";
import { createTrainingCoachPresentation } from "./training-coach-presentation";
import type { TrainingCallouts } from "../training/training-coach";
import { isSheetScreen } from "../../domain/screen-catalog";
import { isBiomeRunMode } from "../../gameplay/run/session";
import { isObject } from "../../domain/records";
import type { EnvironmentSnapshot } from "../../gameplay/environment/environment-contracts";
import { isEnvironmentDrawnEnemy, renderEnvironmentLayer } from "./environment-layer";
import { shownTo, type OverlayLayer, type OverlayViewer } from "./overlay-audience";
import { createRaceGhostLayer } from "../../presentation/entities/race-ghost";

/** What every viewer's frame is drawn from: the world's look, clock and effects. */
export type WorldDependencies = Pick<
  GameRuntimeDependencies,
  "A11Y" | "Backdrop" | "CLOCK" | "CONFIG" | "FX" | "GFX" | "STAGES" | "THEME" | "UI" | "UPGRADES"
> &
  Readonly<{
    /** Painted stage backgrounds: what the frame calls of them. */
    Scenes: Pick<SceneLibrary, "show" | "opaque" | "drawBack" | "drawFront">;
    cosmeticRandom: () => number;
    drawBossTransformationWorld: GameRuntimeDependencies["drawBossTransformationWorld"];
  }>;
/** What only the player's own layers read: their devices, profile and achievements. */
type PlayerDependencies = Pick<
  GameRuntimeDependencies,
  "ACH" | "Input" | "PAD" | "PROFILE" | "achievementToastPersistence" | "profileStatsPersistence"
>;
type Stage = ReturnType<GameRuntimeDependencies["stageAt"]>;
type Platforms = ArenaPlatform[];
type Finale = Parameters<typeof buildFinaleWorldSnapshot>[0];
type SceneBoss = Parameters<typeof buildSceneEffectsSnapshot>[0]["enemies"][number];
type BossPresentationActor = Parameters<GameRuntimeDependencies["drawBossTransformationWorld"]>[1];
type PresentationRun = GameRun & { readonly _arenaBroken?: Platforms | null };
type PresentationEnemy = VisualEnemySource & {
  readonly presentationId?: string;
  readonly facing?: number;
  readonly bossName?: string;
  readonly epithet?: string;
  readonly openingLine?: string;
};

export interface WorldPresentationState {
  readonly run: () => PresentationRun;
  readonly player: () => GamePlayer | undefined;
  readonly blade: () => GameBlade | undefined;
  /** Every player and blade in slot order; the first are `player()` and `blade()`. */
  readonly players: () => readonly GamePlayer[];
  readonly blades: () => readonly GameBlade[];
  readonly enemies: () => GameEnemy[];
  readonly projectiles: () => GameProjectile[];
  readonly floaters: () => GameFloater[];
  readonly slowZones: () => GameSlowZone[];
  readonly temporaryWalls: () => GameTemporaryWall[];
  readonly environment?: () => EnvironmentSnapshot;
  readonly screen: () => string;
  readonly zoom: () => number;
  readonly shake: () => number;
  readonly lastUiDelta: () => number;
  readonly bannerSeconds: () => number;
  readonly bossIntro: () => { boss: GameEnemy; t: number; dur: number; delay: number } | null;
  readonly hud: () => Readonly<{ lagHp: number; multiplier: number; multiplierPop: number }>;
  readonly hudClockSeconds: () => number;
  /** An online run's word about the teammate. */
  readonly teamNotice?: () => TeamNotice | undefined;
  readonly advanceHud: (input: Readonly<{ hpFraction: number; multiplier: number; deltaSeconds: number }>) => void;
}

/**
 * Parts of the world frame a caller may leave out (the asset sheets draw each part on its own). Without the
 * backdrop the frame is drawn on transparency; without the indicators, nothing play draws over the world.
 */
export type WorldFrameLayer =
  | "backdrop"
  | "platforms"
  | "hazards"
  | "environment"
  | "enemies"
  | "projectiles"
  | "player"
  | "blade"
  | "effects"
  | "indicators";

const NOTHING_HIDDEN: ReadonlySet<WorldFrameLayer> = new Set();

/** The person playing: their devices, aids and toasts, which the player's own layers draw from. */
export interface PlayerPresentationServices {
  readonly dependencies: PlayerDependencies;
  /** Whether this build has the boss debug overlay. */
  readonly debug: boolean;
  readonly tutorial: LiveTutorialRuntime;
  /** Training call-outs (spawned enemies' names, save notices), drawn as coach marks. */
  readonly trainingCallouts: TrainingCallouts;
  readonly achievementToast: AchievementToastController;
  /** The first-touch coaching; null in a build without touch. */
  readonly touchOnboarding: TouchOnboardingController | null;
  /** In a race, the raced run's figure at this tick (replay PR 9); undefined in any other run. */
  readonly raceFigure?: () => Readonly<{ player: GamePlayer; blade: GameBlade }> | undefined;
}

export interface WorldPresentationServices {
  /**
   * The person the frame is drawn for. Live play gives it; a replay is drawn for someone watching and does not,
   * so every layer `OVERLAY_LAYERS` gives to the player alone is left out of it.
   */
  readonly player?: PlayerPresentationServices;
  /** Layers left out of the frame; nothing when absent. */
  readonly hidden?: () => ReadonlySet<WorldFrameLayer>;
  readonly dependencies: WorldDependencies;
  readonly canvas: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly capturePolicy: () => Readonly<{
    readonly debug: "include" | "exclude";
    readonly actors: "include" | "exclude";
  }>;
  readonly screenRectangle: () => WorldRect;
  readonly world: WorldRendererRegistry;
  readonly stage: { index: number; current: Stage; platforms: Platforms; bannerSeconds: number; name: string };
  readonly finale: () => Finale | null;
  readonly formatTime: (seconds: number) => string;
  readonly trickColor: (multiplier: number) => string;
  readonly ease: (amount: number) => number;
}

export interface LiveWorldPresentationAdapters {
  readonly advanceHudFrame: (deltaSeconds: number) => void;
  readonly completeHudFrame: (deltaSeconds: number) => void;
  readonly renderWorld: () => WorldCamera;
  readonly drawHud: () => void;
  /** `held`: a cinematic owns the screen; achievements wait (queued, unseen) until it ends. */
  readonly drawAchievementToast: (deltaSeconds: number, held?: boolean) => void;
  readonly drawTouchControls: () => void;
  readonly drawWaveBanner: () => void;
  readonly drawStageBanner: () => void;
  readonly drawReticle: () => void;
}

export function createLiveWorldPresentationAdapters(
  state: WorldPresentationState,
  services: WorldPresentationServices,
): LiveWorldPresentationAdapters {
  const { dependencies: d, canvas, width, height, stage, world } = services;
  const viewer: OverlayViewer = services.player === undefined ? "watcher" : "player";
  /** The parts of the world this frame draws (the asset sheets leave some out). */
  const shows = (layer: WorldFrameLayer): boolean => !(services.hidden?.() ?? NOTHING_HIDDEN).has(layer);
  /** The player's services when this frame's viewer sees `layer`, one of the player's own; nothing for a watcher. */
  const own = (layer: OverlayLayer): PlayerPresentationServices | undefined =>
    shownTo(layer, viewer) ? services.player : undefined;
  const debugShown = (): boolean =>
    own("pantheonDebug")?.debug === true && services.capturePolicy().debug === "include";
  const presentationEnemies = (): PresentationEnemy[] =>
    services.capturePolicy().actors === "exclude" || !shows("enemies")
      ? []
      : state.enemies().flatMap((enemy) => {
          if (isDrawableEnemy(enemy)) return [projectPresentationEnemy(enemy)];
          // The environment layer draws its own enemy kinds; any other enemy without a renderer is a fault, not a gap.
          if (isEnvironmentDrawnEnemy(enemy)) return [];
          throw new TypeError(`enemy renderer is unavailable: ${enemy.kind}`);
        });

  const indicators = createWorldIndicators(
    world,
    liveIndicatorState(state, stage),
    {
      config: d.CONFIG,
      upgrades: d.UPGRADES,
      flashScale: () => d.A11Y.flashScale,
      fallbackAccent: () => d.UI.t.color.accent,
      ink: () => d.THEME.ink,
      formatTime: services.formatTime,
      trickColor: services.trickColor,
      ease: services.ease,
    },
    viewer,
  );
  const drawEnemyStatus = indicators.enemyStatus;
  const drawPantheonDebug = (view: WorldBounds, painted: WorldBounds): void => {
    // Release builds never show it, so the snapshot (a copy of every platform,
    // projectile and enemy zone) is not built at all.
    if (!debugShown()) return;
    const run = state.run();
    world.pantheonDebug(
      buildPantheonDebugSnapshot({
        enabled: true,
        visible: view,
        painted,
        platforms: stage.platforms.map((platform) => ({ ...platform })),
        brokenPlatforms: (run._arenaBroken ?? []).map((platform) => ({ ...platform })),
        chunks: (run.voidScroll?.chunks ?? []).map((chunk) => ({
          ...(chunk.transferWindow === null ? {} : { transferWindow: chunk.transferWindow }),
          connections: chunk.connections.map((connection) => ({ from: connection.from, to: connection.to })),
        })),
        projectiles: state.projectiles().map((projectile) => ({
          x: projectile.x,
          y: projectile.y,
          r: projectile.r,
          ...(typeof projectile.family === "string" ? { family: projectile.family } : {}),
          ...(typeof projectile.counterplay === "string" ? { counterplay: projectile.counterplay } : {}),
          ...(typeof projectile.sweeperState === "string" ? { sweeperState: projectile.sweeperState } : {}),
        })),
        enemies: state.enemies().map((enemy) => ({ zones: projectBossZones(enemy) })),
        sourceUpperY: d.CONFIG.source.voidUpperMin,
        sourceLowerY: d.CONFIG.source.voidLowerMax,
        groundY: d.CONFIG.world.groundY,
        defaultZoneWidth: d.CONFIG.warden.zoneW,
      }),
    );
  };
  const drawFinaleWorld = (layer: "rear" | "front"): void => {
    if (services.capturePolicy().actors === "exclude") return;
    const finale = services.finale();
    if (!finale) return;
    const blade = state.blade();
    world.finaleWorld(
      layer,
      buildFinaleWorldSnapshot(finale, {
        fragmentCap: d.CONFIG.finale.fragmentCap,
        stageAccents: d.STAGES.map((entry) => entry.accent),
        groundY: d.CONFIG.world.groundY,
        perfectColor: d.CONFIG.colors.perfect,
        relicColors: [d.CONFIG.colors.boss, d.CONFIG.colors.armoredShield, d.CONFIG.colors.bomber, "#b06cff"],
        ...(blade ? { blade: { x: blade.x, y: blade.y } } : {}),
      }),
    );
  };
  const sceneEffects = (voidActive: boolean) => {
    const hazards = shows("hazards");
    return buildSceneEffectsSnapshot({
      voidActive,
      enemies: services.capturePolicy().actors === "exclude" || !hazards ? [] : state.enemies().map(projectSceneBoss),
      platforms: (hazards ? stage.platforms : []).map((platform) => ({
        x: platform.x,
        y: platform.y,
        w: platform.w,
        h: platform.h,
        ...(platform.arenaPlatId === undefined ? {} : { arenaPlatId: platform.arenaPlatId }),
        crackT: platform.crackT ?? 0,
        ...(platform.crackMax === undefined ? {} : { crackMax: platform.crackMax }),
        ...(typeof platform.crackColor === "string" ? { crackColor: platform.crackColor } : {}),
      })),
      walls: (hazards ? state.temporaryWalls() : []).map((wall) => ({
        x: wall.x,
        y: wall.y,
        w: wall.w,
        life: wall.life,
        maxLife: wall.maxLife,
      })),
      slowZones: hazards ? state.slowZones() : [],
      width,
      height,
      groundY: d.CONFIG.world.groundY,
      timeMilliseconds: d.CLOCK.sim * 1000,
      lowGraphics: d.GFX.low,
      highContrast: d.A11Y.highContrast,
      darkTheme: d.THEME.dark,
      ink: d.THEME.ink,
      defaultZoneWidth: d.CONFIG.warden.zoneW,
      colors: d.CONFIG.colors,
      seamLife: d.CONFIG.aldric.seamLife,
      trailLife: d.CONFIG.warden.trailLife || 1,
    });
  };
  const entityLayer = () => {
    const run = state.run();
    return buildEntityLayerSnapshot({
      enemies: presentationEnemies(),
      sandbox: run.mode === "sandbox",
      player: services.capturePolicy().actors === "exclude" ? undefined : state.player(),
      formatLabel: formatEnemyLabel,
      drawTransformation: (context, enemy) => {
        if (isBossPresentationActor(enemy)) d.drawBossTransformationWorld(context, enemy);
      },
      drawStatus: drawEnemyStatus,
    });
  };
  const raceGhost = createRaceGhostLayer();
  const drawRaceGhost = (): void => {
    const figure = own("raceGhost")?.raceFigure?.();
    if (figure === undefined) return;
    raceGhost.draw(canvas, (layer) => {
      figure.player.draw(layer);
      figure.blade.draw(layer, figure.player);
    });
  };
  const drawEnvironment = (): void => {
    const snapshot = state.environment?.();
    if (snapshot === undefined || !shows("environment")) return;
    renderEnvironmentLayer(canvas, snapshot, state.enemies(), {
      highContrast: d.A11Y.highContrast,
      reducedMotion: d.A11Y.reducedMotion,
      lowGraphics: d.GFX.low,
      flashScale: d.A11Y.flashScale,
      timeSeconds: d.CLOCK.sim,
      audioEnabled: true,
    });
  };

  const sceneInput = (
    stageId: string,
    timeSeconds: number,
    playerWorldX: number,
    view: WorldBounds,
    camera: WorldCamera,
  ): SceneDrawInput => ({ stageId, camera, playerWorldX, worldWidth: width, view, timeSeconds });

  let lastCamera: WorldCamera | undefined;
  const renderWorld = (): WorldCamera => {
    lastCamera = renderWorldLayers();
    return lastCamera;
  };
  const renderWorldLayers = (): WorldCamera => {
    const run = state.run();
    const actorsIncluded = services.capturePolicy().actors === "include";
    const physicalPlayer = state.player();
    const player = actorsIncluded && shows("player") ? physicalPlayer : undefined;
    const blade = actorsIncluded && shows("blade") ? state.blade() : undefined;
    // The player's figure is what the blade hangs from, so a hidden figure still holds a shown blade.
    const bladeHolder = actorsIncluded ? physicalPlayer : undefined;
    const backdrop = shows("backdrop");
    const biome = backdrop && isBiomeRunMode(run.mode);
    const voidActive = !!run.voidScroll && (run.voidScroll.active || run.voidScroll.frozen);
    return renderWorldFrame({
      canvas,
      width,
      height,
      screen: services.screenRectangle(),
      zoom: state.zoom(),
      // The camera's shake is felt by the one playing; a watcher sees the run held steady.
      shake: shownTo("screenShake", viewer) ? state.shake() : 0,
      playing: state.screen() === "playing",
      random: d.cosmeticRandom,
      biome,
      debug: debugShown(),
      timeSeconds: d.CLOCK.sim,
      reducedMotion: d.A11Y.reducedMotion,
      stage: stage.current,
      playerX: physicalPlayer?.x ?? width / 2,
      sceneEffects: sceneEffects(voidActive),
      enemies: entityLayer(),
      player: player ? { x: player.x, y: player.y, halfWidth: player.hw, halfHeight: player.hh } : undefined,
      entityOptions: {
        darkTheme: d.THEME.dark,
        sandbox: run.mode === "sandbox",
        buffColors: d.CONFIG.colors,
        font: (size, bold) => d.UI.font(size, bold),
      },
      floaterTextScale: d.UI.density.textScale,
      floaters:
        actorsIncluded && shows("effects")
          ? state.floaters().map((item) => ({
              x: item.x,
              y: item.y,
              text: item.text,
              color: item.col || "#000",
              life: item.life,
              big: item.big,
            }))
          : [],
      brokenPlatforms: shows("platforms") ? (run._arenaBroken ?? []) : [],
      platforms: shows("platforms") ? stage.platforms : [],
      projectiles: actorsIncluded && shows("projectiles") ? state.projectiles() : [],
      setEffectView: (bounds) => {
        d.FX.setViewRect(bounds);
      },
      drawBackdrop: (_value, time, playerX, bounds, camera) => {
        if (!backdrop) return;
        const stageId = stage.current.id;
        // The world is showing this stage: its painted background may load now,
        // and the stages a run has left give their decoded layers back.
        d.Scenes.show(stageId);
        if (!d.Scenes.opaque(stageId)) d.Backdrop.draw(canvas, stage.current, time, playerX, bounds);
        d.Scenes.drawBack(canvas, sceneInput(stageId, time, playerX, bounds, camera));
      },
      drawBackdropFront: (bounds, camera) => {
        if (!backdrop) return;
        d.Scenes.drawFront(
          canvas,
          sceneInput(stage.current.id, d.CLOCK.sim, state.player()?.x ?? width / 2, bounds, camera),
        );
      },
      drawPlatform: (platform, _value, floor, bounds) => {
        d.Backdrop.platform(canvas, platform, stage.current, floor, bounds);
      },
      drawFinale: drawFinaleWorld,
      tutorialActive: actorsIncluded && run.mode === "tutorial" && own("tutorialCard")?.tutorial.active === true,
      drawTutorialGhost: () => {
        own("tutorialCard")?.tutorial.drawGhost();
      },
      // Every player and blade, in slot order: the first player's are the ones above. A race's figure goes behind.
      drawPlayer: () => {
        if (actorsIncluded) drawRaceGhost();
        if (player === undefined) return;
        for (const each of state.players()) if (each.departed !== true) each.draw(canvas);
      },
      drawBlade: () => {
        if (blade === undefined || bladeHolder === undefined) return;
        const holders = state.players();
        state.blades().forEach((each, slot) => {
          const holder = holders[slot];
          if (holder?.departed === true) return;
          if (holder !== undefined) each.draw(canvas, holder);
        });
      },
      drawEffects: () => {
        if (actorsIncluded && shows("effects")) d.FX.draw(canvas);
      },
      drawEnvironment,
      drawDebug: drawPantheonDebug,
    });
  };

  /** On touch, top-right HUD cards and toasts rest below the on-screen pause control. */
  const touchClearTop = ({ dependencies: { Input } }: PlayerPresentationServices): number | undefined => {
    if (!Input.touchActive()) return undefined;
    const pause = Input.touchLayout().pause;
    return pause.y + pause.r + d.UI.t.space.sm;
  };
  const coach = createTrainingCoachPresentation();
  /** The exercise on screen, read once per HUD frame for the strip and the coach. */
  const currentExercise = ({ tutorial }: PlayerPresentationServices) => {
    if (!tutorial.active) return undefined;
    const view = tutorial.step();
    return {
      teaching: trainingExercise(tutorial.session(), { title: view.t, goal: view.d, final: view.final === true }),
      progress: view.prog(),
      completing: tutorial.doneT > 0,
    };
  };
  const drawTutorialCard = (
    exercise: NonNullable<ReturnType<typeof currentExercise>>,
    player: PlayerPresentationServices,
  ): WorldRect => {
    const { Input, PAD } = player.dependencies;
    const keys = promptLabels(exercise.teaching.controls, promptDevice(Input.mode), padPromptLabel(PAD));
    return world.tutorialCard(
      buildTutorialCardSnapshot(
        { ...exercise.teaching, bossPractice: exercise.teaching.kind === "boss" },
        keys,
        exercise.progress,
        player.tutorial.doneT,
        touchClearTop(player),
      ),
    );
  };
  const drawTraining = (): void => {
    const run = state.run();
    const mode = run.mode === "tutorial" ? "tutorial" : run.mode === "playground" ? "playground" : "other";
    const player = own("coachMarks");
    if (mode === "other" || player === undefined) return;
    const { Input, PAD } = player.dependencies;
    const exercise = mode === "tutorial" ? currentExercise(player) : undefined;
    const lessonCard = exercise ? drawTutorialCard(exercise, player) : undefined;
    const frame = coach.frame({
      mode,
      run,
      ...(run.pgArena === undefined ? {} : { arena: run.pgArena }),
      deltaSeconds: state.lastUiDelta(),
      reducedMotion: d.A11Y.reducedMotion,
      inputMode: Input.mode,
      padLabel: padPromptLabel(PAD),
      camera: lastCamera,
      player: state.player(),
      enemies: state.enemies().filter((enemy) => !enemy.dead),
      bladeReach: d.CONFIG.players[0].blade.aimRadius + d.CONFIG.players[0].blade.length,
      ...(exercise ? { exercise } : {}),
      lessonCard,
      touchLayout: Input.touchActive() ? Input.touchLayout() : undefined,
      callouts: player.trainingCallouts.drain(),
    });
    world.coachMarks(frame);
  };
  const drawHud = (): void => {
    if (!state.player() || !shows("indicators")) return;
    indicators.lowHealthScreen();
    indicators.hud();
    drawTraining();
  };

  return Object.freeze({
    renderWorld,
    drawHud,
    advanceHudFrame(deltaSeconds: number): void {
      const player = state.player();
      if (!player) return;
      state.advanceHud({
        hpFraction: Math.max(0, Math.min(1, player.hp / player.maxHp)),
        multiplier: state.run().mult,
        deltaSeconds,
      });
    },
    completeHudFrame(deltaSeconds: number): void {
      // Boss flash stays on its existing actor codec owner; no duplicate HUD field.
      const boss = state.enemies().find((enemy) => enemy.isBoss);
      if (boss && boss._phaseFlashT > 0) boss._phaseFlashT = Math.max(0, boss._phaseFlashT - deltaSeconds);
    },
    drawAchievementToast(deltaSeconds: number, held = false): void {
      const player = own("achievementToast");
      if (player === undefined) return;
      const { ACH, achievementToastPersistence } = player.dependencies;
      const snapshot = player.achievementToast.step(deltaSeconds, {
        held,
        pending: ACH.pending,
        rarities: ACH.RARITY,
        commonRarity: ACH.RARITY.common,
        categories: ACH.CATS,
        markSeen: achievementToastPersistence.markSeen,
        save: achievementToastPersistence.save,
        shardsFor: (achievement) => {
          const source = ACH.byId(achievement.id);
          return source ? ACH.shardsFor(source) : 0;
        },
        coinsFor: (achievement) => {
          const source = ACH.byId(achievement.id);
          return source ? ACH.coinsFor(source) : 0;
        },
      });
      if (snapshot) {
        const screen = state.screen();
        const placement = screen === "playing" ? "hud" : isSheetScreen(screen) ? "sheet-footer" : "corner";
        const clearTop = touchClearTop(player);
        world.achievementToast({
          ...snapshot,
          placement,
          ...(screen === "shop" ? { shopSheet: true } : {}),
          ...(clearTop === undefined ? {} : { clearTop }),
        });
      }
    },
    drawTouchControls(): void {
      const player = own("touchControls");
      if (player === undefined) return;
      const { Input, PROFILE, profileStatsPersistence } = player.dependencies;
      const onboarding = player.touchOnboarding?.step(state.lastUiDelta(), !!PROFILE.stat("touchOnboarded")) ?? {
        alpha: 0,
        completed: false,
      };
      if (onboarding.completed) profileStatsPersistence.add("touchOnboarded", 1);
      world.touchControls(
        buildTouchControlsSnapshot({
          layout: Input.touchLayout(),
          joystick: Input.joy,
          held: Object.fromEntries(
            Object.entries(Input.btnHeld).filter((entry): entry is [string, boolean] => entry[1] !== undefined),
          ),
          ...(Input.touchAim && Input.stickAim ? { aim: Input.stickAim } : {}),
          onboardingAlpha: onboarding.alpha,
        }),
      );
    },
    drawWaveBanner: indicators.waveBanner,
    drawStageBanner: indicators.stageBanner,
    drawReticle: indicators.reticle,
  });
}

function isBossPresentationActor(enemy: VisualEnemySource): enemy is VisualEnemySource & BossPresentationActor {
  return (
    "facing" in enemy &&
    typeof enemy.facing === "number" &&
    "bossName" in enemy &&
    typeof enemy.bossName === "string" &&
    "presentationId" in enemy &&
    typeof enemy.presentationId === "string"
  );
}

type DrawableEnemy = GameEnemy & {
  draw(canvas: CanvasRenderingContext2D, player: unknown): void;
  drawRear?: (canvas: CanvasRenderingContext2D) => void;
};

export function isDrawableEnemy(enemy: GameEnemy): enemy is DrawableEnemy {
  return "draw" in enemy && typeof enemy.draw === "function";
}

export function projectPresentationEnemy(enemy: DrawableEnemy): PresentationEnemy {
  return {
    x: enemy.x,
    y: enemy.y,
    hw: enemy.hw,
    hh: enemy.hh,
    radius: enemy.radius,
    color: enemy.color,
    spawnT: enemy.spawnT,
    flash: enemy.flash,
    dead: enemy.dead,
    buffs: enemy.buffs,
    kind: enemy.kind,
    enraged: enemy.enraged,
    variantName: enemy.variantName,
    affixes: enemy.affixes,
    bleedStacks: enemy.bleedStacks,
    burnT: enemy.burnT,
    markT: enemy.markT,
    bossName: enemy.bossName,
    epithet: enemy.epithet,
    openingLine: enemy.openingLine,
    presentationId: enemy.presentationId,
    facing: enemy.facing,
    cinematicPose: !!enemy.cinematicPose,
    draw: (canvas, player) => {
      enemy.draw(canvas, player);
    },
    ...(enemy.drawRear === undefined
      ? {}
      : {
          drawRear: (canvas: CanvasRenderingContext2D) => {
            enemy.drawRear?.(canvas);
          },
        }),
  };
}

type BossZone = Readonly<{
  x: number;
  w?: number;
  kind?: string;
  on?: boolean;
  arming?: boolean;
  warn?: boolean;
  warnK?: number;
  life?: number;
  maxLife?: number;
  dir?: number;
  nextOn?: boolean;
}>;

function projectBossZones(enemy: GameEnemy): readonly BossZone[] {
  const source = zonesOf(enemy);
  if (!Array.isArray(source)) return [];
  const zones: readonly unknown[] = source;
  return zones.flatMap((zone): readonly BossZone[] => {
    if (!isObject(zone) || !("x" in zone) || typeof zone.x !== "number") return [];
    return [
      {
        x: zone.x,
        ...("w" in zone && typeof zone.w === "number" ? { w: zone.w } : {}),
        ...("kind" in zone && typeof zone.kind === "string" ? { kind: zone.kind } : {}),
        ...("on" in zone && typeof zone.on === "boolean" ? { on: zone.on } : {}),
        ...("arming" in zone && typeof zone.arming === "boolean" ? { arming: zone.arming } : {}),
        ...("warn" in zone && typeof zone.warn === "boolean" ? { warn: zone.warn } : {}),
        ...("warnK" in zone && typeof zone.warnK === "number" ? { warnK: zone.warnK } : {}),
        ...("life" in zone && typeof zone.life === "number" ? { life: zone.life } : {}),
        ...("maxLife" in zone && typeof zone.maxLife === "number" ? { maxLife: zone.maxLife } : {}),
        ...("dir" in zone && typeof zone.dir === "number" ? { dir: zone.dir } : {}),
        ...("nextOn" in zone && typeof zone.nextOn === "boolean" ? { nextOn: zone.nextOn } : {}),
      },
    ];
  });
}

function zonesOf(value: object): unknown {
  return "zones" in value ? value.zones : undefined;
}

function zoneColorOf(value: object): string | undefined {
  return "zoneColor" in value && typeof value.zoneColor === "string" ? value.zoneColor : undefined;
}

export function projectSceneBoss(enemy: GameEnemy): SceneBoss {
  const zoneColor = zoneColorOf(enemy);
  return {
    bossId: enemy.bossId,
    color: enemy.color,
    ...(enemy.isBoss === undefined ? {} : { isBoss: enemy.isBoss }),
    ...(enemy.isMiniBoss === undefined ? {} : { isMiniBoss: enemy.isMiniBoss }),
    ...(zoneColor === undefined ? {} : { zoneColor }),
    zones: projectBossZones(enemy),
  };
}

/** The live world, as the indicators read it. */
function liveIndicatorState(state: WorldPresentationState, stage: WorldPresentationServices["stage"]) {
  return Object.freeze<WorldIndicatorState>({
    run: state.run,
    player: state.player,
    blade: state.blade,
    players: state.players,
    blades: state.blades,
    enemies: state.enemies,
    bossIntro: state.bossIntro,
    bannerSeconds: state.bannerSeconds,
    stage: () => stage,
    hud: state.hud,
    hudClockSeconds: state.hudClockSeconds,
    deltaSeconds: state.lastUiDelta,
    ...(state.teamNotice ? { teamNotice: state.teamNotice } : {}),
  });
}
