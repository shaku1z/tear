import type { GameAction } from "../../input/game-action";
import { commandPlayer, type CommandEnvelope } from "../../domain/envelopes";
import { isRecord } from "../../domain/records";
import { isRunSeed, type RunStartChoices } from "../../gameplay/run/run-start-choices";
import { isWeaponId, type WeaponId } from "../../gameplay/weapon-selection";
import { REPLAY_CHECKPOINT_TICKS, readReplayStart, replayStartChoices, replayStartOf } from "../../replay/record";
import type { OnlineLockstep } from "../../online/lockstep";
import { RoomConnection } from "../../online/room-connection";
import { invitedRoom, roomInvite } from "../../online/relay-url";
import { createRoomCode, isCombatAction, normalizeRoomCode, type Seat } from "../../online/wire";
import type { MultiplayerPlayerView, MultiplayerScreenView } from "../../presentation/screens/contracts";

interface LiveOnlineRunOptions {
  readonly browserWindow: Window;
  readonly build: string;
  readonly weapon: () => string;
  readonly tick: () => number;
  readonly terminal: () => boolean;
  readonly prepare: () => Promise<void>;
  readonly choices: () => RunStartChoices;
  readonly start: (choices: RunStartChoices) => void;
  readonly stop: (reason: string) => void;
  readonly applyReward: (seat: Seat, action: GameAction) => boolean;
  readonly chooser: () => number;
  readonly depart: (seat: Seat) => void;
  /** The weapon's name players see. */
  readonly weaponName: (id: string) => string;
  /** Opens the Multiplayer screen (an invite link). */
  readonly showRoom: () => void;
}

type RoomView = NonNullable<MultiplayerScreenView["online"]>;
interface RoomState {
  phase: RoomView["phase"];
  seat: Seat;
  code: string;
  invite?: string;
  copied: boolean;
  peerWeapon?: WeaponId;
  connection?: string;
  message?: string;
}

export function createLiveOnlineRun(options: LiveOnlineRunOptions, relay: URL) {
  const { browserWindow } = options;
  const url = () => new URL(browserWindow.location.href);
  let connection: RoomConnection | null = null;
  let lockstep: OnlineLockstep | null = null;
  let finishTick: number | null = null;
  let coinMagnetRank: number | undefined;
  let departed = false;
  const rewards: { tick: number; seat: Seat; action: GameAction }[] = [];
  const peerSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
  let room: RoomState | null = null;
  /** The last problem, shown on the idle room until the player tries again. */
  let problem: string | undefined;
  /** When the run started holding for the teammate's input, or null while it is not. */
  let waitingSince: number | null = null;
  const STALL_NOTICE_MS = 500;
  const grouped = (code: string): string =>
    code
      .toUpperCase()
      .match(/.{1,4}/g)
      ?.join("-") ?? code;

  function join(entry: string): void {
    const code = normalizeRoomCode(entry);
    if (code) connect(1, code);
    else {
      problem = "Check the code and try again.";
      room = null;
    }
  }

  function leave(): void {
    connection?.close();
    connection = null;
    lockstep = null;
    finishTick = null;
    coinMagnetRank = undefined;
    rewards.length = 0;
    room = null;
    waitingSince = null;
  }

  function abort(message: string): void {
    if (lockstep && finishTick === null) options.stop("online-room-ended");
    leave();
    problem = message;
  }

  function connect(seat: Seat, code: string): void {
    leave();
    departed = false;
    problem = undefined;
    const invite = seat === 0 ? roomInvite(url(), code).href : undefined;
    room = { phase: "connecting", seat, code, copied: false, ...(invite === undefined ? {} : { invite }) };
    const next = new RoomConnection({
      relay,
      seat,
      code,
      build: options.build,
      weapon: options.weapon(),
      ticksPerSecond: REPLAY_CHECKPOINT_TICKS,
      onOpen: () => {
        if (room) room.phase = "waiting";
      },
      onReady: ({ peerWeapon, delay, roundTripMs }) => {
        if (!isWeaponId(peerWeapon)) {
          abort("The other player selected an unknown weapon.");
          return;
        }
        if (!room) return;
        room.phase = "ready";
        room.peerWeapon = peerWeapon;
        room.connection = `${String(Math.round(roundTripMs))} MS PING · ${String(delay)} TICKS INPUT DELAY`;
        room.message =
          seat === 0 ? "Your friend is in. Start when you are ready." : "Waiting for your friend to start.";
      },
      onStart: (payload, ready) => {
        void options
          .prepare()
          .then(() => {
            if (connection !== next) return;
            const choices = readOnlineStart(payload);
            if (!choices) {
              abort("The room could not agree on an Endless run.");
              return;
            }
            lockstep = ready;
            coinMagnetRank = choices.metaRanks.greed ?? 0;
            options.start(choices);
          })
          .catch(() => {
            if (connection === next) abort("Could not load the run recorder.");
          });
      },
      onReward: (tick, action) => {
        if (rewards.length >= 16) abort("The other player sent too many reward picks.");
        else rewards.push({ tick, seat: peerSeat(seat), action });
      },
      onPeerLeft: () => {
        if (room && !lockstep) room.message = "Your friend left the room.";
      },
      onError: abort,
    });
    connection = next;
  }

  function depart(local: Seat): void {
    departed = true;
    options.depart(peerSeat(local));
  }

  function players(state: RoomState): MultiplayerPlayerView[] {
    const you = { weapon: options.weaponName(options.weapon()), ready: true };
    const friend = {
      weapon: state.peerWeapon ? options.weaponName(state.peerWeapon) : "—",
      ready: state.peerWeapon !== undefined,
    };
    // Player 1 made the room; each side sees itself as YOU.
    const host = state.seat === 0 ? { ...you, label: "YOU · PLAYER 1" } : { ...friend, label: "FRIEND · PLAYER 1" };
    const guest = state.seat === 1 ? { ...you, label: "YOU · PLAYER 2" } : { ...friend, label: "FRIEND · PLAYER 2" };
    return [host, guest];
  }

  return {
    view(): RoomView {
      if (!room)
        return { phase: "idle", host: false, copied: false, players: [], ...(problem ? { message: problem } : {}) };
      return {
        phase: room.phase,
        code: grouped(room.code),
        host: room.seat === 0,
        copied: room.copied,
        players: players(room),
        ...(room.connection === undefined ? {} : { connection: room.connection }),
        ...(room.message === undefined
          ? room.phase === "ready"
            ? {}
            : {
                message:
                  room.phase === "connecting"
                    ? "Opening the room…"
                    : room.seat === 0
                      ? "Send the code or link to your friend."
                      : "Joining…",
              }
          : { message: room.message }),
      };
    },
    host(): void {
      connect(0, createRoomCode(browserWindow.crypto));
    },
    join,
    copy(): void {
      const invite = room?.invite;
      if (!invite) return;
      void browserWindow.navigator.clipboard.writeText(invite).then(() => {
        if (room?.invite === invite) room.copied = true;
      });
    },
    start(): void {
      if (room?.phase !== "ready" || room.seat !== 0 || !room.peerWeapon || !connection) return;
      const choices = replayStartOf({ ...options.choices(), otherPlayers: [{ weapon: room.peerWeapon }] });
      if (choices) connection.start(choices);
      else abort("Could not prepare the Endless run.");
    },
    /** The HUD's team line during an online run: the run is holding for the teammate, or they left. */
    get teamNotice(): string | undefined {
      if (!lockstep || finishTick !== null) return undefined;
      if (lockstep.remoteLeaveTick !== null) return "YOUR TEAMMATE LEFT · PLAYING ON";
      const stalled = waitingSince !== null && browserWindow.performance.now() - waitingSince >= STALL_NOTICE_MS;
      return stalled ? "WAITING FOR YOUR TEAMMATE…" : undefined;
    },
    checkInvite(): void {
      const current = url();
      const code = invitedRoom(current);
      if (!code) return;
      current.hash = "";
      browserWindow.history.replaceState(browserWindow.history.state, "", current);
      options.showRoom();
      connect(1, code);
    },
    get seat() {
      return lockstep?.seat;
    },
    get coinMagnetRank() {
      return coinMagnetRank;
    },
    get active() {
      return lockstep !== null && finishTick === null;
    },
    leave,
    tickReady(tick: number, capture: (tick: number) => readonly CommandEnvelope<GameAction>[]): boolean {
      const current = lockstep;
      if (!current) return true;
      if (current.wantsLocalInput()) {
        current.submit(
          capture(current.nextLocalTick)
            .filter((entry) => commandPlayer(entry) === 0 && isCombatAction(entry.command))
            .map((entry) => entry.command),
        );
      }
      // Sending can synchronously end the room if the socket closes or backs up.
      const ready = lockstep === current && current.canStep(tick);
      if (ready || lockstep !== current) waitingSince = null;
      else waitingSince ??= browserWindow.performance.now();
      return ready;
    },
    actions(tick: number): readonly CommandEnvelope<GameAction>[] | undefined {
      if (!lockstep) return undefined;
      if (lockstep.remoteLeaveTick === tick && !departed) depart(lockstep.seat);
      return lockstep.step(tick);
    },
    stepped(tick: number, hash: () => string): void {
      if (!lockstep) return;
      const final = options.terminal();
      if (final || tick % REPLAY_CHECKPOINT_TICKS === 0) lockstep.sentHash(tick, hash(), final);
      if (final) finishTick = tick;
    },
    reward(action: GameAction): void {
      if (lockstep?.seat !== options.chooser()) return;
      const tick = options.tick();
      if (options.applyReward(lockstep.seat, action)) connection?.sendReward(tick, action);
    },
    update(): void {
      if (!lockstep) return;
      if (lockstep.error) {
        abort(lockstep.error);
        return;
      }
      while ((rewards[0]?.tick ?? Infinity) <= options.tick()) {
        const reward = rewards.shift();
        if (reward?.tick !== options.tick() || !options.applyReward(reward.seat, reward.action)) {
          abort("The games lost sync on a reward pick.");
          return;
        }
      }
      if (finishTick !== null && (lockstep.remoteLeaveTick !== null || lockstep.matchedTick === finishTick)) {
        leave();
        return;
      }
      const chooser = options.chooser();
      if (lockstep.remoteLeaveTick !== null && chooser >= 0 && !departed) depart(lockstep.seat);
    },
  };
}

function readOnlineStart(payload: unknown): RunStartChoices | null {
  if (!isRecord(payload) || !isRunSeed(payload.seed)) return null;
  try {
    const start = readReplayStart(payload.start);
    if (start.mode !== "endless" || start.otherPlayers?.length !== 1) return null;
    return replayStartChoices({ seed: payload.seed, start });
  } catch {
    return null;
  }
}
