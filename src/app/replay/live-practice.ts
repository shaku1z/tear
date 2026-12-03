import type { TearLiveWorldAdapter } from "../../gameplay/snapshot/live-restore";
import type { BrowserInput } from "../../input/browser-input-contracts";
import type { LiveScreenNavigation } from "../interface/live-screen-navigation";
import type { LiveWorldComposition } from "../world/world-composition";
import { launchReplayPracticeChild } from "./practice-launch";
import type { LiveReplayPracticeSessionState } from "./practice-session";
import { createDefaultStateCodecRegistry } from "../../gameplay/snapshot/state-codec";

export interface LiveReplayPracticeOptions {
  readonly stateSetup: TearLiveWorldAdapter<unknown>;
  readonly practice: LiveReplayPracticeSessionState;
  readonly world: Pick<LiveWorldComposition, "state">;
  readonly navigation: Pick<LiveScreenNavigation, "setScreen">;
  readonly input: Pick<BrowserInput, "stopSemanticRecording">;
  /** The browser pointer-lock request, not the input-authority-owned one. */
  readonly requestPointerLock: () => void;
}

/** Launches an unranked practice run from a moment of a saved replay. */
export function createLiveReplayPractice(options: LiveReplayPracticeOptions) {
  const { stateSetup, navigation, practice } = options;
  const registry = createDefaultStateCodecRegistry();
  const hostState = options.world.state;
  const launch = (
    child: Parameters<typeof launchReplayPracticeChild>[0],
  ): ReturnType<typeof launchReplayPracticeChild> =>
    launchReplayPracticeChild(child, {
      registry,
      stateSetup,
      hasLiveWorld: () => hostState.run() !== null,
      practice,
      stopRecording: () => {
        options.input.stopSemanticRecording();
      },
      setPlaying: () => {
        navigation.setScreen("playing", { practiceLaunch: true });
      },
      requestPointer: options.requestPointerLock,
    });
  return Object.freeze({ launch });
}

export type LiveReplayPractice = ReturnType<typeof createLiveReplayPractice>;
