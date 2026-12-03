import type { ReplayPracticeChild } from "../../replay/practice-child";

/**
 * Owns the short-lived disposition of a player-launched practice run from a replay.
 * The immutable child stays separate from the restored production world so
 * terminal policy can reliably reject profile, ranking, and recording writes.
 */
export interface LiveReplayPracticeSessionState {
  readonly active: () => ReplayPracticeChild | null;
  readonly activate: (child: ReplayPracticeChild) => void;
  readonly clear: () => void;
}

export function createLiveReplayPracticeSessionState(): LiveReplayPracticeSessionState {
  let child: ReplayPracticeChild | null = null;
  return Object.freeze({
    active: () => child,
    activate: (value) => {
      child = value;
    },
    clear: () => {
      child = null;
    },
  } satisfies LiveReplayPracticeSessionState);
}
