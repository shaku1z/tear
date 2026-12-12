import type { GameAction } from "../../input/game-action";
import { commandPlayer, type CommandEnvelope } from "../../domain/envelopes";
import { isRecord } from "../../domain/records";
import { isRunSeed, type OtherRunPlayer, type RunStartChoices } from "../../gameplay/run/run-start-choices";
import type { Loadout } from "../../domain/cosmetic-types";
import {
  REPLAY_CHECKPOINT_TICKS,
  readCosmetics,
  readOtherPlayer,
  readReplayStart,
  replayStartChoices,
  replayStartOf,
} from "../../replay/record";
import type { OnlineLockstep } from "../../online/lockstep";
import { RoomConnection } from "../../online/room-connection";
import { invitedRoom, roomInvite } from "../../online/relay-url";
import { createRoomCode, isCombatAction, normalizeRoomCode, type Seat } from "../../online/wire";
import type { MultiplayerPlayerView, MultiplayerScreenView } from "../../presentation/screens/contracts";

interface LiveOnlineRunOptions {
  readonly browserWindow: Window;
  readonly build: string;
  /** What this player brings to a room: their name and look; the run's own fields come from `choices`. */
  readonly look: () => PlayerLook;
  readonly tick: () => number;
  readonly terminal: () => boolean;
  readonly prepare: () => Promise<void>;
  readonly choices: () => RunStartChoices;
  readonly start: (choices: RunStartChoices) => void;
  readonly stop: (reason: string) => void;
  readonly applyReward: (seat: Seat, action: GameAction) => boolean;
  /** The reward screen a player has open ("draft", "reserve" or "tierup"), or "playing" once they have picked. */
  readonly rewardScreen: (seat: Seat) => string;
  /** Makes a valid pick for this device's player, whose time ran out, as if they had made it. */
  readonly pickForMe: () => void;
  readonly depart: (seat: Seat) => void;
  /** The weapon's name players see. */
  readonly weaponName: (id: string) => string;
  /** How many shop items there are, for the room's loadout line. */
  readonly shopItems: number;
  /** Opens the Multiplayer screen (an invite link). */
  readonly showRoom: () => void;
}

/** Who a player is and what they wear. */
export type PlayerLook = Readonly<{ playerName: string; cosmetics: Loadout }>;
/** What a player brings to an online run: their start (weapon, META ranks, restored trail) and their look. */
type Teammate = Readonly<{ player: OtherRunPlayer; look: PlayerLook }>;

type RoomView = NonNullable<MultiplayerScreenView["online"]>;
interface RoomState {
  phase: RoomView["phase"];
  seat: Seat;
  code: string;
  invite?: string;
  copied: boolean;
  own: Teammate;
  peer?: Teammate;
  connection?: string;
  message?: string;
}

export function createLiveOnlineRun(options: LiveOnlineRunOptions, relay: URL) {
  const { browserWindow } = options;
  const url = () => new URL(browserWindow.location.href);
  let connection: RoomConnection | null = null;
  let lockstep: OnlineLockstep | null = null;
  let finishTick: number | null = null;
  let departed = false;
  const rewards: { tick: number; seat: Seat; action: GameAction }[] = [];
  const peerSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
  let room: RoomState | null = null;
  /** The last problem, shown on the idle room until the player tries again. */
  let problem: string | undefined;
  /** When the run started holding for the teammate's input, or null while it is not. */
  let waitingSince: number | null = null;
  const STALL_NOTICE_MS = 500;
  /** How long a player has on each reward screen before a card is taken for them. */
  const REWARD_LIMIT_MS = 20_000;
  /** This player's open reward screen and when it opened, or null while none is open. */
  let rewardOpen: { screen: string; since: number } | null = null;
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
    rewards.length = 0;
    rewardOpen = null;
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
    const { weapon, metaRanks, restoredTrail } = options.choices();
    const own: Teammate = { player: { weapon, metaRanks, restoredTrail }, look: options.look() };
    room = { phase: "connecting", seat, code, copied: false, own, ...(invite === undefined ? {} : { invite }) };
    const next = new RoomConnection({
      relay,
      seat,
      code,
      build: options.build,
      loadout: { ...own.player, ...own.look },
      ticksPerSecond: REPLAY_CHECKPOINT_TICKS,
      onOpen: () => {
        if (room) room.phase = "waiting";
      },
      onReady: ({ peerLoadout, delay, roundTripMs }) => {
        const peer = readTeammate(peerLoadout);
        if (!peer) {
          abort("The other player's game sent a loadout this game cannot read.");
          return;
        }
        if (!room) return;
        room.phase = "ready";
        room.peer = peer;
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

  /** Each reward screen of this player's gets its own 20 seconds; at zero the game picks for them. */
  function timeRewards(seat: Seat): void {
    const screen = options.rewardScreen(seat);
    const now = browserWindow.performance.now();
    if (screen === "playing") rewardOpen = null;
    else if (rewardOpen?.screen !== screen) rewardOpen = { screen, since: now };
    else if (now - rewardOpen.since >= REWARD_LIMIT_MS) {
      rewardOpen = { screen, since: now };
      options.pickForMe();
    }
  }

  function depart(local: Seat): void {
    departed = true;
    options.depart(peerSeat(local));
  }

  /** One player's row: their weapon, and the upgrades and cosmetics they bring. */
  function row(
    label: string,
    teammate: Teammate | undefined,
  ): Omit<MultiplayerPlayerView, "label"> & { label: string } {
    if (!teammate) return { label, weapon: "—", ready: false };
    const ranks = Object.values(teammate.player.metaRanks ?? {}).filter((rank) => rank > 0).length;
    const worn = Object.keys(teammate.look.cosmetics).length;
    const detail = [
      ranks === 0 ? "NO UPGRADES" : `${String(ranks)} OF ${String(options.shopItems)} UPGRADES`,
      ...(worn === 0 ? [] : [`${String(worn)} COSMETIC${worn === 1 ? "" : "S"}`]),
    ].join(" · ");
    return { label, weapon: options.weaponName(teammate.player.weapon), detail, ready: true };
  }

  function players(state: RoomState): MultiplayerPlayerView[] {
    // Player 1 made the room; each side sees itself as YOU and the other by their name.
    const name = (seat: Seat) =>
      seat === state.seat ? "YOU" : (state.peer?.look.playerName.toUpperCase() ?? "YOUR FRIEND");
    const of = (seat: Seat) => (seat === state.seat ? state.own : state.peer);
    return [row(`${name(0)} · PLAYER 1`, of(0)), row(`${name(1)} · PLAYER 2`, of(1))];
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
      if (room?.phase !== "ready" || room.seat !== 0 || !room.peer || !connection) return;
      const choices = replayStartOf({ ...options.choices(), otherPlayers: [room.peer.player] });
      if (choices) connection.start(choices);
      else abort("Could not prepare the Endless run.");
    },
    /** The HUD's team line during an online run: the run is holding for the teammate, or they left. */
    get teamNotice(): string | undefined {
      if (!lockstep || finishTick !== null) return undefined;
      if (lockstep.remoteLeaveTick !== null) return "YOUR TEAMMATE LEFT · PLAYING ON";
      if (options.rewardScreen(peerSeat(lockstep.seat)) !== "playing") return "YOUR TEAMMATE IS CHOOSING A REWARD…";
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
    /** Who the player at `index` is and what they wear, while a room is open; undefined otherwise. */
    lookOf(index: number): PlayerLook | undefined {
      if (!room) return undefined;
      return (index === room.seat ? room.own : index === peerSeat(room.seat) ? room.peer : undefined)?.look;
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
      // While the teammate's reward is open the run holds here, so their pick applies on this tick on both
      // devices and the next wave starts together; input delay would otherwise let this side run ahead.
      const choosing = options.rewardScreen(peerSeat(current.seat)) !== "playing";
      // Sending can synchronously end the room if the socket closes or backs up.
      const ready = !choosing && lockstep === current && current.canStep(tick);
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
    /** Whole seconds left on this player's open reward, or undefined when none is open. */
    get rewardSeconds(): number | undefined {
      if (!rewardOpen) return undefined;
      const left = REWARD_LIMIT_MS - (browserWindow.performance.now() - rewardOpen.since);
      return Math.max(0, Math.ceil(left / 1000));
    },
    reward(action: GameAction): void {
      if (!lockstep || options.rewardScreen(lockstep.seat) === "playing") return;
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
      // A teammate who leaves while their reward is open leaves the run there: the next wave need not wait.
      const peer = peerSeat(lockstep.seat);
      if (lockstep.remoteLeaveTick !== null && options.rewardScreen(peer) !== "playing" && !departed)
        depart(lockstep.seat);
      timeRewards(lockstep.seat);
    },
  };
}

/** The other player's loadout as their game sent it, or null when it is not one this game can read. */
export function readTeammate(value: unknown): Teammate | null {
  if (!isRecord(value)) return null;
  try {
    const name = typeof value.playerName === "string" ? value.playerName.trim().slice(0, 24) : "";
    return {
      player: readOtherPlayer({ ...value, metaRanks: value.metaRanks ?? {} }, "loadout"),
      look: { playerName: name || "Your friend", cosmetics: readCosmetics(value.cosmetics ?? {}, "loadout.cosmetics") },
    };
  } catch {
    return null;
  }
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
