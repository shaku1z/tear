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
  it("buffers actions within eight ticks at an 80 millisecond round trip", () => {
    // Five ticks for the one-way trip, two for the drawn frame the input leaves in, one for jitter.
    const delay = inputDelayTicks(80, REPLAY_TICKS_PER_SECOND);
    expect(delay).toBe(8);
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

  it("does not hold either game when input leaves once per drawn frame, out of phase and with jitter", () => {
    // Two games draw at 60 frames a second, a third of a frame apart, each frame up to 3 ms early or late; every
    // message takes half the round trip plus up to 4 ms. Each drawn frame steps the ticks its clock owes and sends the
    // input of each, as the live frame loop does. A hold is a frame that owed a tick it could not step.
    const holdsAt = (roundTripMs: number, delay: number): number => {
      let random = 7;
      const jitter = (ms: number) => {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        return (random / 0x1_0000_0000) * ms;
      };
      const ticksPerSecond = REPLAY_TICKS_PER_SECOND;
      const inFlight: { due: number; to: 0 | 1; message: PeerMessage }[] = [];
      let now = 0;
      // A WebSocket delivers in order: a message never arrives before one sent earlier the same way.
      const lastDue: [number, number] = [0, 0];
      const peer = (seat: 0 | 1) => ({
        seat,
        applied: 0,
        nextFrame: seat * (1000 / 180),
        core: new OnlineLockstep(seat, delay, (message) => {
          const to = seat === 0 ? 1 : 0;
          lastDue[to] = Math.max(lastDue[to], now + roundTripMs / 2 + jitter(4));
          inFlight.push({ due: lastDue[to], to, message });
        }),
      });
      const peers = [peer(0), peer(1)] as const;
      let holds = 0;
      // A minute of both games' frames.
      for (let frame = 0; frame < 2 * 60 * 60; frame += 1) {
        const game = peers[0].nextFrame <= peers[1].nextFrame ? peers[0] : peers[1];
        now = game.nextFrame;
        game.nextFrame += 1000 / 60;
        for (const arrival of inFlight.filter(({ due }) => due <= now)) {
          inFlight.splice(inFlight.indexOf(arrival), 1);
          deliver(peers[arrival.to].core, arrival.message);
        }
        const owed = Math.floor((now * ticksPerSecond) / 1000);
        while (game.applied < owed) {
          if (game.core.wantsLocalInput()) game.core.submit([]);
          if (!game.core.canStep(game.applied + 1)) {
            holds += 1;
            break;
          }
          game.core.step(++game.applied);
        }
        game.nextFrame += jitter(6) - 3;
      }
      return holds;
    };
    for (const roundTripMs of [1, 40, 80]) {
      expect(
        holdsAt(roundTripMs, inputDelayTicks(roundTripMs, REPLAY_TICKS_PER_SECOND)),
        `${String(roundTripMs)} ms`,
      ).toBe(0);
    }
    // The delay before this margin (one tick for jitter, none for the frame) held the games again and again.
    expect(holdsAt(1, 2)).toBeGreaterThan(100);
    expect(holdsAt(80, 6)).toBeGreaterThan(100);
  });
});
