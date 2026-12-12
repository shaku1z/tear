import { describe, expect, it } from "vitest";
import { commandPlayer } from "../../src/domain/envelopes";
import type { GameAction } from "../../src/input/game-action";
import { inputDelayTicks, OnlineLockstep } from "../../src/online/lockstep";
import { createRoomCode, normalizeRoomCode, readRoomMessage, type PeerMessage } from "../../src/online/wire";
import { REPLAY_TICKS_PER_SECOND } from "../../src/replay/record";
import { FixedStepScheduler } from "../../src/simulation/fixed-step";

function pair(delay: number) {
  const first = new OnlineLockstep(0, delay, (message) => {
    deliver(second, message);
  });
  const second = new OnlineLockstep(1, delay, (message) => {
    deliver(first, message);
  });
  return { first, second };
}

function deliver(peer: OnlineLockstep, message: PeerMessage): void {
  if (message.type === "frame") peer.receive(message);
  if (message.type === "hash") peer.receiveHash(message);
}

/** Two windows drawn at their own frame rates, `latency` ms apart on the network, for `seconds` of wall time. */
function playAtFrameRates(fps: readonly [number, number], seconds: number, latency: number, delay: number) {
  const inFlight: { at: number; to: OnlineLockstep; message: PeerMessage }[] = [];
  let now = 0;
  const windows = ([0, 1] as const).map((seat) => ({
    seat,
    nextFrame: 0,
    clock: new FixedStepScheduler({ ticksPerSecond: REPLAY_TICKS_PER_SECOND, maxCatchUpSteps: 12 }),
    peer: new OnlineLockstep(seat, delay, (message) => {
      const to = windows[seat === 0 ? 1 : 0]?.peer;
      if (to) inFlight.push({ at: now + latency, to, message });
    }),
  }));
  for (now = 0; now <= seconds * 1000; now += 1) {
    for (const due of inFlight.filter((entry) => entry.at <= now)) {
      inFlight.splice(inFlight.indexOf(due), 1);
      deliver(due.to, due.message);
    }
    for (const window of windows) {
      if (now < window.nextFrame) continue;
      const frameMs = 1000 / fps[window.seat];
      window.nextFrame += frameMs;
      // The live host's canStep: offer this window's input, then step only a tick both inputs reached.
      window.clock.advance(
        frameMs,
        (_seconds, tick) => window.peer.step(tick),
        (tick) => {
          if (window.peer.wantsLocalInput()) window.peer.submit([]);
          return window.peer.canStep(tick);
        },
        () => true,
      );
    }
  }
  return windows.map((window) => window.clock.tick);
}

describe("Endless rooms", () => {
  it("keeps full speed for both players when one window draws below the tick rate", () => {
    // A fullscreen window drawing at 45 fps beside one at 60 fps, 15 ms apart: both run the full
    // tick rate. Dropping the time spent waiting on the teammate's input slowed both by an eighth here,
    // and by half in a real two-window room.
    for (const ticks of playAtFrameRates([45, 60], 3, 15, 3))
      expect(ticks).toBeGreaterThan(REPLAY_TICKS_PER_SECOND * 3 * 0.95);
  });

  it("creates a shareable code and accepts the same code with separators", () => {
    const code = createRoomCode(globalThis.crypto);
    const printable =
      code
        .toUpperCase()
        .match(/.{1,4}/g)
        ?.join("-") ?? "";
    expect(normalizeRoomCode(printable)).toBe(code);
    expect(normalizeRoomCode("not-a-code")).toBeNull();
  });

  it("refuses malformed inputs and combat messages that bypass the reward turn", () => {
    const frame = { type: "frame", tick: 8, actions: [{ type: "draft-choice", choiceId: "test" }] };
    expect(readRoomMessage(JSON.stringify(frame))).toBeNull();
    expect(readRoomMessage(JSON.stringify({ ...frame, actions: [{ type: "move", x: 0, y: 1200 }] }))).toBeNull();
    expect(readRoomMessage(JSON.stringify({ type: "reward", tick: 8, action: frame.actions[0] }))).toEqual({
      type: "reward",
      tick: 8,
      action: frame.actions[0],
    });
  });
});

describe("online input lockstep", () => {
  it("buffers actions within six ticks at an 80 millisecond round trip", () => {
    const delay = inputDelayTicks(80, REPLAY_TICKS_PER_SECOND);
    expect(delay).toBe(6);
    const { first, second } = pair(delay);
    first.submit([{ type: "move", x: 1000, y: 0 }]);
    for (let tick = 1; tick <= delay; tick += 1) {
      expect(first.step(tick)).toEqual([]);
      expect(second.step(tick)).toEqual([]);
    }
    expect(first.canStep(delay + 1)).toBe(false);
    second.submit([{ type: "jump", phase: "pressed" }]);
    const applied = first.step(delay + 1);
    expect(applied.map(commandPlayer)).toEqual([0, 1]);
    expect(second.step(delay + 1)).toEqual(applied);
  });

  it("compares states by tick in either arrival order and stops further ticks on mismatch", () => {
    const { first, second } = pair(2);
    first.sentHash(1, "123456789012abcd");
    second.sentHash(1, "123456789012abcd");
    expect(first.matchedTick).toBe(1);
    expect(second.matchedTick).toBe(1);
    second.sentHash(2, "123456789012abcd");
    first.sentHash(2, "ffffffffffffffff");
    expect(first.error).toContain("tick 2");
    expect(second.error).toContain("tick 2");
    expect(first.canStep(1)).toBe(false);
    expect(second.canStep(1)).toBe(false);
  });

  it("retains the last relayed input before an ordered departure", () => {
    const { first, second } = pair(2);
    const jump = { type: "jump", phase: "pressed" } satisfies GameAction;
    first.submit([]);
    second.submit([jump]);
    first.peerLeft();
    expect(first.remoteLeaveTick).toBe(4);
    expect(first.step(1)).toEqual([]);
    expect(first.step(2)).toEqual([]);
    expect(first.step(3).map((entry) => entry.command)).toEqual([jump]);
    first.submit([{ type: "move", x: 1000, y: 0 }]);
    expect(first.canStep(4)).toBe(true);
    expect(first.step(4).map(commandPlayer)).toEqual([0]);
  });
});
