import { SemanticInputBuffer } from "./semantic-buffer";
import { createCoopSeats, type CoopSeats, type CoopSeatsOptions } from "./coop-seats";
import type { Insets, BrowserInputConfig, GamepadNavigatorPort, Overscan } from "./browser-input-contracts";

export interface LegacyBrowserPorts {
  readonly config: BrowserInputConfig;
  readonly safeArea: Insets;
  readonly overscan: Overscan;
  readonly window: Window;
  readonly document: Document;
  readonly navigator: Navigator;
  readonly performance: Performance;
}

export interface LegacyInputFactoryDependencies extends LegacyBrowserPorts {
  readonly semantic: SemanticInputBuffer;
}

export interface LegacyGamepadFactoryDependencies<TInput> {
  readonly config: BrowserInputConfig;
  readonly window: Window;
  /** The controllers as the first player's reader sees them: a controller joined as another player is absent. */
  readonly navigator: GamepadNavigatorPort;
  readonly input: TInput;
  readonly semantic: SemanticInputBuffer;
}

export interface LegacyInputFactories<TInput, TPad, TPresets> {
  readonly createInput: (dependencies: LegacyInputFactoryDependencies) => TInput;
  readonly createGamepad: (dependencies: LegacyGamepadFactoryDependencies<TInput>) => Readonly<{
    PAD: TPad;
    PAD_PRESETS: TPresets;
  }>;
}

/** Explicitly composes the temporary callable surface consumed by classic game files. */
export function createLegacyInputCompatibility<TInput, TPad, TPresets>(
  ports: LegacyBrowserPorts,
  factories: LegacyInputFactories<TInput, TPad, TPresets>,
  /** How co-op seats read the first player's controller and the shared controller settings. */
  seatPorts: Readonly<{
    maxPlayers: number;
    read: (
      composed: Readonly<{ Input: TInput; PAD: TPad; PAD_PRESETS: TPresets }>,
    ) => Pick<CoopSeatsOptions, "firstPlayerPad" | "settings" | "menu">;
  }>,
): Readonly<{
  Input: TInput;
  PAD: TPad;
  PAD_PRESETS: TPresets;
  semanticInput: SemanticInputBuffer;
  seats: CoopSeats;
}> {
  const semanticInput = new SemanticInputBuffer();
  const Input = factories.createInput({ ...ports, semantic: semanticInput });
  let composed: Readonly<{ Input: TInput; PAD: TPad; PAD_PRESETS: TPresets }> | null = null;
  const read = () => {
    if (composed === null) throw new Error("co-op seats read before the controller reader exists");
    return seatPorts.read(composed);
  };
  const seats = createCoopSeats({
    navigator: { getGamepads: () => ports.navigator.getGamepads() },
    lane: (player) => semanticInput.lane(player),
    firstPlayerPad: () => read().firstPlayerPad(),
    settings: () => read().settings(),
    menu: (action) => {
      read().menu(action);
    },
    maxPlayers: seatPorts.maxPlayers,
  });
  const { PAD, PAD_PRESETS } = factories.createGamepad({
    config: ports.config,
    window: ports.window,
    navigator: seats.navigator,
    input: Input,
    semantic: semanticInput,
  });
  composed = Object.freeze({ Input, PAD, PAD_PRESETS });
  return Object.freeze({ Input, PAD, PAD_PRESETS, semanticInput, seats });
}
