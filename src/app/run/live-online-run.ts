import type { GameAction } from "../../input/game-action";
import { commandPlayer, type CommandEnvelope } from "../../domain/envelopes";
import { isRecord } from "../../domain/records";
import { isRunSeed, type RunStartChoices } from "../../gameplay/run/run-start-choices";
import { isWeaponId } from "../../gameplay/weapon-selection";
import { REPLAY_CHECKPOINT_TICKS, readReplayStart, replayStartChoices, replayStartOf } from "../../replay/record";
import type { OnlineLockstep } from "../../online/lockstep";
import { RoomConnection } from "../../online/room-connection";
import { invitedRoom, roomInvite } from "../../online/relay-url";
import { createRoomCode, isCombatAction, normalizeRoomCode, type Seat } from "../../online/wire";
import { createOnlineRoomDialog } from "../../online/room-dialog";

interface LiveOnlineRunOptions {
  readonly browserWindow: Window;
  readonly browserDocument: Document;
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
}

export function createLiveOnlineRun(options: LiveOnlineRunOptions, relay: URL) {
  const { browserWindow, browserDocument } = options;
  const url = () => new URL(browserWindow.location.href);
  let connection: RoomConnection | null = null;
  let lockstep: OnlineLockstep | null = null;
  let finishTick: number | null = null;
  let coinMagnetRank: number | undefined;
  let departed = false;
  const rewards: { tick: number; seat: Seat; action: GameAction }[] = [];
  const peerSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
  const dialog = createOnlineRoomDialog(browserDocument, {
    host: () => {
      connect(0, createRoomCode(browserWindow.crypto));
    },
    join: (entry) => {
      const code = normalizeRoomCode(entry);
      if (code) connect(1, code);
      else dialog.lobby("Check the invite code and try again.");
    },
    leave: () => {
      leave();
    },
  });

  function leave(): void {
    connection?.close();
    connection = null;
    lockstep = null;
    finishTick = null;
    coinMagnetRank = undefined;
    rewards.length = 0;
    dialog.hideStatus();
  }

  function abort(message: string): void {
    if (lockstep && finishTick === null) options.stop("online-room-ended");
    leave();
    dialog.lobby(message);
  }

  function connect(seat: Seat, code: string): void {
    leave();
    departed = false;
    const address = seat === 0 ? roomInvite(url(), code).href : undefined;
    dialog.connecting(seat, code, address);
    const next = new RoomConnection({
      relay,
      seat,
      code,
      build: options.build,
      weapon: options.weapon(),
      ticksPerSecond: REPLAY_CHECKPOINT_TICKS,
      onOpen: () => {
        dialog.waiting(seat);
      },
      onReady: ({ peerWeapon, delay, roundTripMs }) => {
        if (!isWeaponId(peerWeapon)) {
          abort("The other player selected an unknown weapon.");
          return;
        }
        dialog.ready(seat, delay, roundTripMs, () => {
          const choices = replayStartOf({ ...options.choices(), otherPlayers: [{ weapon: peerWeapon }] });
          if (choices) next.start(choices);
          else abort("Could not prepare the Endless run.");
        });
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
            dialog.closeLobby();
            dialog.playing(seat, ready.delay);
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
        dialog.left();
      },
      onError: abort,
    });
    connection = next;
  }

  function depart(local: Seat): void {
    departed = true;
    options.depart(peerSeat(local));
  }

  return {
    open: () => {
      dialog.lobby();
    },
    checkInvite(): void {
      const current = url();
      const code = invitedRoom(current);
      if (!code) return;
      current.hash = "";
      browserWindow.history.replaceState(browserWindow.history.state, "", current);
      dialog.lobby(undefined, code);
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
      return lockstep === current && current.canStep(tick);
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
      if (lockstep.remoteLeaveTick === null) dialog.reward(chooser >= 0 && lockstep.seat !== chooser);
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
