import { describe, expect, it } from "vitest";
import { commandPlayer } from "../../src/domain/envelopes";
import type { GameAction } from "../../src/input/game-action";
import { inputDelayTicks, OnlineLockstep } from "../../src/online/lockstep";
import { createRoomCode, normalizeRoomCode, readRoomMessage, type PeerMessage } from "../../src/online/wire";
import { REPLAY_TICKS_PER_SECOND } from "../../src/replay/record";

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

describe("Endless rooms", () => {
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
