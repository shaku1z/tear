import { expect, it } from "vitest";
import { OnlineLockstep, inputDelayTicks } from "../../src/online/lockstep";
import { REPLAY_TICKS_PER_SECOND } from "../../src/replay/record";
import type { PeerMessage } from "../../src/online/wire";
import type { GameAction } from "../../src/input/game-action";
import type { CommandEnvelope } from "../../src/domain/envelopes";

type Transit = Readonly<{ due: number; message: PeerMessage }>;

/** One virtual TCP direction. A lost packet adds a retransmission round trip and holds subsequent bytes. */
class OrderedLink {
  time = 0;
  packets = 0;
  losses = 0;
  #tail = 0;
  #queue: Transit[] = [];
  #random: number;

  constructor(
    readonly roundTripTicks: number,
    seed: number,
  ) {
    this.#random = seed;
  }

  send = (message: PeerMessage): void => {
    this.packets += 1;
    this.#random = (Math.imul(this.#random, 1664525) + 1013904223) >>> 0;
    const lost = this.#random < 0.02 * 0x1_0000_0000;
    if (lost) this.losses += 1;
    const due = Math.max(this.#tail, this.time + this.roundTripTicks / 2 + (lost ? this.roundTripTicks : 0));
    this.#queue.push({ due, message });
    this.#tail = due;
  };

  deliver(receiver: OnlineLockstep): void {
    while (this.#queue[0] && this.#queue[0].due <= this.time) {
      const delivery = this.#queue.shift();
      if (delivery?.message.type === "frame") receiver.receive(delivery.message);
      if (delivery?.message.type === "hash") receiver.receiveHash(delivery.message);
    }
  }
}

function advanceState(state: number, tick: number, actions: readonly CommandEnvelope<GameAction>[]): number {
  let next = Math.imul(state ^ tick, 16777619);
  for (const action of actions) {
    next = Math.imul(next ^ action.id ^ (action.player ?? 0), 16777619);
    if (action.command.type === "move") next = Math.imul(next ^ action.command.x, 16777619);
  }
  return next >>> 0;
}

it("exchanges 30 simulated minutes of inputs at 150 ms RTT with 2% retransmissions and ordered delivery", () => {
  const sample = 150;
  const ticksPerSecond = REPLAY_TICKS_PER_SECOND;
  const horizon = 30 * 60 * ticksPerSecond;
  const delay = inputDelayTicks(sample, ticksPerSecond);
  const roundTripTicks = (sample * ticksPerSecond) / 1000;
  const links = [new OrderedLink(roundTripTicks, 71), new OrderedLink(roundTripTicks, 91)] as const;
  const peers: [
    { core: OnlineLockstep; tick: number; state: number },
    { core: OnlineLockstep; tick: number; state: number },
  ] = [
    { core: new OnlineLockstep(0, delay, links[0].send), tick: 0, state: 0 },
    { core: new OnlineLockstep(1, delay, links[1].send), tick: 0, state: 0 },
  ];
  let elapsed = 0;
  for (; elapsed < horizon * 2 && peers.some(({ core }) => core.matchedTick < horizon); elapsed += 1) {
    links[0].time = links[1].time = elapsed;
    links[0].deliver(peers[1].core);
    links[1].deliver(peers[0].core);
    for (const peer of peers) {
      const { core } = peer;
      if (core.error) throw new Error(core.error);
      if (peer.tick === horizon) continue;
      if (core.wantsLocalInput()) {
        const axis = core.seat === 0 ? 1000 : -1000;
        core.submit(core.nextLocalTick % 180 === 0 ? [{ type: "move", x: axis, y: 0 }] : []);
      }
      if (!core.canStep(peer.tick + 1)) continue;
      peer.tick += 1;
      peer.state = advanceState(peer.state, peer.tick, core.step(peer.tick));
      if (peer.tick % ticksPerSecond === 0) {
        core.sentHash(peer.tick, peer.state.toString(16).padStart(16, "0"), peer.tick === horizon);
      }
    }
  }

  expect(elapsed).toBeGreaterThan(horizon);
  expect(peers.map(({ core }) => core.matchedTick)).toEqual([horizon, horizon]);
  expect(peers[0].state).toBe(peers[1].state);
  for (const link of links) expect(link.losses / link.packets).toBeCloseTo(0.02, 3);
});
