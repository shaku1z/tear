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
import { invitedRoom, roomCodeIn, roomInvite } from "../../online/relay-url";
import { createRoomCode, groupRoomCode, isCombatAction, type Seat } from "../../online/wire";
import type { MultiplayerPlayerView, MultiplayerScreenView } from "../../presentation/screens/contracts";
import type { TeamNotice } from "../../presentation/world/contracts";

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
  /** The weapon's name and glyph players see. */
  readonly weapon: (id: string) => Readonly<{ name: string; glyph: string }>;
  /** The difficulty's name players see. */
  readonly difficultyName: (id: string) => string;
  /** The profile identity a look wears: its title's text and its banner, each only if worn. */
  readonly identity: (cosmetics: Loadout) => Pick<NonNullable<MultiplayerPlayerView["loadout"]>, "title" | "banner">;
  /** Every permanent rank the shop sells, for each player's "ranks owned" count. */
  readonly shopRanks: number;
  /** Opens the Multiplayer screen (an invite link). */
  readonly showRoom: () => void;
  /** This device's pause menu is open. */
  readonly paused: () => boolean;
  /**
   * Keeps this game running at full speed while its page is hidden, from the room through the run: a browser
   * slows a silent background page, and the other player's game waits on this one.
   */
  readonly keepAwake: (on: boolean) => void;
}

/** Who a player is and what they wear. */
export type PlayerLook = Readonly<{ playerName: string; cosmetics: Loadout }>;
/**
 * What a player brings to an online run: their start (weapon, META ranks, restored trail), their look, and the
 * difficulty they set, which is the run's when they made the room.
 */
type Teammate = Readonly<{ player: OtherRunPlayer; look: PlayerLook; difficulty?: string }>;

type RoomView = NonNullable<MultiplayerScreenView["online"]>;
interface RoomState {
  phase: RoomView["phase"];
  seat: Seat;
  code: string;
  invite: string;
  copied?: "link" | "code";
  own: Teammate;
  peer?: Teammate;
  connection?: Readonly<{ pingMs: number; delayTicks: number }>;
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
  /** When the teammate's game paused, or null while it has not. */
  let teammatePausedSince: number | null = null;
  /** The pause state last sent, so each change is sent once. */
  let sentPause = false;
  const STALL_NOTICE_MS = 500;
  /** How long a player has on each reward screen before a card is taken for them. */
  const REWARD_LIMIT_MS = 20_000;
  /** This player's open reward screen and when it opened, or null while none is open. */
  let rewardOpen: { screen: string; since: number } | null = null;

  function join(entry: string): void {
    const code = roomCodeIn(entry);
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
    teammatePausedSince = null;
    sentPause = false;
    options.keepAwake(false);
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
    // Both players may pass the room on: the friend who joined copies the same link and code.
    const invite = roomInvite(url(), code).href;
    const { weapon, metaRanks, restoredTrail, difficulty } = options.choices();
    const own: Teammate = { player: { weapon, metaRanks, restoredTrail }, look: options.look(), difficulty };
    room = { phase: "connecting", seat, code, own, invite };
    options.keepAwake(true);
    const next = new RoomConnection({
      relay,
      seat,
      code,
      build: options.build,
      loadout: { ...own.player, ...own.look, difficulty },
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
        // Load what the run needs now, while both players wait in the room, so the start does not: a game whose
        // tab is in the background when the host starts would otherwise hold the other game while it loads.
        void options.prepare().catch(() => undefined);
        room.phase = "ready";
        room.peer = peer;
        room.connection = { pingMs: Math.round(roundTripMs), delayTicks: delay };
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
      onPause: (paused) => {
        teammatePausedSince = paused ? (teammatePausedSince ?? browserWindow.performance.now()) : null;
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

  /** The teammate's name while a shared run is on and they are still in it; undefined otherwise. */
  function teammateName(): string | undefined {
    if (!lockstep || finishTick !== null || lockstep.remoteLeaveTick !== null) return undefined;
    return room?.peer?.look.playerName.toUpperCase() ?? "YOUR TEAMMATE";
  }

  function depart(local: Seat): void {
    departed = true;
    options.depart(peerSeat(local));
  }

  /** One seat's card: who sits there and what they bring, once their game has sent it. */
  function card(state: RoomState, seat: Seat): MultiplayerPlayerView {
    const teammate = seat === state.seat ? state.own : state.peer;
    const base = { host: seat === 0, you: seat === state.seat };
    if (!teammate) return base;
    const weapon = options.weapon(teammate.player.weapon);
    const { title, banner } = options.identity(teammate.look.cosmetics);
    const ranks = Object.values(teammate.player.metaRanks ?? {}).reduce((sum, rank) => sum + Math.max(0, rank), 0);
    return {
      ...base,
      loadout: {
        name: teammate.look.playerName.toUpperCase(),
        ...(title === undefined ? {} : { title }),
        ...(banner === undefined ? {} : { banner }),
        weapon: weapon.name,
        weaponGlyph: weapon.glyph,
        ranks: Math.min(ranks, options.shopRanks),
        totalRanks: options.shopRanks,
        cosmetics: Object.keys(teammate.look.cosmetics).length,
      },
    };
  }

  /** The run's difficulty is the host's: this player's own when they made the room, else the one the host sent. */
  function difficultyOf(state: RoomState): { difficulty?: string } {
    const difficulty = state.seat === 0 ? state.own.difficulty : state.peer?.difficulty;
    return difficulty === undefined ? {} : { difficulty: options.difficultyName(difficulty) };
  }

  return {
    view(): RoomView {
      if (!room) return { phase: "idle", host: false, players: [], ...(problem ? { message: problem } : {}) };
      return {
        phase: room.phase,
        code: groupRoomCode(room.code),
        host: room.seat === 0,
        ...(room.copied === undefined ? {} : { copied: room.copied }),
        players: [card(room, 0), card(room, 1)],
        ...difficultyOf(room),
        ...(room.connection === undefined ? {} : { connection: room.connection }),
        // The room's status and seats say where it is; a message is only for what happened (a friend left).
        ...(room.message === undefined ? {} : { message: room.message }),
      };
    },
    host(): void {
      connect(0, createRoomCode(browserWindow.crypto));
    },
    join,
    /** Copies the invite link to send, or the code to read out or type on another device. */
    copy(what: "link" | "code"): void {
      const current = room;
      if (!current) return;
      const text = what === "link" ? current.invite : groupRoomCode(current.code);
      browserWindow.navigator.clipboard.writeText(text).then(
        () => {
          if (room === current) {
            current.copied = what;
            delete current.message;
          }
        },
        () => {
          // The page may not have clipboard access (an unfocused or embedded page): the code stays on screen.
          if (room === current) current.message = "Could not copy. Read out the code instead.";
        },
      );
    },
    start(): void {
      if (room?.phase !== "ready" || room.seat !== 0 || !room.peer || !connection) return;
      const choices = replayStartOf({ ...options.choices(), otherPlayers: [room.peer.player] });
      if (choices) connection.start(choices);
      else abort("Could not prepare the Endless run.");
    },
    /**
     * The HUD's word about the teammate during an online run: they left (a line), or the run is holding for them
     * (a hold, saying why and for how long).
     */
    get teamNotice(): TeamNotice | undefined {
      if (!lockstep || finishTick !== null) return undefined;
      if (lockstep.remoteLeaveTick !== null) return { kind: "line", text: "YOUR TEAMMATE LEFT · PLAYING ON" };
      const now = browserWindow.performance.now();
      const name = teammateName() ?? "YOUR TEAMMATE";
      const held = (since: number) => clockText(now - since);
      if (teammatePausedSince !== null)
        return {
          kind: "hold",
          label: "PAUSED BY",
          name,
          detail: `THE RUN GOES ON WHEN THEY RESUME · ${held(teammatePausedSince)}`,
        };
      if (waitingSince === null) return undefined;
      if (options.rewardScreen(peerSeat(lockstep.seat)) !== "playing")
        return {
          kind: "hold",
          label: "CHOOSING A REWARD",
          name,
          detail: `THE NEXT WAVE STARTS WHEN THEY PICK · ${held(waitingSince)}`,
        };
      if (now - waitingSince < STALL_NOTICE_MS) return undefined;
      return { kind: "hold", label: "WAITING FOR", name, detail: `THEIR GAME · ${held(waitingSince)}` };
    },
    /**
     * Joins the room an invite link in the address bar names, at start or when one is pasted into an open game.
     * The caller waits until the player is somewhere the room screen can open, so a run is never left for it.
     * A link to the room this game is already in only shows the room.
     */
    checkInvite(): void {
      const current = url();
      const code = invitedRoom(current);
      if (!code) return;
      current.hash = "";
      browserWindow.history.replaceState(browserWindow.history.state, "", current);
      options.showRoom();
      if (room?.code !== code) connect(1, code);
    },
    get seat() {
      return lockstep?.seat;
    },
    /** The teammate's name while a shared run is on and they are still in it; undefined otherwise. */
    get teammateName(): string | undefined {
      return teammateName();
    },
    /** Who the player at `index` is and what they wear, while a room is open; undefined otherwise. */
    lookOf(index: number): PlayerLook | undefined {
      if (!room) return undefined;
      return (index === room.seat ? room.own : index === peerSeat(room.seat) ? room.peer : undefined)?.look;
    },
    get active() {
      return lockstep !== null && finishTick === null;
    },
    /** A room is open: the friend's game may be waiting on this one, from the room through the run. */
    get roomOpen() {
      return room !== null;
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
      const paused = options.paused();
      if (paused !== sentPause) {
        sentPause = paused;
        connection?.sendPause(paused);
      }
    },
  };
}

/** Minutes and seconds, as the HUD clock shows them: 0:07. */
function clockText(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The other player's loadout as their game sent it, or null when it is not one this game can read. */
export function readTeammate(value: unknown): Teammate | null {
  if (!isRecord(value)) return null;
  try {
    const name = typeof value.playerName === "string" ? value.playerName.trim().slice(0, 24) : "";
    // A game before the room showed the host's difficulty sends none; the room then shows it as the host's choice.
    const difficulty =
      typeof value.difficulty === "string" && /^[a-z0-9-]{1,32}$/.test(value.difficulty) ? value.difficulty : undefined;
    return {
      player: readOtherPlayer({ ...value, metaRanks: value.metaRanks ?? {} }, "loadout"),
      look: { playerName: name || "Your friend", cosmetics: readCosmetics(value.cosmetics ?? {}, "loadout.cosmetics") },
      ...(difficulty === undefined ? {} : { difficulty }),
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
