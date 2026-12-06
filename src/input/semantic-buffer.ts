import { EnvelopeSequencer, type CommandEnvelope } from "../domain/envelopes";
import type { GameAction } from "./game-action";
import { AIM_MAGNITUDE_SCALE, AIM_TURN_SCALE, INPUT_AXIS_SCALE, normalizeGameAction } from "./game-action";

export type SemanticInputListener = (envelope: CommandEnvelope<GameAction>) => void;

function axis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-1, Math.min(1, value)) * INPUT_AXIS_SCALE);
}

/** One player's device input: the actions that player's devices feed (MULTIPLAYER_PLAN.md step 2, PR 6a). */
export interface SemanticInputLane {
  setMovement(x: number, y: number): void;
  setAimVector(x: number, y: number): void;
  push(candidate: unknown): void;
}

/** One player's unsealed input: one-shot actions in order, and the movement and aim levels. */
class LaneState {
  readonly pendingEdges: GameAction[] = [];
  movement: Extract<GameAction, { type: "move" }> = Object.freeze({ type: "move", x: 0, y: 0 });
  movementDirty = false;
  aim: GameAction | undefined;
  aimDirty = false;

  setMovement(x: number, y: number): void {
    const next = Object.freeze({ type: "move" as const, x: axis(x), y: axis(y) });
    if (next.x === this.movement.x && next.y === this.movement.y) return;
    this.movement = next;
    this.movementDirty = true;
  }

  setAimVector(x: number, y: number): void {
    const length = Math.hypot(x, y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || length < 1e-9) return;
    const radians = Math.atan2(y, x);
    const normalized = radians < 0 ? radians + Math.PI * 2 : radians;
    const turn = Math.round((normalized / (Math.PI * 2)) * AIM_TURN_SCALE) % AIM_TURN_SCALE;
    const magnitude = Math.round(Math.max(0, Math.min(1, length)) * AIM_MAGNITUDE_SCALE);
    this.setAim(Object.freeze({ type: "aim", turn, magnitude }));
  }

  setAim(aim: Extract<GameAction, { type: "aim" }>): void {
    if (this.aim?.type === "aim" && this.aim.turn === aim.turn && this.aim.magnitude === aim.magnitude) return;
    this.aim = aim;
    this.aimDirty = true;
  }

  push(candidate: unknown): void {
    const normalized = normalizeGameAction(candidate);
    if (!normalized.ok) throw new TypeError(normalized.reason);
    if (normalized.action.type === "move")
      this.setMovement(normalized.action.x / INPUT_AXIS_SCALE, normalized.action.y / INPUT_AXIS_SCALE);
    else if (normalized.action.type === "aim") this.setAim(normalized.action);
    else this.pendingEdges.push(normalized.action);
  }

  /** The actions to seal this tick, in order: movement, aim, then one-shot actions. */
  take(): GameAction[] {
    const actions: GameAction[] = [];
    if (this.movementDirty) actions.push(this.movement);
    if (this.aimDirty && this.aim !== undefined) actions.push(this.aim);
    actions.push(...this.pendingEdges);
    this.movementDirty = false;
    this.aimDirty = false;
    this.pendingEdges.length = 0;
    return actions;
  }

  discardUnsealed(): void {
    this.pendingEdges.length = 0;
    this.movementDirty = true;
    this.aimDirty = this.aim !== undefined;
  }

  discardPresses(): void {
    const releases = this.pendingEdges.filter((action) => "phase" in action && action.phase === "released");
    this.pendingEdges.length = 0;
    this.pendingEdges.push(...releases);
  }

  reset(): void {
    this.pendingEdges.length = 0;
    this.movement = Object.freeze({ type: "move", x: 0, y: 0 });
    this.movementDirty = false;
    this.aim = undefined;
    this.aimDirty = false;
  }
}

/**
 * Render/device events enter without a simulation timestamp and are sealed into
 * replay commands only when the fixed-step owner drains the next simulation tick.
 * Each player has a lane (`lane(player)`); the buffer's own methods are the first
 * player's. One sequencer numbers every player's actions, in player order within a
 * tick, and recording, discards and resets apply to every lane.
 */
export class SemanticInputBuffer {
  readonly #lanes = new Map<number, LaneState>([[0, new LaneState()]]);
  readonly #listeners = new Set<SemanticInputListener>();
  readonly #sequencer: EnvelopeSequencer;
  #recording = false;

  constructor(sequencer = new EnvelopeSequencer()) {
    this.#sequencer = sequencer;
  }

  get recording(): boolean {
    return this.#recording;
  }

  /** Highest tick this buffer's sequencer has sealed an envelope at (0 when none). */
  get lastSealedTick(): number {
    return this.#sequencer.lastTick;
  }

  startRecording(): void {
    this.reset();
    this.#sequencer.reset();
    this.#recording = true;
  }

  stopRecording(): void {
    this.#recording = false;
    this.reset();
  }

  /**
   * Drops unsealed one-shot actions without resetting the sequencer. This is
   * used when a live run leaves gameplay (pause/reward/menu) so a later resume
   * cannot replay an old jump, dash, throw, or UI-derived edge. Current level
   * controls are deliberately marked dirty for the next canonical tick.
   */
  discardUnsealed(): void {
    if (!this.#recording) return;
    for (const lane of this.#lanes.values()) lane.discardUnsealed();
  }

  /**
   * Drops every unsealed press (jump, dash, throw, ability, confirm and the like) and keeps
   * releases, movement and aim. Used when a scene hands control back: the press that ended it
   * must not also act, but a button the player lets go of is still let go of.
   */
  discardPresses(): void {
    if (!this.#recording) return;
    for (const lane of this.#lanes.values()) lane.discardPresses();
  }

  setMovement(x: number, y: number): void {
    this.lane(0).setMovement(x, y);
  }

  setAimVector(x: number, y: number): void {
    this.lane(0).setAimVector(x, y);
  }

  push(candidate: unknown): void {
    this.lane(0).push(candidate);
  }

  /** The input of the player in `player` (counting from 0); nothing enters it while the buffer is not recording. */
  lane(player: number): SemanticInputLane {
    if (!Number.isSafeInteger(player) || player < 0) throw new RangeError("player must be a non-negative integer");
    let state = this.#lanes.get(player);
    if (state === undefined) {
      state = new LaneState();
      this.#lanes.set(player, state);
    }
    const lane = state;
    return {
      setMovement: (x, y) => {
        if (this.#recording) lane.setMovement(x, y);
      },
      setAimVector: (x, y) => {
        if (this.#recording) lane.setAimVector(x, y);
      },
      push: (candidate) => {
        if (this.#recording) lane.push(candidate);
      },
    };
  }

  drain(tick: number): readonly CommandEnvelope<GameAction>[] {
    if (!this.#recording) return Object.freeze([]);
    const envelopes: CommandEnvelope<GameAction>[] = [];
    for (const player of [...this.#lanes.keys()].sort((a, b) => a - b))
      for (const action of this.#lanes.get(player)?.take() ?? []) {
        const sealed = this.#sequencer.command(tick, action);
        envelopes.push(player === 0 ? sealed : Object.freeze({ ...sealed, player }));
      }
    for (const envelope of envelopes) for (const listener of this.#listeners) listener(envelope);
    return Object.freeze(envelopes);
  }

  subscribe(listener: SemanticInputListener): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  reset(): void {
    for (const lane of this.#lanes.values()) lane.reset();
  }
}
