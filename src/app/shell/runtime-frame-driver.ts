import type { FrameClock } from "../../platform/background-clock";

export interface AnimationFrameSource {
  requestAnimationFrame(callback: FrameRequestCallback): number;
  cancelAnimationFrame(handle: number): void;
}

export interface RuntimeFrame {
  readonly timestampMs: number;
  readonly deltaSeconds: number;
  /** Unclamped requestAnimationFrame interval used only for pacing diagnostics. */
  readonly intervalSeconds: number;
  /** Stepped by the background clock while the browser draws no frames (the page cannot be seen). */
  readonly background: boolean;
}

/**
 * Frames for a page the browser has stopped drawing. While `active()` holds (a run another player's game
 * waits on), the clock steps the loop whenever no animation frame has come for `stallMilliseconds`.
 */
export interface BackgroundFrames {
  readonly clock: FrameClock;
  readonly active: () => boolean;
  readonly stallMilliseconds?: number;
}

export type RuntimeFrameCallback = (frame: RuntimeFrame) => void;

/** Receives the error a frame threw, after the loop has stopped. */
export type RuntimeFrameFaultHandler = (error: unknown) => void;

export class RuntimeFrameDriver {
  readonly #source: AnimationFrameSource;
  readonly #onFault: RuntimeFrameFaultHandler;
  readonly #maximumDeltaSeconds: number;
  readonly #background: BackgroundFrames | undefined;
  #handle: number | null = null;
  #previousTimestamp: number | null = null;
  #step: ((timestampMs: number, background: boolean) => void) | null = null;
  #lastAnimationFrame = 0;
  #clockRunning = false;

  /**
   * A frame that throws stops the loop and goes to `onFault`: nothing draws or advances after it,
   * and the handler decides what the player sees. A driver cannot be made without a handler, so
   * no loop fails silently.
   */
  constructor(
    source: AnimationFrameSource,
    onFault: RuntimeFrameFaultHandler,
    maximumDeltaSeconds = 0.1,
    background?: BackgroundFrames,
  ) {
    if (!(maximumDeltaSeconds > 0) || !Number.isFinite(maximumDeltaSeconds)) {
      throw new RangeError("maximum frame delta must be finite and positive");
    }
    this.#source = source;
    this.#onFault = onFault;
    this.#maximumDeltaSeconds = maximumDeltaSeconds;
    this.#background = background;
  }

  get running(): boolean {
    return this.#handle !== null;
  }

  start(callback: RuntimeFrameCallback): void {
    if (this.running) return;
    const step = (timestampMs: number, background: boolean): void => {
      const previous = this.#previousTimestamp;
      this.#previousTimestamp = timestampMs;
      const rawDelta = previous === null ? 0 : Math.max(0, (timestampMs - previous) / 1_000);
      try {
        callback(
          Object.freeze({
            timestampMs,
            deltaSeconds: Math.min(rawDelta, this.#maximumDeltaSeconds),
            intervalSeconds: rawDelta,
            background,
          }),
        );
      } catch (error) {
        this.stop();
        this.#onFault(error);
        return;
      }
      // A background step leaves the pending animation frame in place: it runs when the page is drawn again.
      if (background || this.#handle === null) return;
      this.#lastAnimationFrame = timestampMs;
      this.#handle = this.#source.requestAnimationFrame(animationFrame);
      this.#syncClock();
    };
    const animationFrame: FrameRequestCallback = (timestampMs) => {
      step(timestampMs, false);
    };
    this.#step = step;
    this.#handle = this.#source.requestAnimationFrame(animationFrame);
  }

  /** Runs the background clock exactly while a running loop needs it. */
  #syncClock(): void {
    const background = this.#background;
    if (!background) return;
    const wanted = this.running && background.active();
    if (wanted === this.#clockRunning) return;
    this.#clockRunning = wanted;
    if (!wanted) {
      background.clock.stop();
      return;
    }
    background.clock.start((nowMilliseconds) => {
      if (!this.running || !background.active()) {
        this.#syncClock();
        return;
      }
      if (nowMilliseconds - this.#lastAnimationFrame < (background.stallMilliseconds ?? 100)) return;
      this.#step?.(nowMilliseconds, true);
    });
  }

  stop(): void {
    if (this.#handle !== null) this.#source.cancelAnimationFrame(this.#handle);
    this.#handle = null;
    this.#previousTimestamp = null;
    this.#step = null;
    this.#syncClock();
  }
}
