import { describe, expect, it, vi } from "vitest";
import { createBackgroundClock } from "../../src/platform/background-clock";

function host(withWorker: boolean) {
  const posted: unknown[] = [];
  let worker: { onmessage: (() => void) | null; postMessage: (value: unknown) => void } | undefined;
  class FakeWorker {
    onmessage: (() => void) | null = null;
    constructor() {
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- the test reaches the worker the clock made
      worker = this;
    }
    postMessage(value: unknown): void {
      posted.push(value);
    }
  }
  const timers = new Map<number, () => void>();
  let next = 1;
  return {
    posted,
    worker: () => worker,
    timers,
    host: {
      ...(withWorker ? { Worker: FakeWorker as unknown as typeof Worker } : {}),
      URL: { createObjectURL: () => "blob:clock" },
      Blob,
      performance: { now: () => 42 },
      setInterval: (handler: () => void) => {
        timers.set(next, handler);
        return next++ as unknown as ReturnType<typeof setInterval>;
      },
      clearInterval: (handle: ReturnType<typeof setInterval>) => {
        timers.delete(handle as unknown as number);
      },
    },
  };
}

describe("background clock", () => {
  it("ticks from a worker, which a hidden page does not slow", () => {
    const fake = host(true);
    const clock = createBackgroundClock(fake.host, 8);
    const tick = vi.fn();
    clock.start(tick);
    expect(fake.posted).toEqual([8]);
    fake.worker()?.onmessage?.();
    expect(tick).toHaveBeenCalledWith(42);
    clock.stop();
    fake.worker()?.onmessage?.();
    expect(fake.posted).toEqual([8, 0]);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(fake.timers.size).toBe(0);
  });

  it("falls back to the page's own timer where no worker may start", () => {
    const fake = host(false);
    const clock = createBackgroundClock(fake.host, 8);
    const tick = vi.fn();
    clock.start(tick);
    expect(fake.timers.size).toBe(1);
    for (const handler of fake.timers.values()) handler();
    expect(tick).toHaveBeenCalledWith(42);
    clock.stop();
    expect(fake.timers.size).toBe(0);
  });
});
