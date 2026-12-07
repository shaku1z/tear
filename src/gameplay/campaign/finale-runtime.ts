import type { PreparedVictory } from "../run/outcome-planner";
import type {
  FinaleBladeSegment,
  FinaleController,
  FinaleIntent,
  FinaleStartInput,
  FinaleState,
  FinaleTick,
} from "./finale-controller";
import { parseFinaleSnapshot, type FinaleSnapshot } from "./finale-snapshot";
import { isObject } from "../../domain/records";

/** Structural state owner shared by the live application and detached runtimes. */
export interface FinaleRuntimeState {
  finale: FinaleState | null;
  finaleController: FinaleController;
  resetFinale(): void;
  syncFinale(): FinaleState | null;
}

export interface FinaleIntentPorts {
  beginLifecycle(): void;
  clearCombat(): void;
  freezeVoid(): void;
  worldZoom(value: number): void;
  finalBlade(active: boolean, restoredTrail: boolean): void;
  ring(x: number, y: number, radius: number, color: string): void;
  burst(x: number, y: number, dx: number, dy: number, count: number, color: string): void;
  flash(amount: number): void;
  shake(amount: number): void;
  vibrate(pattern: readonly number[]): void;
  sound(cue: "final-cut" | "final-relic" | "final-restore" | "final-silence", index: number): void;
  restoreStageZero(): void;
  restorePlayer(xMin: number, xMax: number, yMax: number, vy: number): void;
  voidMix(amount: number, duration: number): void;
  musicDuck(amount: number, duration: number): void;
  win(campaign: boolean): void;
}

export function dispatchFinaleIntents(intents: readonly FinaleIntent[], ports: FinaleIntentPorts): void {
  for (const intent of intents) {
    switch (intent.type) {
      case "begin-finale-lifecycle":
        ports.beginLifecycle();
        break;
      case "clear-combat":
        ports.clearCombat();
        break;
      case "freeze-void":
        ports.freezeVoid();
        break;
      case "world-zoom":
        ports.worldZoom(intent.value);
        break;
      case "final-blade":
        ports.finalBlade(intent.active, intent.restoredTrail === true);
        break;
      case "ring":
        ports.ring(intent.x, intent.y, intent.radius, intent.color);
        break;
      case "burst":
        ports.burst(intent.x, intent.y, intent.dx, intent.dy, intent.count, intent.color);
        break;
      case "flash":
        ports.flash(intent.amount);
        break;
      case "shake":
        ports.shake(intent.amount);
        break;
      case "vibrate":
        ports.vibrate(intent.pattern);
        break;
      case "sound":
        ports.sound(intent.cue, intent.index ?? 0);
        break;
      case "restore-stage-zero":
        ports.restoreStageZero();
        break;
      case "set-player-restoration":
        ports.restorePlayer(intent.xMin, intent.xMax, intent.yMax, intent.vy);
        break;
      case "void-mix":
        ports.voidMix(intent.amount, intent.duration);
        break;
      case "music-duck":
        ports.musicDuck(intent.amount, intent.duration);
        break;
      case "win-run":
        ports.win(intent.campaign);
        break;
    }
  }
}

export interface FinaleRunState {
  readonly mode: string;
  readonly _victoryPrepared?: PreparedVictory;
  readonly finalBossDeath?: Readonly<{ x: number; y: number }>;
  readonly score: number;
  readonly runTime: number;
}

export interface FinaleActorState {
  readonly x: number;
  readonly y: number;
}

export interface FinaleBladeState {
  readonly tipVX?: number;
  readonly tipVY?: number;
}

export type { FinaleBladeSegment };

export interface FinaleRuntimeOptions {
  readonly runtime: FinaleRuntimeState;
  readonly run: () => FinaleRunState | null;
  readonly player: () => FinaleActorState;
  readonly blade: () => FinaleBladeState;
  readonly intents: FinaleIntentPorts;
  /** Opens the epilogue card over the world (`epilogueBeat`), when the restoration is done. */
  readonly openEpilogue: () => void;
  readonly prepareVictory: (campaign: boolean, persistFinale: boolean) => PreparedVictory;
  readonly win: (campaign: boolean) => void;
  readonly formatTime: (seconds: number) => string;
  readonly viewport: Readonly<{ width: number; height: number }>;
  readonly perfectColor: () => string;
  readonly reducedMotion: () => boolean;
  readonly lowGraphics: () => boolean;
  /** Receives each non-empty immutable outward-intent batch before its adapters are invoked. */
  readonly observeIntents?: (intents: readonly FinaleIntent[]) => void;
}

/** What one combat-step tick hands the finale: the players' blades, whether they stand and whether one threw. */
export type FinaleStepInput = Omit<FinaleTick, "viewportWidth">;

export interface FinaleRuntimeApi {
  /** Ends a finale in progress without winning (a quit or a new run), and returns the world's mix. */
  readonly cancel: () => void;
  /** Forgets a finale without any outward effect: the run it belonged to is gone. */
  readonly clear: () => void;
  /** The finale in progress as world data, or null. */
  readonly capture: () => FinaleSnapshot | null;
  /**
   * Checks a saved finale against this world's configuration and returns its installer, or undefined for
   * none. Nothing changes until `install` runs, so a host can check a whole candidate world first.
   */
  readonly stage: (value: unknown, candidateController?: FinaleController) => { install(): void } | undefined;
  readonly severAnchor: (assisted: boolean) => boolean;
  /** One simulation tick of the finale, from the live combat step. */
  readonly step: (input: FinaleStepInput) => void;
  readonly start: (death?: Readonly<{ x: number; y: number }>, recovered?: boolean) => void;
}

const freezeData = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    for (const entry of value) freezeData(entry);
    return Object.freeze(value);
  }
  if (isObject(value)) {
    for (const entry of Object.values(value)) freezeData(entry);
    return Object.freeze(value);
  }
  return value;
};

/** Host-neutral finale composition used by the browser and detached worlds. */
export function createFinaleRuntime(options: FinaleRuntimeOptions): FinaleRuntimeApi {
  // What the finale in progress was started with: saved beside its state, so a restored one checks its anchors.
  let started: FinaleStartInput | null = null;
  const dispatch = (intents: readonly FinaleIntent[]): void => {
    if (intents.length > 0) options.observeIntents?.(freezeData(structuredClone(intents)) as readonly FinaleIntent[]);
    dispatchFinaleIntents(intents, options.intents);
  };
  const velocityComponent = (value: number | null | undefined, fallback: number): number =>
    value == null || value === 0 || Number.isNaN(value) ? fallback : value;
  const velocity = (): Readonly<{ x: number; y: number }> => {
    const blade = options.blade();
    return { x: velocityComponent(blade.tipVX, 0), y: velocityComponent(blade.tipVY, -1) };
  };
  const forget = (): void => {
    options.runtime.resetFinale();
    started = null;
  };

  const api: FinaleRuntimeApi = {
    cancel: () => {
      if (options.runtime.finale === null) return;
      dispatch(options.runtime.finaleController.cancel());
      forget();
    },
    clear: forget,
    capture: () => {
      const state = options.runtime.finale;
      return started === null || state === null ? null : structuredClone({ version: 2, input: started, state });
    },
    stage: (value, candidateController) => {
      if (value === undefined || value === null) return undefined;
      const saved = parseFinaleSnapshot(value),
        controller = candidateController ?? options.runtime.finaleController.fork();
      const fresh = controller.start(saved.input).state;
      if (fresh === null) throw new TypeError("A finale needs an Adventure run");
      if (
        JSON.stringify(fresh.origin) !== JSON.stringify(saved.state.origin) ||
        fresh.anchors.some((anchor, index) => {
          const savedAnchor = saved.state.anchors[index];
          return (
            savedAnchor === undefined ||
            ["x", "y", "r", "depth"].some((key) => Reflect.get(anchor, key) !== Reflect.get(savedAnchor, key))
          );
        })
      )
        throw new TypeError("Finale anchors differ from source input/configuration");
      const state = structuredClone(saved.state);
      return {
        install() {
          controller.adopt(state, saved.input);
          options.runtime.finaleController = controller;
          options.runtime.syncFinale();
          started = structuredClone(saved.input);
        },
      };
    },
    severAnchor: (assisted: boolean) => {
      const controller = options.runtime.finaleController,
        before = controller.state?.severed ?? 0;
      dispatch(
        controller.sever(assisted, velocity(), options.perfectColor(), options.reducedMotion(), options.lowGraphics()),
      );
      options.runtime.syncFinale();
      return (controller.state?.severed ?? 0) > before;
    },
    step: (input) => {
      if (options.runtime.finale === null) return;
      const result = options.runtime.finaleController.step({ ...input, viewportWidth: options.viewport.width });
      options.runtime.syncFinale();
      if (result.epilogue) options.openEpilogue();
      if (result.done) forget();
      dispatch(result.intents);
    },
    start: (death?: Readonly<{ x: number; y: number }>, recovered = false) => {
      const run = options.run();
      if (run === null) return;
      if (run.mode !== "campaign") {
        options.win(false);
        return;
      }
      forget();
      const prepared =
        recovered && run._victoryPrepared !== undefined ? run._victoryPrepared : options.prepareVictory(true, true);
      const player = options.player();
      const input: FinaleStartInput = {
        campaign: true,
        recovered,
        ...(death === undefined ? {} : { death }),
        ...(run.finalBossDeath === undefined ? {} : { rememberedDeath: run.finalBossDeath }),
        prepared,
        player: { x: player.x, y: player.y },
        viewport: options.viewport,
        score: run.score,
        formattedTime: options.formatTime(run.runTime),
        perfectColor: options.perfectColor(),
        reducedMotion: options.reducedMotion(),
        lowGraphics: options.lowGraphics(),
      };
      const result = options.runtime.finaleController.start(input);
      options.runtime.syncFinale();
      if (result.state !== null) started = structuredClone(input);
      dispatch(result.intents);
    },
  };
  return Object.freeze(api);
}
