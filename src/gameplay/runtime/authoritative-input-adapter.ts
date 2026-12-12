import type { CommandEnvelope } from "../../domain/envelopes";
import type { GameAction } from "../../input/game-action";
import type { AuthoritativeInputs } from "./authoritative-input";
import type { TearSimulationActionPort } from "./tear-simulation-runtime";
import type { BladePlayerPort, BladePoint } from "../entities/blade-contracts";
import type { PlayerInputPort } from "../entities/player";

interface LiveInputPlayer extends BladePlayerPort {
  aiInput?: PlayerInputPort;
  /** A down player (co-op) acts on nothing: their actions wait until they are revived. */
  readonly down?: boolean;
  readonly departed?: boolean;
  readonly tuning: Readonly<{ blade: Readonly<{ aimRadius: number }> }>;
}
interface LiveInputBlade {
  lmbOverride?: boolean;
  aimOverride?: BladePoint;
  handPos(player: BladePlayerPort): BladePoint;
  reseatHeld(hand: BladePoint, aim: BladePoint): void;
}

export interface LiveAuthoritativeInputAdapter {
  readonly actionPort: TearSimulationActionPort;
  consumeThrow(fallback: () => boolean): boolean;
  clear(): void;
}

export interface LiveAuthoritativeInputAdapterOptions {
  /** Every player in the world, in player order. */
  players(): readonly LiveInputPlayer[];
  /** Their blades, in the same order. */
  blades(): readonly LiveInputBlade[];
  /** The acting player (the world's `player()`). */
  player(): LiveInputPlayer;
}

const no = (): boolean => false;
/** What a down player's body and blade read: no movement, jump, dash or throw, and no buzz. */
const DOWN_INPUT: PlayerInputPort = Object.freeze({
  right: no,
  left: no,
  up: no,
  down: no,
  dashPressed: no,
  jumpPressed: no,
  consumeThrow: no,
  buzz: () => undefined,
});

/**
 * Browser-world projection for canonical actions. The portable simulation
 * runtime sees only TearSimulationActionPort; legacy AI/blade overrides stay
 * confined to this outward live adapter.
 */
export function createLiveAuthoritativeInputAdapter(
  options: LiveAuthoritativeInputAdapterOptions,
): LiveAuthoritativeInputAdapter {
  const apply = (inputs: AuthoritativeInputs, tick: number, actions: readonly CommandEnvelope<GameAction>[]): void => {
    const players = options.players();
    const blades = options.blades();
    inputs.beginTick(tick, actions, players.length);
    players.forEach((player, index) => {
      const blade = blades[index];
      if (blade === undefined) throw new Error(`player ${String(index)} has no blade`);
      const input = inputs.of(index);
      const radius = player.tuning.blade.aimRadius;
      if (player.departed === true) input.reset();
      if (player.down === true || player.departed === true) {
        // The blade rests in the hand. The player's actions still reach their input state, so a revived
        // player moves and aims as they are holding the controls then.
        player.aiInput = DOWN_INPUT;
        blade.lmbOverride = false;
        blade.aimOverride = blade.handPos(player);
        return;
      }
      player.aiInput = input;
      blade.lmbOverride = input.primaryHeld;
      const aim = input.aimVector();
      const hand = blade.handPos(player);
      blade.aimOverride = { x: hand.x + aim.x * radius, y: hand.y + aim.y * radius };
      // A hand-back of control seats the blade still along this tick's aim, so play never opens
      // with a swing toward wherever the pointer went while it was stopped.
      if (input.consumeResume()) blade.reseatHeld(hand, { x: aim.x * radius, y: aim.y * radius });
    });
  };
  return Object.freeze({
    actionPort: Object.freeze({ apply }),
    consumeThrow(fallback: () => boolean): boolean {
      return options.player().aiInput?.consumeThrow?.() ?? fallback();
    },
    clear(): void {
      for (const player of options.players()) delete player.aiInput;
      for (const blade of options.blades()) {
        delete blade.lmbOverride;
        delete blade.aimOverride;
      }
    },
  });
}
