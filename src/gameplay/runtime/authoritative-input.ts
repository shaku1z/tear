import { commandPlayer, type CommandEnvelope } from "../../domain/envelopes";
import { AIM_MAGNITUDE_SCALE, AIM_TURN_SCALE, INPUT_AXIS_SCALE } from "../../domain/input-scales";
import type { GameAction } from "../../input/game-action";
import { GameMath } from "../../domain/geometry";

export interface AuthoritativeInputSnapshot {
  readonly tick: number;
  readonly moveX: number;
  readonly moveY: number;
  readonly aimTurn: number;
  /** Omitted legacy/full-scale snapshots assume full magnitude; omission cannot attest historical partial input. */
  readonly aimMagnitude?: number;
  readonly primaryHeld: boolean;
}

/** One player's input, held between ticks. */
export class AuthoritativeInputState {
  #tick = 0;
  #moveX = 0;
  #moveY = 0;
  #aimTurn = 0;
  #aimMagnitude = AIM_MAGNITUDE_SCALE;
  #primaryHeld = false;
  #jumpPressed = false;
  #dashPressed = false;
  #dashX = 0;
  #dashY = 0;
  #throwPressed = false;
  #resumed = false;

  beginTick(tick: number, envelopes: readonly CommandEnvelope<GameAction>[]): void {
    if (!Number.isSafeInteger(tick) || tick < this.#tick)
      throw new RangeError("authoritative input ticks must be monotonic");
    this.#tick = tick;
    this.#jumpPressed = false;
    this.#dashPressed = false;
    this.#dashX = 0;
    this.#dashY = 0;
    this.#throwPressed = false;
    this.#resumed = false;
    for (const envelope of envelopes) {
      if (envelope.tick !== tick) throw new RangeError("action envelope tick does not match the authoritative step");
      const action = envelope.command;
      switch (action.type) {
        case "move":
          this.#moveX = action.x;
          this.#moveY = action.y;
          break;
        case "aim":
          this.#aimTurn = action.turn;
          this.#aimMagnitude = action.magnitude ?? AIM_MAGNITUDE_SCALE;
          break;
        case "weapon":
          if (action.intent === "primary") this.#primaryHeld = action.phase === "pressed";
          if (action.intent !== "primary" && action.phase === "pressed") this.#throwPressed = true;
          break;
        case "jump":
          this.#jumpPressed = action.phase === "pressed";
          break;
        case "dash":
          this.#dashPressed = true;
          this.#dashX = action.x;
          this.#dashY = action.y;
          break;
        case "resume":
          this.#resumed = true;
          break;
        default:
          break;
      }
    }
  }

  #directionX(): number {
    return this.#dashPressed && this.#dashX !== 0 ? this.#dashX : this.#moveX;
  }
  #directionY(): number {
    return this.#dashPressed && this.#dashY !== 0 ? this.#dashY : this.#moveY;
  }
  right(): boolean {
    return this.#directionX() > 0;
  }
  left(): boolean {
    return this.#directionX() < 0;
  }
  up(): boolean {
    return this.#directionY() < 0;
  }
  down(): boolean {
    return this.#directionY() > 0;
  }
  jumpPressed(): boolean {
    return this.#jumpPressed;
  }
  dashPressed(): boolean {
    return this.#dashPressed;
  }
  consumeThrow(): boolean {
    const value = this.#throwPressed;
    this.#throwPressed = false;
    return value;
  }
  /** True on the tick control was handed back to the player; reading it clears it. */
  consumeResume(): boolean {
    const value = this.#resumed;
    this.#resumed = false;
    return value;
  }
  buzz(): void {
    /* haptics stay in the device adapter */
  }
  get primaryHeld(): boolean {
    return this.#primaryHeld;
  }

  aimVector(): Readonly<{ x: number; y: number }> {
    const angle = (this.#aimTurn / AIM_TURN_SCALE) * Math.PI * 2;
    const magnitude = this.#aimMagnitude / AIM_MAGNITUDE_SCALE;
    return Object.freeze({ x: GameMath.cos(angle) * magnitude, y: GameMath.sin(angle) * magnitude });
  }

  snapshot(): AuthoritativeInputSnapshot {
    return Object.freeze({
      tick: this.#tick,
      moveX: this.#moveX / INPUT_AXIS_SCALE,
      moveY: this.#moveY / INPUT_AXIS_SCALE,
      aimTurn: this.#aimTurn,
      ...(this.#aimMagnitude === AIM_MAGNITUDE_SCALE ? {} : { aimMagnitude: this.#aimMagnitude }),
      primaryHeld: this.#primaryHeld,
    });
  }

  /** Restores only durable held-input state; one-tick press edges never cross a keyframe. */
  restore(snapshot: AuthoritativeInputSnapshot): void {
    if (
      !Number.isSafeInteger(snapshot.tick) ||
      snapshot.tick < 0 ||
      !Number.isFinite(snapshot.moveX) ||
      !Number.isFinite(snapshot.moveY) ||
      !Number.isFinite(snapshot.aimTurn) ||
      typeof snapshot.primaryHeld !== "boolean" ||
      (snapshot.aimMagnitude !== undefined &&
        (!Number.isSafeInteger(snapshot.aimMagnitude) ||
          snapshot.aimMagnitude < 0 ||
          snapshot.aimMagnitude > AIM_MAGNITUDE_SCALE))
    ) {
      throw new TypeError("authoritative input snapshot is invalid");
    }
    this.#tick = snapshot.tick;
    this.#moveX = Math.round(snapshot.moveX * INPUT_AXIS_SCALE);
    this.#moveY = Math.round(snapshot.moveY * INPUT_AXIS_SCALE);
    this.#aimTurn = Math.round(snapshot.aimTurn);
    this.#aimMagnitude = snapshot.aimMagnitude ?? AIM_MAGNITUDE_SCALE;
    this.#primaryHeld = snapshot.primaryHeld;
    this.#jumpPressed = false;
    this.#dashPressed = false;
    this.#dashX = 0;
    this.#dashY = 0;
    this.#throwPressed = false;
    this.#resumed = false;
  }

  reset(): void {
    this.#tick = 0;
    this.#moveX = 0;
    this.#moveY = 0;
    this.#aimTurn = 0;
    this.#aimMagnitude = AIM_MAGNITUDE_SCALE;
    this.#primaryHeld = false;
    this.#jumpPressed = false;
    this.#dashPressed = false;
    this.#dashX = 0;
    this.#dashY = 0;
    this.#throwPressed = false;
    this.#resumed = false;
  }
}

/** Every player's input, in player order. Each action goes to the player it names. */
export class AuthoritativeInputs {
  readonly #players: AuthoritativeInputState[] = [new AuthoritativeInputState()];

  /** The first player's input: solo play's, and the one a checkpoint keeps. */
  get first(): AuthoritativeInputState {
    return this.of(0);
  }

  of(player: number): AuthoritativeInputState {
    const input = this.#players[player];
    if (input === undefined) throw new RangeError(`player ${String(player)} has no input in this world`);
    return input;
  }

  /** Starts a tick for a world of `players` players, giving each player the actions that name them. */
  beginTick(tick: number, envelopes: readonly CommandEnvelope<GameAction>[], players: number): void {
    for (const envelope of envelopes)
      if (commandPlayer(envelope) >= players)
        throw new RangeError(`an action names player ${String(commandPlayer(envelope))}, who is not in this world`);
    while (this.#players.length < players) this.#players.push(new AuthoritativeInputState());
    this.#players.length = Math.max(1, players);
    if (this.#players.length === 1) {
      this.first.beginTick(tick, envelopes);
      return;
    }
    this.#players.forEach((input, player) => {
      input.beginTick(
        tick,
        envelopes.filter((envelope) => commandPlayer(envelope) === player),
      );
    });
  }

  reset(): void {
    this.#players.length = 1;
    this.first.reset();
  }
}
