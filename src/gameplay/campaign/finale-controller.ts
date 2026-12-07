import { GameMath } from "../../domain/geometry";

export interface FinaleAnchor {
  x: number;
  y: number;
  r: number;
  depth: number;
  cut: boolean;
  auto?: boolean;
}
/**
 * The Adventure finale's phases, stepped one simulation tick at a time on the live combat step
 * (plans/active/CINEMATICS_OVERHAUL.md, "Finale"). The player plays through all of them.
 */
export type FinalePhase = "opening" | "cut" | "restoration" | "epilogue";

export interface FinaleState {
  readonly origin: Readonly<{ x: number; y: number }>;
  readonly anchors: FinaleAnchor[];
  severed: number;
  phase: FinalePhase;
  /** Ticks spent in the current phase. */
  age: number;
  /** Ticks since the last anchor was cut, in the cut phase; one is cut for the players once it reaches `cutAutoTicks`. */
  idle: number;
  relicProgress: number;
  relicSounds: number;
  restore: number;
  landed: boolean;
  cutFlash: number;
  restoring: boolean;
  restoredColor: boolean;
  restoredGravity: boolean;
  tearClosed: boolean;
  readonly prepared: Readonly<{ isNew: boolean }>;
}

/** Finale geometry, and its timing in simulation ticks (120 a second). */
export interface FinaleConfig {
  readonly anchorRadius: number;
  readonly worldZoom: number;
  /** The Source's death, its wound and the relics flying to the blade, as one beat the player already moves in. */
  readonly openingTicks: number;
  /** How long no anchor may be cut before one is cut for the players. */
  readonly cutAutoTicks: number;
  /** The pause between anchors cut for the players. */
  readonly cutAutoStepTicks: number;
  readonly cutSpeed: number;
  /** The least time colour and gravity take to return; it also waits for the players to land. */
  readonly restorationTicks: number;
}

/** What one tick of the finale reads from the world. */
export interface FinaleTick {
  /** Each player's blade tip this tick: the anchors are cut by the ordinary held or thrown blade. */
  readonly blades: readonly FinaleBladeSegment[];
  /** Whether every player stands on the ground. */
  readonly standing: boolean;
  /** Whether a player threw this tick: the epilogue card's hand-off, as on a chapter card. */
  readonly threw: boolean;
  /** Whether the epilogue card is still showing. */
  readonly epilogueShowing: boolean;
  readonly viewportWidth: number;
}

export interface FinaleBladeSegment {
  readonly previousX: number;
  readonly previousY: number;
  readonly x: number;
  readonly y: number;
  readonly speed: number;
}

/** What one tick of the finale did: its outward intents, whether the epilogue card opens, and whether it ended. */
export interface FinaleTickResult {
  readonly intents: readonly FinaleIntent[];
  readonly epilogue: boolean;
  readonly done: boolean;
}

export type FinaleIntent =
  | Readonly<{ type: "begin-finale-lifecycle" }>
  | Readonly<{ type: "burst"; x: number; y: number; dx: number; dy: number; count: number; color: string }>
  | Readonly<{ type: "clear-combat" }>
  | Readonly<{ type: "final-blade"; active: boolean; restoredTrail?: boolean }>
  | Readonly<{ type: "flash"; amount: number }>
  | Readonly<{ type: "freeze-void" }>
  | Readonly<{ type: "music-duck"; amount: number; duration: number }>
  | Readonly<{ type: "restore-stage-zero" }>
  | Readonly<{ type: "ring"; x: number; y: number; radius: number; color: string }>
  | Readonly<{ type: "set-player-restoration"; xMin: number; xMax: number; yMax: number; vy: number }>
  | Readonly<{ type: "sound"; cue: "final-cut" | "final-relic" | "final-restore" | "final-silence"; index?: number }>
  | Readonly<{ type: "shake"; amount: number }>
  | Readonly<{ type: "vibrate"; pattern: readonly number[] }>
  | Readonly<{ type: "void-mix"; amount: number; duration: number }>
  | Readonly<{ type: "world-zoom"; value: number }>
  | Readonly<{ type: "win-run"; campaign: boolean }>;

export interface FinaleStartInput {
  readonly campaign: boolean;
  readonly recovered: boolean;
  readonly death?: Readonly<{ x: number; y: number }>;
  readonly rememberedDeath?: Readonly<{ x: number; y: number }>;
  readonly prepared: Readonly<{ isNew: boolean }>;
  readonly player: Readonly<{ x: number; y: number }>;
  readonly viewport: Readonly<{ width: number; height: number }>;
  readonly score: number;
  readonly formattedTime: string;
  readonly perfectColor: string;
  readonly reducedMotion?: boolean;
  readonly lowGraphics?: boolean;
}

/** How much of a cut's flash fades each tick: all of it in 0.4 s. */
const CUT_FLASH_FADE = 1 / 48;

export class FinaleController {
  state: FinaleState | null = null;
  private perfectColor = "#fff";
  private reducedMotion = false;
  private lowGraphics = false;

  constructor(private readonly config: FinaleConfig) {}

  /** Fresh controller with the same world-owned tuning; no transition or outward effect. */
  fork(): FinaleController {
    return new FinaleController(this.config);
  }

  anchors(x: number, y: number, viewport: Readonly<{ width: number; height: number }>): FinaleAnchor[] {
    const centerX = Math.max(270, Math.min(x, viewport.width - 270));
    const centerY = Math.max(280, Math.min(y, viewport.height - 310));
    const radius = this.config.anchorRadius;
    return [
      { x: centerX - 168, y: centerY - 72, r: radius, depth: 0.62, cut: false },
      { x: centerX + 174, y: centerY + 34, r: radius, depth: 0.82, cut: false },
      { x: centerX + 8, y: centerY - 174, r: radius, depth: 1, cut: false },
    ];
  }

  start(input: FinaleStartInput): Readonly<{ state: FinaleState | null; intents: readonly FinaleIntent[] }> {
    if (!input.campaign) return { state: null, intents: [{ type: "win-run", campaign: false }] };
    const origin = input.death ??
      input.rememberedDeath ?? { x: input.viewport.width / 2, y: input.viewport.height * 0.42 };
    this.perfectColor = input.perfectColor;
    this.reducedMotion = input.reducedMotion === true;
    this.lowGraphics = input.lowGraphics === true;
    const state: FinaleState = {
      origin: { x: origin.x, y: origin.y },
      anchors: this.anchors(input.player.x, input.player.y, input.viewport),
      severed: 0,
      phase: "opening",
      age: 0,
      idle: 0,
      relicProgress: 0,
      relicSounds: 0,
      restore: 0,
      landed: false,
      cutFlash: 0,
      restoring: false,
      restoredColor: false,
      restoredGravity: false,
      tearClosed: false,
      prepared: input.prepared,
    };
    this.state = state;
    return {
      state,
      intents: [
        { type: "begin-finale-lifecycle" },
        { type: "clear-combat" },
        { type: "freeze-void" },
        { type: "world-zoom", value: this.config.worldZoom },
        { type: "final-blade", active: true, restoredTrail: true },
        { type: "sound", cue: "final-silence" },
      ],
    };
  }

  /** Restores the presentation choices a saved finale was started with, for a restored world. */
  adopt(state: FinaleState, input: FinaleStartInput): void {
    this.state = state;
    this.perfectColor = input.perfectColor;
    this.reducedMotion = input.reducedMotion === true;
    this.lowGraphics = input.lowGraphics === true;
  }

  sever(
    auto: boolean,
    velocity: Readonly<{ x: number; y: number }>,
    perfectColor: string,
    reducedMotion: boolean,
    lowGraphics: boolean,
  ): readonly FinaleIntent[] {
    const state = this.state;
    if (!state || state.severed >= state.anchors.length) return [];
    const anchor = state.anchors[state.severed];
    if (!anchor) return [];
    anchor.cut = true;
    anchor.auto = auto;
    state.severed++;
    state.idle = auto ? this.config.cutAutoTicks - this.config.cutAutoStepTicks : 0;
    state.cutFlash = 1;
    state.restoredColor = state.severed >= 1;
    state.restoredGravity = state.severed >= 2;
    state.tearClosed = state.severed >= 3;
    return [
      { type: "ring", x: anchor.x, y: anchor.y, radius: 18, color: perfectColor },
      {
        type: "burst",
        x: anchor.x,
        y: anchor.y,
        dx: velocity.x || 0,
        dy: velocity.y || -1,
        count: lowGraphics ? 7 : 14,
        color: perfectColor,
      },
      { type: "flash", amount: 0.1 + state.severed * 0.035 },
      { type: "shake", amount: (reducedMotion ? 0.2 : 1) * (3 + state.severed * 2) },
      { type: "sound", cue: "final-cut", index: state.severed - 1 },
      { type: "vibrate", pattern: state.severed === 3 ? [24, 34, 62] : [18, 24, 34] },
    ];
  }

  tryBladeCut(blade: FinaleBladeSegment): readonly FinaleIntent[] {
    const state = this.state,
      anchor = state?.anchors[state.severed];
    if (state?.phase !== "cut" || !anchor || blade.speed < this.config.cutSpeed) return [];
    const vx = blade.x - blade.previousX,
      vy = blade.y - blade.previousY,
      wx = anchor.x - blade.previousX,
      wy = anchor.y - blade.previousY;
    const lengthSquared = vx * vx + vy * vy;
    const amount = lengthSquared <= 0 ? 0 : Math.max(0, Math.min((wx * vx + wy * vy) / lengthSquared, 1));
    const dx = anchor.x - (blade.previousX + vx * amount),
      dy = anchor.y - (blade.previousY + vy * amount);
    return GameMath.hypot(dx, dy) <= anchor.r
      ? this.sever(false, { x: vx, y: vy }, this.perfectColor, this.reducedMotion, this.lowGraphics)
      : [];
  }

  /** One simulation tick of the finale. */
  step(tick: FinaleTick): FinaleTickResult {
    const state = this.state;
    if (!state) return { intents: [], epilogue: false, done: false };
    const intents: FinaleIntent[] = [];
    let epilogue = false;
    state.age++;
    state.cutFlash = Math.max(0, state.cutFlash - CUT_FLASH_FADE);
    if (state.phase === "opening") {
      state.relicProgress = Math.min(1, state.age / this.config.openingTicks);
      const target = Math.min(4, Math.floor(state.relicProgress * 4.2));
      while (state.relicSounds < target)
        intents.push({ type: "sound", cue: "final-relic", index: state.relicSounds++ });
      if (state.relicProgress >= 1) this.enter(state, "cut");
    } else if (state.phase === "cut") {
      for (const blade of tick.blades) intents.push(...this.tryBladeCut(blade));
      state.idle++;
      if (state.severed < state.anchors.length && state.idle >= this.config.cutAutoTicks)
        intents.push(...this.sever(true, { x: 0, y: -1 }, this.perfectColor, this.reducedMotion, this.lowGraphics));
      if (state.severed >= state.anchors.length) intents.push(...this.beginRestoration(state, tick.viewportWidth));
    } else if (state.phase === "restoration") {
      state.restore = Math.min(1, state.age / this.config.restorationTicks);
      if (tick.standing) state.landed = true;
      if (state.restore >= 1 && state.landed) {
        this.enter(state, "epilogue");
        epilogue = true;
      }
    } else if (tick.threw || !tick.epilogueShowing) {
      return { intents: [...intents, ...this.complete()], epilogue: false, done: true };
    }
    return { intents, epilogue, done: false };
  }

  private enter(state: FinaleState, phase: FinalePhase): void {
    state.phase = phase;
    state.age = 0;
    state.idle = 0;
  }

  private beginRestoration(state: FinaleState, viewportWidth: number): readonly FinaleIntent[] {
    this.enter(state, "restoration");
    state.restoring = true;
    state.restore = 0;
    return [
      { type: "restore-stage-zero" },
      { type: "freeze-void" },
      { type: "world-zoom", value: 1 },
      { type: "set-player-restoration", xMin: 20, xMax: viewportWidth - 20, yMax: 220, vy: 35 },
      { type: "sound", cue: "final-restore" },
    ];
  }

  complete(): readonly FinaleIntent[] {
    this.state = null;
    return [
      { type: "final-blade", active: false },
      { type: "win-run", campaign: true },
    ];
  }
  cancel(): readonly FinaleIntent[] {
    return [
      { type: "final-blade", active: false },
      { type: "void-mix", amount: 0, duration: 0.2 },
      { type: "music-duck", amount: 1, duration: 0.25 },
    ];
  }
}
