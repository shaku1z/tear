/**
 * Co-op seats (MULTIPLAYER_PLAN.md step 2, PR 6a): the controllers that joined as a player after the first, and
 * their input. While joining is open, a controller joins as the next player by pressing Start, unless it is the
 * controller the first player is using. A joined controller drives only its own player: it feeds that player's
 * lane of the one input buffer, and the first player's controller reader no longer sees it (`navigator`).
 *
 * A seat reads its controller the way the first player's reader does in play: the same preset, deadzones and
 * tether mode, the left stick and D-pad move, and the right stick aims. Outside play a joined controller works the
 * menus beside the first player's, so each player can make their own pick on a reward screen: it steps focus
 * (`menuStep`, the first player's reader's own directions) and confirms with A. It has no back, so it never leaves a
 * screen for the team.
 */
import { menuStep, type MenuStep } from "./browser-gamepad";
import type { GamepadNavigatorPort, GamepadSettings } from "./browser-input-contracts";
import type { SemanticInputLane } from "./semantic-buffer";

/** The Start button in the standard Gamepad API layout: it joins a controller. */
const START = 9;
/** D-pad buttons in the standard layout. */
const DPAD = { up: 12, down: 13, left: 14, right: 15 } as const;

/** What a seat reads its controller with: the shared preset and controller settings. */
export interface SeatPadSettings {
  readonly buttons: Readonly<{
    jump: readonly number[];
    dash: readonly number[];
    throw: readonly number[];
    tether: readonly number[];
  }>;
  readonly pad: Pick<GamepadSettings, "deadL" | "deadR" | "triggerThreshold" | "tetherMode" | "menuRepeat">;
}

export interface CoopSeatsOptions {
  readonly navigator: GamepadNavigatorPort;
  /** The lane of the player in `player` (counting from 0). */
  readonly lane: (player: number) => SemanticInputLane;
  /** The controller the first player's reader follows, and whether the first player is using a controller now. */
  readonly firstPlayerPad: () => Readonly<{ index: number; inUse: boolean }>;
  readonly settings: () => SeatPadSettings;
  /** A menu action from a joined controller, delivered as the first player's controller delivers its own. */
  readonly menu: (action: MenuStep | "confirm") => void;
  /** The most players a run holds. */
  readonly maxPlayers: number;
}

export interface CoopSeats {
  /** The joined controllers' indices; the first is player 2's. */
  readonly joined: () => readonly number[];
  readonly joining: () => boolean;
  /** Opens or closes joining. Closing keeps who joined. */
  readonly setJoining: (open: boolean) => void;
  /** Every joined controller leaves. */
  readonly leave: () => void;
  /**
   * Once per frame, before the first player's reader: joins, then each joined controller's input, which is play
   * input in play and menu input in a menu (`uiMode`).
   */
  readonly poll: (deltaSeconds: number, uiMode: boolean) => void;
  /** The controllers as the first player's reader sees them: a joined one is absent. */
  readonly navigator: GamepadNavigatorPort;
}

interface Seat {
  readonly index: number;
  readonly lane: SemanticInputLane;
  readonly was: Map<number, boolean>;
  tether: boolean;
  tetherWas: boolean;
  /** The menu step held last frame and the seconds until it repeats. */
  step: MenuStep | null;
  stepIn: number;
}

function buttonDown(gamepad: Gamepad, button: number, threshold: number): boolean {
  const state = gamepad.buttons[button];
  if (state === undefined) return false;
  if (button === 6 || button === 7) return state.pressed || state.value >= threshold;
  return state.pressed;
}

/** Feeds one joined controller's frame into its player's lane. */
function readSeat(seat: Seat, gamepad: Gamepad | null, settings: SeatPadSettings): void {
  if (gamepad === null) {
    seat.lane.setMovement(0, 0);
    return;
  }
  const { pad, buttons } = settings;
  const down = (button: number): boolean => buttonDown(gamepad, button, pad.triggerThreshold);
  const edge = (button: number): boolean => down(button) && seat.was.get(button) !== true;
  const ax = gamepad.axes[0] ?? 0,
    ay = gamepad.axes[1] ?? 0;
  const x = (ax > pad.deadL || down(DPAD.right) ? 1 : 0) - (ax < -pad.deadL || down(DPAD.left) ? 1 : 0);
  const y = (ay > 0.55 || down(DPAD.down) ? 1 : 0) - (ay < -0.5 || down(DPAD.up) ? 1 : 0);
  seat.lane.setMovement(x, y);
  if (buttons.jump.some(edge)) seat.lane.push({ type: "jump", phase: "pressed" });
  if (buttons.dash.some(edge)) seat.lane.push({ type: "dash", x: x * 1000, y: y * 1000 });
  const threw = buttons.throw.some(edge);
  if (threw) seat.lane.push({ type: "weapon", intent: "throw", phase: "pressed" });
  const tetherDown = buttons.tether.some(down);
  const tether =
    pad.tetherMode === "toggle" ? !threw && (tetherDown && !seat.tetherWas ? !seat.tether : seat.tether) : tetherDown;
  seat.tetherWas = tetherDown;
  if (tether !== seat.tether) {
    seat.tether = tether;
    seat.lane.push({ type: "weapon", intent: "primary", phase: tether ? "pressed" : "released" });
  }
  const rx = gamepad.axes[2] ?? 0,
    ry = gamepad.axes[3] ?? 0;
  if (Math.hypot(rx, ry) > pad.deadR) seat.lane.setAimVector(rx, ry);
  remember(seat, gamepad, down);
}

/** Remembers which of a controller's buttons are down, so the next frame sees only new presses. */
function remember(seat: Seat, gamepad: Gamepad, down: (button: number) => boolean): void {
  gamepad.buttons.forEach((_, button) => seat.was.set(button, down(button)));
}

/** Leaves play: the player stops, and a held tether lets go. */
function releasePlay(seat: Seat): void {
  seat.lane.setMovement(0, 0);
  if (!seat.tether) return;
  seat.tether = false;
  seat.lane.push({ type: "weapon", intent: "primary", phase: "released" });
}

/** Feeds one joined controller's frame into the menus: a step (repeating while held) and A to confirm. */
function readSeatMenu(
  seat: Seat,
  gamepad: Gamepad | null,
  menu: CoopSeatsOptions["menu"],
  deltaSeconds: number,
  pad: SeatPadSettings["pad"],
): void {
  releasePlay(seat);
  if (gamepad === null) return;
  const down = (button: number): boolean => buttonDown(gamepad, button, pad.triggerThreshold);
  const step = menuStep(gamepad, down);
  seat.stepIn -= deltaSeconds;
  if (step !== null && (step !== seat.step || seat.stepIn <= 0)) {
    menu(step);
    seat.stepIn = pad.menuRepeat;
  } else if (step === null) seat.stepIn = 0;
  seat.step = step;
  if (down(0) && seat.was.get(0) !== true) menu("confirm");
  remember(seat, gamepad, down);
}

export function createCoopSeats(options: CoopSeatsOptions): CoopSeats {
  const seats: Seat[] = [];
  let open = false;
  /** Start as each controller last showed it, so a held Start joins once. */
  const startWas = new Map<number, boolean>();
  const claimed = (index: number): boolean => seats.some((seat) => seat.index === index);
  /** Joins each controller whose Start went down this frame, while joining is open. */
  const join = (pads: readonly (Gamepad | null)[]): void => {
    const first = options.firstPlayerPad();
    pads.forEach((gamepad, index) => {
      const start = gamepad !== null && buttonDown(gamepad, START, 1);
      const pressed = start && startWas.get(index) !== true;
      startWas.set(index, start);
      if (!open || !pressed || claimed(index) || seats.length + 1 >= options.maxPlayers) return;
      if (index === first.index && first.inUse) return;
      // The Start press that joined is this seat's first frame, so it never also acts.
      seats.push({
        index,
        lane: options.lane(seats.length + 1),
        was: new Map([[START, true]]),
        tether: false,
        tetherWas: false,
        step: null,
        stepIn: 0,
      });
    });
  };
  return Object.freeze({
    joined: () => seats.map((seat) => seat.index),
    joining: () => open,
    setJoining: (next: boolean) => {
      open = next;
    },
    leave: () => {
      for (const seat of seats) seat.lane.setMovement(0, 0);
      seats.length = 0;
    },
    poll: (deltaSeconds: number, uiMode: boolean) => {
      const pads = options.navigator.getGamepads();
      join(pads);
      const settings = options.settings();
      for (const seat of seats) {
        const gamepad = pads[seat.index] ?? null;
        if (uiMode) readSeatMenu(seat, gamepad, options.menu, deltaSeconds, settings.pad);
        else readSeat(seat, gamepad, settings);
      }
    },
    navigator: Object.freeze({
      getGamepads: () => options.navigator.getGamepads().map((gamepad, index) => (claimed(index) ? null : gamepad)),
    }),
  });
}
