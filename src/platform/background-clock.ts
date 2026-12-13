/**
 * A clock that keeps ticking while the page is hidden.
 *
 * A browser stops animation frames in a background tab and in a window another window covers, and
 * slows page timers there to about once a second. A dedicated worker's timer is not slowed, and its
 * messages reach the page at its rate, so a run another player's game waits on (online lockstep)
 * can keep stepping from this clock while the page cannot be seen.
 */
export interface FrameClock {
  /** Calls `tick` with the page's clock (`performance.now()`) about every interval until `stop`. */
  start(tick: (nowMilliseconds: number) => void): void;
  stop(): void;
}

type IntervalHandle = ReturnType<typeof setInterval>;

interface ClockHost {
  readonly Worker?: typeof Worker;
  readonly URL: Pick<typeof URL, "createObjectURL">;
  readonly Blob: typeof Blob;
  readonly performance: Pick<Performance, "now">;
  setInterval(handler: () => void, milliseconds: number): IntervalHandle;
  clearInterval(handle: IntervalHandle): void;
}

/** The worker's whole program: a positive message starts an interval of that length, zero stops it. */
const WORKER_SOURCE =
  "let timer = 0; onmessage = (event) => { clearInterval(timer); timer = event.data > 0 ? setInterval(() => postMessage(0), event.data) : 0; };";

/** The page's own globals. */
function pageClockHost(): ClockHost {
  return {
    ...(typeof Worker === "undefined" ? {} : { Worker }),
    URL,
    Blob,
    performance,
    setInterval: (handler, milliseconds) => globalThis.setInterval(handler, milliseconds),
    clearInterval: (handle) => {
      globalThis.clearInterval(handle);
    },
  };
}

export function createBackgroundClock(host: ClockHost = pageClockHost(), intervalMilliseconds = 8): FrameClock {
  let worker: Worker | null | undefined;
  let fallback: IntervalHandle | null = null;
  let listener: ((nowMilliseconds: number) => void) | null = null;
  const ensureWorker = (): Worker | null => {
    if (worker !== undefined) return worker;
    try {
      const url = host.URL.createObjectURL(new host.Blob([WORKER_SOURCE], { type: "text/javascript" }));
      worker = host.Worker ? new host.Worker(url) : null;
    } catch {
      // A page that may not start workers (a strict frame policy) falls back to its own, slowed timer.
      worker = null;
    }
    if (worker)
      worker.onmessage = () => {
        listener?.(host.performance.now());
      };
    return worker;
  };
  return {
    start(tick) {
      listener = tick;
      const clock = ensureWorker();
      if (clock) clock.postMessage(intervalMilliseconds);
      else
        fallback ??= host.setInterval(() => {
          listener?.(host.performance.now());
        }, intervalMilliseconds);
    },
    stop() {
      listener = null;
      worker?.postMessage(0);
      if (fallback !== null) host.clearInterval(fallback);
      fallback = null;
    },
  };
}
