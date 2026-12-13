import type { GameAction } from "../input/game-action";
import type { CommandEnvelope } from "../domain/envelopes";
import { MAX_DELAY_TICKS, MAX_FRAME_ACTIONS, MAX_PENDING_TICKS, type PeerMessage, type Seat } from "./wire";

type Frame = Extract<PeerMessage, { type: "frame" }>;
type Hash = Extract<PeerMessage, { type: "hash" }>;
const EMPTY: readonly GameAction[] = [];

/** The slowest display rate a game is expected to draw at: input leaves once per drawn frame. */
const SLOWEST_FRAME_RATE = 60;

/**
 * Ticks between capturing input and stepping it: the one-way trip, plus one drawn frame (a game sends the
 * input of every tick it drew in that frame together, so a tick's input can leave a frame late), plus one tick
 * for jitter. Less than that, and the other game holds a frame or two many times a second.
 */
export function inputDelayTicks(roundTripMs: number, ticksPerSecond: number): number {
  const oneWay = Math.ceil((roundTripMs * ticksPerSecond) / 2000);
  const frame = Math.ceil(ticksPerSecond / SLOWEST_FRAME_RATE);
  return Math.max(2, Math.min(MAX_DELAY_TICKS, oneWay + frame + 1));
}

/** Numbered input from two peers, independent of either browser's render clock. */
export class OnlineLockstep {
  readonly #local = new Map<number, readonly GameAction[]>();
  readonly #remote = new Map<number, readonly GameAction[]>();
  readonly #localHashes = new Map<number, Hash>();
  readonly #remoteHashes = new Map<number, Hash>();
  #localFrame: number;
  #remoteFrame: number;
  #applied = 0;
  #actionId = 0;
  #remoteLeft = false;
  #lastRemoteHash = -1;
  #lastMatchedHash = -1;
  #failure: string | null = null;

  constructor(
    readonly seat: Seat,
    readonly delay: number,
    readonly send: (message: Frame | Hash) => void,
  ) {
    this.#localFrame = delay;
    this.#remoteFrame = delay;
  }

  get error(): string | null {
    return this.#failure;
  }

  get matchedTick(): number {
    return this.#lastMatchedHash;
  }

  get nextLocalTick(): number {
    return this.#localFrame + 1;
  }

  get remoteLeaveTick(): number | null {
    return this.#remoteLeft ? this.#remoteFrame + 1 : null;
  }

  wantsLocalInput(): boolean {
    return !this.#failure && this.#localFrame < this.#applied + this.delay + 1;
  }

  submit(actions: readonly GameAction[]): void {
    if (!this.wantsLocalInput()) return;
    if (actions.length > MAX_FRAME_ACTIONS) {
      this.#failure = "Too many actions in one tick.";
      return;
    }
    const tick = ++this.#localFrame;
    this.#local.set(tick, actions);
    if (!this.#remoteLeft) this.send({ type: "frame", tick, actions });
  }

  receive(frame: Frame): void {
    if (this.#remoteLeft || frame.tick !== this.#remoteFrame + 1 || frame.tick > this.#applied + MAX_PENDING_TICKS) {
      this.#failure = "The other player sent an unexpected input tick.";
      return;
    }
    this.#remoteFrame = frame.tick;
    this.#remote.set(frame.tick, frame.actions);
  }

  peerLeft(): void {
    this.#remoteLeft = true;
    this.#localHashes.clear();
    this.#remoteHashes.clear();
  }

  canStep(tick: number): boolean {
    return (
      !this.#failure &&
      tick === this.#applied + 1 &&
      tick <= this.#localFrame &&
      (this.#remoteLeft || tick <= this.#remoteFrame)
    );
  }

  step(tick: number): readonly CommandEnvelope<GameAction>[] {
    if (!this.canStep(tick)) throw new Error("Cannot advance an unconfirmed tick");
    this.#applied = tick;
    const local = this.#local.get(tick) ?? EMPTY;
    const remote = this.#remote.get(tick) ?? EMPTY;
    this.#local.delete(tick);
    this.#remote.delete(tick);
    const first = this.seat === 0 ? local : remote;
    const second = this.seat === 0 ? remote : local;
    const applied: CommandEnvelope<GameAction>[] = [];
    for (const command of first) applied.push({ kind: "command", tick, id: ++this.#actionId, command });
    for (const command of second) applied.push({ kind: "command", tick, player: 1, id: ++this.#actionId, command });
    return applied;
  }

  sentHash(tick: number, hash: string, final = false): void {
    if (this.#remoteLeft || this.#failure) return;
    const message: Hash = { type: "hash", tick, hash, final };
    this.#checkHash(message, this.#localHashes, this.#remoteHashes);
    this.send(message);
  }

  receiveHash(message: Hash): void {
    if (this.#remoteLeft || this.#failure) return;
    if (message.tick <= this.#lastRemoteHash || message.tick > this.#applied + MAX_PENDING_TICKS) {
      this.#failure = "The other player sent an unexpected state check.";
      return;
    }
    this.#lastRemoteHash = message.tick;
    this.#checkHash(message, this.#remoteHashes, this.#localHashes);
  }

  #checkHash(message: Hash, from: Map<number, Hash>, other: Map<number, Hash>): void {
    const matching = other.get(message.tick);
    if (matching) {
      other.delete(message.tick);
      if (message.hash !== matching.hash || message.final !== matching.final) {
        this.#failure = `The games lost sync at tick ${String(message.tick)}.`;
      } else {
        this.#lastMatchedHash = message.tick;
      }
    } else if (from.size < MAX_PENDING_TICKS) {
      from.set(message.tick, message);
    } else {
      this.#failure = "The other player stopped confirming game state.";
    }
  }
}
