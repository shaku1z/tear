import type { LeaderboardsScreenView } from "./contracts";

/** The Leaderboards' colour: the podium's gold. */
export const LEADERBOARD_HUE = "#e0a326";

/** Copy for the designed non-ready states, shared by the ranked board and the feed, on the sheet and the phone. */
export function leaderboardState(view: LeaderboardsScreenView, feed: boolean) {
  const status = view.status ?? (view.signInRequired ? "signin" : "ready");
  if (status === "ready") return undefined;
  const copy = {
    signin: [
      "☰",
      feed ? "Sign in to see the replay feed" : "Sign in to compete",
      view.message ?? "Global boards need an account — your runs are waiting to count.",
    ],
    loading: ["◌", feed ? "Loading the feed…" : "Loading the ranks…", ""],
    offline: [
      "⚠",
      feed ? "Can't reach the replay feed" : "Can't reach the leaderboards",
      "Check your connection and open this tab again. Your local bests stay in PROFILE ▸ BESTS.",
    ],
    empty: [
      feed ? "▶" : "★",
      feed ? "Nothing published yet" : "No runs on this board yet",
      feed
        ? "Share a run from PROFILE ▸ REPLAYS and it appears here."
        : "Finish a run in this mode and difficulty to set the first record.",
    ],
  } as const;
  const [glyph, line, detail] = copy[status];
  return { status, glyph, line, detail: detail || undefined };
}
