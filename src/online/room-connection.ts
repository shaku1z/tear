import type { GameAction } from "../input/game-action";
import { inputDelayTicks, OnlineLockstep } from "./lockstep";
import {
  MAX_WIRE_LENGTH,
  readRoomMessage,
  ROOM_PATH,
  type NextChoice,
  type OptionalMessage,
  type PeerMessage,
  type RoomMessage,
  type Seat,
} from "./wire";

const PROBE_COUNT = 5;
const PROBE_LIMIT_MS = 8_000;
const IDLE_PROBE_MS = 5_000;
const ROOM_SILENCE_LIMIT_MS = 20_000;
const MAX_BUFFERED_BYTES = MAX_WIRE_LENGTH * 16;

export interface RoomReady {
  readonly peerLoadout: Readonly<Record<string, unknown>>;
  readonly roundTripMs: number;
  readonly delay: number;
}
export interface RoomConnectionOptions {
  readonly relay: URL;
  readonly seat: Seat;
  readonly code: string;
  readonly build: string;
  /** What this player brings to the run, sent to the other player as it is. */
  readonly loadout: Readonly<Record<string, unknown>>;
  readonly ticksPerSecond: number;
  readonly onOpen: () => void;
  readonly onReady: (ready: RoomReady) => void;
  readonly onStart: (choices: unknown, lockstep: OnlineLockstep) => void;
  readonly onReward: (tick: number, action: GameAction) => void;
  /** The other player's game opened (true) or closed (false) its pause menu. */
  readonly onPause: (paused: boolean) => void;
  /** The teammate's choice once their run is over (`next`). */
  readonly onNext: (choice: NextChoice) => void;
  readonly onPeerLeft: () => void;
  readonly onError: (message: string) => void;
}

export class RoomConnection {
  readonly #socket: WebSocket;
  #timeout: ReturnType<typeof setTimeout> | undefined;
  #idleProbe: ReturnType<typeof setInterval> | undefined;
  #lastMessageAt = 0;
  #closed = false;
  #paired = false;
  #peerLoadout: Readonly<Record<string, unknown>> | null = null;
  #peerDelay = 0;
  #delay = 0;
  #roundTripMs = 0;
  #probe = 0;
  #probeSent = 0;
  readonly #samples: number[] = [];
  #lockstep: OnlineLockstep | null = null;
  #peerLeft = false;
  /** The optional messages this room's relay forwards. */
  #accepts: readonly OptionalMessage[] = [];
  /** This game said its run is over (`sendNext`), and the other game did; both reset when a run starts. */
  #sentNext = false;
  #receivedNext = false;

  constructor(readonly options: RoomConnectionOptions) {
    const url = new URL(ROOM_PATH + options.code, options.relay);
    url.searchParams.set("seat", options.seat === 0 ? "host" : "guest");
    this.#socket = new WebSocket(url);
    this.#socket.addEventListener("open", () => {
      if (this.#closed) return;
      this.#clearTimeout();
      this.options.onOpen();
    });
    this.#socket.addEventListener("message", ({ data }) => {
      if (this.#closed) return;
      const message = readRoomMessage(data);
      if (!message) {
        this.#fail("The room sent an invalid message.");
        return;
      }
      this.#lastMessageAt = performance.now();
      this.#receive(message);
    });
    this.#socket.addEventListener("close", () => {
      const unavailable =
        options.seat === 0
          ? "Could not create a room. Try again later."
          : "Could not join the room. Check the invite or try again later.";
      this.#fail(this.#lockstep ? "Connection to the room was lost." : unavailable);
    });
    this.#timeout = setTimeout(() => {
      this.#fail("The room did not respond. Try again later.");
    }, PROBE_LIMIT_MS);
  }

  start(choices: unknown): void {
    if (this.options.seat !== 0 || !this.#delay || !this.#peerDelay || this.#closed) return;
    // Another run starts only once both games have said their run is over: each sent `next` after its last frame.
    if (this.#lockstep && !(this.#sentNext && this.#receivedNext)) return;
    const delay = Math.max(this.#delay, this.#peerDelay);
    this.#send({ type: "start", delay, choices });
    this.#start(choices, delay);
  }

  sendReward(tick: number, action: GameAction): void {
    if (!this.#peerLeft) this.#send({ type: "reward", tick, action });
  }

  /** Tells the other player this game paused or resumed; only through a relay that forwards it. */
  /** The relay forwards `name` (`paired.accepts`): a game sends an optional message only then. */
  accepts(name: OptionalMessage): boolean {
    return this.#accepts.includes(name);
  }

  /**
   * Says this player's run is over and what they want next. After it, this game reads nothing more of that run:
   * frames, checks and picks still on their way from the other game belong to a run this one has left.
   */
  sendNext(choice: NextChoice): void {
    // Once a run: a later choice could reach the other game after the next run started there.
    if (!this.#lockstep || this.#sentNext || !this.accepts("next") || this.#peerLeft) return;
    this.#sentNext = true;
    this.#send({ type: "next", choice });
  }

  sendPause(paused: boolean): void {
    if (this.#lockstep && this.#accepts.includes("pause")) this.#send({ type: "pause", paused });
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#clearTimeout();
    clearInterval(this.#idleProbe);
    this.#socket.close();
  }

  #receive(message: RoomMessage): void {
    switch (message.type) {
      case "paired":
        if (this.#paired) return;
        this.#paired = true;
        this.#accepts = message.accepts;
        this.#timeout = setTimeout(() => {
          this.#fail("Could not measure the connection.");
        }, PROBE_LIMIT_MS);
        this.#send({
          type: "hello",
          build: this.options.build,
          weapon: String(this.options.loadout.weapon),
          loadout: this.options.loadout,
        });
        this.#sendProbe();
        break;
      case "hello":
        if (message.build !== this.options.build) {
          this.#fail("Both players need the same build. Refresh the game and try the invite again.");
          break;
        }
        this.#peerLoadout = { ...message.loadout, weapon: message.weapon };
        this.#announceReady();
        break;
      case "probe":
        this.#send({ type: "echo", id: message.id });
        break;
      case "echo":
        this.#receiveEcho(message.id);
        break;
      case "timing":
        this.#peerDelay = message.delay;
        this.#announceReady();
        break;
      case "start":
        if (
          this.options.seat !== 1 ||
          (this.#lockstep && !this.#sentNext) ||
          !this.#peerLoadout ||
          !this.#delay ||
          message.delay !== Math.max(this.#delay, this.#peerDelay)
        ) {
          this.#fail("The room started before both players were ready.");
        } else {
          this.#start(message.choices, message.delay);
        }
        break;
      case "next":
        if (!this.#lockstep || this.#receivedNext) break;
        this.#receivedNext = true;
        this.options.onNext(message.choice);
        break;
      case "frame":
        if (!this.#sentNext) this.#lockstep?.receive(message);
        break;
      case "hash":
        if (!this.#sentNext) this.#lockstep?.receiveHash(message);
        break;
      case "reward":
        if (this.#lockstep && !this.#sentNext) this.options.onReward(message.tick, message.action);
        break;
      case "pause":
        if (this.#lockstep && !this.#sentNext) this.options.onPause(message.paused);
        break;
      case "peer-left":
        if (this.#peerLeft) break;
        this.#peerLeft = true;
        clearInterval(this.#idleProbe);
        if (!this.#lockstep) this.#fail("The other player left the room.");
        else {
          this.#lockstep.peerLeft();
          this.options.onPeerLeft();
        }
        break;
    }
  }

  #start(choices: unknown, delay: number): void {
    if (this.#closed) return;
    this.#sentNext = false;
    this.#receivedNext = false;
    this.#lockstep = new OnlineLockstep(this.options.seat, delay, (message) => {
      this.#send(message);
    });
    this.options.onStart(choices, this.#lockstep);
  }

  #sendProbe(): void {
    this.#probeSent = performance.now();
    this.#send({ type: "probe", id: ++this.#probe });
  }

  #receiveEcho(id: number): void {
    if (id !== this.#probe || this.#delay) return;
    this.#samples.push(performance.now() - this.#probeSent);
    if (this.#samples.length < PROBE_COUNT) {
      this.#sendProbe();
      return;
    }
    const ordered = this.#samples.sort((left, right) => left - right);
    this.#roundTripMs = ordered[Math.floor(ordered.length / 2)] ?? 0;
    this.#delay = inputDelayTicks(this.#roundTripMs, this.options.ticksPerSecond);
    this.#send({ type: "timing", delay: this.#delay });
    this.#announceReady();
  }

  #announceReady(): void {
    if (!this.#peerLoadout || !this.#delay || !this.#peerDelay) return;
    this.#clearTimeout();
    this.#idleProbe ??= setInterval(() => {
      // Input counts as activity. Probe between waves or when an open relay stops delivering messages.
      const idle = performance.now() - this.#lastMessageAt;
      if (idle >= ROOM_SILENCE_LIMIT_MS) this.#fail("The room stopped responding. Try again later.");
      else if (idle >= IDLE_PROBE_MS) this.#send({ type: "probe", id: this.#probe });
    }, IDLE_PROBE_MS);
    this.options.onReady({
      peerLoadout: this.#peerLoadout,
      roundTripMs: this.#roundTripMs,
      delay: Math.max(this.#delay, this.#peerDelay),
    });
  }

  #send(message: PeerMessage): void {
    if (this.#closed || this.#peerLeft) return;
    const text = JSON.stringify(message);
    if (text.length > MAX_WIRE_LENGTH || this.#socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.#fail("The room connection could not keep up.");
      return;
    }
    if (this.#socket.readyState === WebSocket.OPEN) this.#socket.send(text);
    else this.#fail("Connection to the room was lost.");
  }

  #fail(reason: string): void {
    if (this.#closed) return;
    this.close();
    this.options.onError(reason);
  }

  #clearTimeout(): void {
    clearTimeout(this.#timeout);
    this.#timeout = undefined;
  }
}
