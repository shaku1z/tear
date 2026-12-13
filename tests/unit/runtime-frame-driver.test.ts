import { describe, expect, it } from "vitest";
import {
  RuntimeFrameDriver,
  type AnimationFrameSource,
  type RuntimeFrame,
} from "../../src/app/shell/runtime-frame-driver";
import type { FrameClock } from "../../src/platform/background-clock";

class ManualClock implements FrameClock {
  tick: ((now: number) => void) | null = null;
  start(tick: (now: number) => void): void {
    this.tick = tick;
  }
  stop(): void {
    this.tick = null;
  }
}

class ManualFrames implements AnimationFrameSource {
  readonly callbacks = new Map<number, FrameRequestCallback>();
  #next = 1;
  requestAnimationFrame(callback: FrameRequestCallback): number {
    const handle = this.#next++;
    this.callbacks.set(handle, callback);
    return handle;
  }
  cancelAnimationFrame(handle: number): void {
    this.callbacks.delete(handle);
  }
  fire(timestamp: number): void {
    const entry = [...this.callbacks.entries()][0];
    if (entry === undefined) throw new Error("no frame scheduled");
    this.callbacks.delete(entry[0]);
    entry[1](timestamp);
  }
}

function unexpectedFault(error: unknown): never {
  throw error;
}

describe("runtime frame driver", () => {
  it("normalizes and bounds browser frame deltas", () => {
    const source = new ManualFrames();
    const deltas: number[] = [],
      intervals: number[] = [];
    const driver = new RuntimeFrameDriver(source, unexpectedFault, 0.1);
    driver.start((frame) => {
      deltas.push(frame.deltaSeconds);
      intervals.push(frame.intervalSeconds);
    });
    source.fire(1_000);
    source.fire(1_016);
    source.fire(2_000);
    expect(deltas).toEqual([0, 0.016, 0.1]);
    expect(intervals).toEqual([0, 0.016, 0.984]);
  });

  it("starts idempotently and cancels the scheduled frame", () => {
    const source = new ManualFrames();
    const driver = new RuntimeFrameDriver(source, unexpectedFault);
    driver.start(() => undefined);
    driver.start(() => undefined);
    expect(source.callbacks.size).toBe(1);
    driver.stop();
    expect(source.callbacks.size).toBe(0);
    expect(driver.running).toBe(false);
  });

  it("stops the loop and reports the error when a frame throws", () => {
    const source = new ManualFrames();
    const faults: unknown[] = [];
    const driver = new RuntimeFrameDriver(source, (error) => faults.push(error));
    const boom = new Error("frame exploded");
    let frames = 0;
    driver.start(() => {
      frames += 1;
      if (frames === 3) throw boom;
    });
    source.fire(1_000);
    source.fire(1_016);
    source.fire(1_032);
    expect(faults).toEqual([boom]);
    expect(driver.running).toBe(false);
    expect(source.callbacks.size).toBe(0);
    expect(frames).toBe(3);
  });

  it("can start again after a fault, with a fresh frame delta", () => {
    const source = new ManualFrames();
    const driver = new RuntimeFrameDriver(source, () => undefined);
    driver.start(() => {
      throw new Error("first run fails");
    });
    source.fire(1_000);
    const deltas: number[] = [];
    driver.start((frame) => deltas.push(frame.deltaSeconds));
    source.fire(9_000);
    expect(deltas).toEqual([0]);
  });

  it("steps a room's game from the background clock while the browser draws no frames, and only then", () => {
    const source = new ManualFrames();
    const clock = new ManualClock();
    let roomOpen = false;
    const frames: Pick<RuntimeFrame, "background" | "deltaSeconds">[] = [];
    const driver = new RuntimeFrameDriver(source, unexpectedFault, 0.1, { clock, active: () => roomOpen });
    driver.start(({ background, deltaSeconds }) => frames.push({ background, deltaSeconds }));
    source.fire(1_000);
    expect(clock.tick, "no room: a hidden page waits, as solo play always has").toBeNull();
    roomOpen = true;
    source.fire(1_008);
    expect(clock.tick, "a room starts the clock from a drawn frame").not.toBeNull();
    clock.tick?.(1_050);
    expect(frames, "frames still come: the clock does not step").toHaveLength(2);
    // The tab goes to the background: frames stop and the clock steps the loop at its own pace.
    clock.tick?.(1_120);
    clock.tick?.(1_128);
    expect(frames.slice(2)).toEqual([
      { background: true, deltaSeconds: 0.1 },
      { background: true, deltaSeconds: 0.008 },
    ]);
    // The tab comes back: the pending frame runs and the clock stands by again.
    source.fire(1_136);
    clock.tick?.(1_140);
    expect(frames.slice(4)).toEqual([{ background: false, deltaSeconds: 0.008 }]);
    roomOpen = false;
    clock.tick?.(1_400);
    expect(frames, "the room closed: the clock stops without stepping").toHaveLength(5);
    expect(clock.tick).toBeNull();
    roomOpen = true;
    source.fire(1_416);
    driver.stop();
    expect(clock.tick, "stopping the loop stops the clock").toBeNull();
  });
});
