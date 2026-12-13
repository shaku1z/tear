import { isRecord } from "../domain/records";
import { normalizeGameAction, type GameAction } from "../input/game-action";

export const ROOM_CODE_LENGTH = 12;
export const ROOM_PATH = "/rooms/";
export const ROOM_FRAGMENT = "coop";
export const MAX_WIRE_LENGTH = 16_384;
export const MAX_FRAME_ACTIONS = 48;
export const MAX_PENDING_TICKS = 240;
export const MAX_DELAY_TICKS = 60;
/**
 * Messages a relay forwards only if it says so when it pairs the room (`paired.accepts`). A game sends one only
 * to a relay that accepts it: a relay deployed before a message existed closes the socket on it.
 */
export const OPTIONAL_MESSAGES = ["pause", "next"] as const;
export type OptionalMessage = (typeof OPTIONAL_MESSAGES)[number];
/**
 * What a player wants once their run is over: another run with the same settings, or the room. "restart" ends a run
 * still going on both games; the other game ends its run too and answers "retry".
 */
export const NEXT_CHOICES = ["retry", "lobby", "restart"] as const;
export type NextChoice = (typeof NEXT_CHOICES)[number];
const ROOM_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz";
const roomCodePattern = new RegExp(`^[${ROOM_ALPHABET}]{${String(ROOM_CODE_LENGTH)}}$`);

export type Seat = 0 | 1;
export type PeerMessage =
  /**
   * `loadout` is what the player brings to the run beside their weapon; the receiving game reads it
   * (`readTeammate`). It is optional on the wire, so a relay deployed before it still accepts the hello (the relay
   * checks a message with this reader and forwards the text as sent).
   */
  | {
      readonly type: "hello";
      readonly build: string;
      readonly weapon: string;
      readonly loadout?: Readonly<Record<string, unknown>>;
    }
  | { readonly type: "probe" | "echo"; readonly id: number }
  | { readonly type: "timing"; readonly delay: number }
  | { readonly type: "start"; readonly delay: number; readonly choices: unknown }
  | { readonly type: "reward"; readonly tick: number; readonly action: GameAction }
  | { readonly type: "frame"; readonly tick: number; readonly actions: readonly GameAction[] }
  | { readonly type: "hash"; readonly tick: number; readonly hash: string; readonly final: boolean }
  /** This player's game opened (true) or closed (false) its pause menu during the run. */
  | { readonly type: "pause"; readonly paused: boolean }
  /**
   * What this player wants after the run. Sent after their last frame, so a run started after both players chose
   * never receives the frames of the run before it.
   */
  | { readonly type: "next"; readonly choice: NextChoice };
export type RoomMessage =
  | PeerMessage
  | { readonly type: "paired"; readonly accepts: readonly OptionalMessage[] }
  | { readonly type: "peer-left" };

/** The relay's word that both seats are taken, with the optional messages it forwards. */
export function pairedMessage(): string {
  return JSON.stringify({ type: "paired", accepts: OPTIONAL_MESSAGES });
}

export function normalizeRoomCode(value: string): string | null {
  const normalized = value.trim().toLowerCase().replaceAll("-", "");
  return roomCodePattern.test(normalized) ? normalized : null;
}

/** A room code as players read it: upper case in groups of four ("ABCD-EFGH-JKLM"). */
export function groupRoomCode(code: string): string {
  return (
    code
      .toUpperCase()
      .match(/.{1,4}/g)
      ?.join("-") ?? code
  );
}

export function createRoomCode(random: Pick<Crypto, "getRandomValues">): string {
  const bytes = random.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from(bytes, (byte) => ROOM_ALPHABET[byte & 31]).join("");
}

function whole(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function shortString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

export function readRoomMessage(text: unknown): RoomMessage | null {
  if (typeof text !== "string" || text.length > MAX_WIRE_LENGTH) return null;
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  switch (value.type) {
    case "paired":
      // A relay deployed before optional messages sends none: it accepts none.
      return {
        type: "paired",
        accepts: Array.isArray(value.accepts)
          ? OPTIONAL_MESSAGES.filter((name) => (value.accepts as unknown[]).includes(name))
          : [],
      };
    case "peer-left":
      return { type: "peer-left" };
    case "pause":
      return typeof value.paused === "boolean" ? { type: "pause", paused: value.paused } : null;
    case "next":
      return NEXT_CHOICES.find((choice) => choice === value.choice) === undefined
        ? null
        : { type: "next", choice: value.choice as NextChoice };
    case "hello":
      return shortString(value.build, 160) &&
        shortString(value.weapon, 32) &&
        (value.loadout === undefined || isRecord(value.loadout))
        ? {
            type: "hello",
            build: value.build,
            weapon: value.weapon,
            ...(value.loadout === undefined ? {} : { loadout: value.loadout }),
          }
        : null;
    case "probe":
    case "echo":
      return whole(value.id, 1, 16) ? { type: value.type, id: value.id } : null;
    case "timing":
      return whole(value.delay, 2, MAX_DELAY_TICKS) ? { type: "timing", delay: value.delay } : null;
    case "start":
      return whole(value.delay, 2, MAX_DELAY_TICKS) && isRecord(value.choices)
        ? { type: "start", delay: value.delay, choices: value.choices }
        : null;
    case "hash":
      return whole(value.tick, 0) &&
        typeof value.hash === "string" &&
        /^[0-9a-f]{16}$/.test(value.hash) &&
        typeof value.final === "boolean"
        ? { type: "hash", tick: value.tick, hash: value.hash, final: value.final }
        : null;
    case "reward": {
      const action = normalizeGameAction(value.action);
      return whole(value.tick, 0) && action.ok && isRewardAction(action.action)
        ? { type: "reward", tick: value.tick, action: action.action }
        : null;
    }
    case "frame": {
      if (!whole(value.tick, 1) || !Array.isArray(value.actions) || value.actions.length > MAX_FRAME_ACTIONS)
        return null;
      const actions: GameAction[] = [];
      for (const candidate of value.actions) {
        const normalized = normalizeGameAction(candidate);
        if (!normalized.ok || !isCombatAction(normalized.action)) return null;
        actions.push(normalized.action);
      }
      return { type: "frame", tick: value.tick, actions };
    }
    default:
      return null;
  }
}

export function isRewardAction(action: GameAction): boolean {
  switch (action.type) {
    case "draft-choice":
    case "draft-reroll":
    case "reserve-choice":
    case "tier-up-choice":
      return true;
    default:
      return false;
  }
}

export function isCombatAction(action: GameAction): boolean {
  return (
    action.type !== "player-left" &&
    action.type !== "pause" &&
    action.type !== "confirm" &&
    action.type !== "cancel" &&
    !isRewardAction(action)
  );
}
