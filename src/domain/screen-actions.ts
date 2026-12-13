/**
 * Semantic screen-control protocol shared by presentation and outward runtime
 * adapters. It names commands only; it has no Canvas, DOM, or renderer
 * dependency, so automation contracts can refer to a control without importing
 * the presentation layer that drew it.
 */
import type { AppScreen } from "./screen-catalog";
import type { PracticeTab } from "./practice-tab";

/** Where a run is left for once it has ended; the main menu unless named. */
export type RunExitScreen = "menu" | "setup";

export type ScreenAction =
  | { readonly type: "navigate"; readonly to: AppScreen; readonly resetScroll?: boolean; readonly tab?: string }
  /** Return to the screen this one was opened from, at the control the player left (the main menu if none). */
  | { readonly type: "navigate.back" }
  | { readonly type: "menu.resumeFinale" }
  | { readonly type: "menu.claimFinale" }
  | { readonly type: "setup.selectMode"; readonly id: string }
  | { readonly type: "setup.selectDifficulty"; readonly id: string }
  | { readonly type: "setup.selectWeapon"; readonly id: string }
  | { readonly type: "setup.selectBoss"; readonly id: string }
  | { readonly type: "setup.start" }
  /** Co-op on the setup screen: open joining, close it keeping who joined, or let every joined player leave. */
  | { readonly type: "setup.coop" }
  | { readonly type: "multiplayer.host" }
  | { readonly type: "multiplayer.join" }
  | { readonly type: "multiplayer.copy"; readonly what: "link" | "code" }
  | { readonly type: "multiplayer.start" }
  | { readonly type: "multiplayer.leave" }
  | { readonly type: "codex.selectTab"; readonly id: string }
  | { readonly type: "codex.selectFilter"; readonly id: string }
  | { readonly type: "codex.cycleSort" }
  | { readonly type: "codex.inspect"; readonly id: string }
  | { readonly type: "shop.buy"; readonly id: string }
  | { readonly type: "shop.selectTab"; readonly id: string }
  | { readonly type: "shop.selectCategory"; readonly id: string }
  | { readonly type: "shop.inspect"; readonly id: string | null }
  | { readonly type: "shards.buy"; readonly id: string }
  /** Equip an owned cosmetic in its slot; a null id puts the game look back. */
  | { readonly type: "shards.equip"; readonly slot: string; readonly id: string | null }
  /** Save a copy of the loadout in use as a new loadout, and use it. */
  | { readonly type: "shards.newLoadout" }
  | { readonly type: "shards.useLoadout"; readonly id: string }
  | { readonly type: "shards.renameLoadout"; readonly id: string }
  /** The first press asks; a later deliberate press deletes. */
  | { readonly type: "shards.deleteLoadout"; readonly id: string }
  | { readonly type: "profile.selectTab"; readonly id: string }
  /** The REPLAYS list's filter: all, bests or pinned. */
  | { readonly type: "profile.filterReplays"; readonly id: string }
  | { readonly type: "profile.watchReplay"; readonly id: string }
  | { readonly type: "profile.downloadReplay"; readonly id: string }
  | { readonly type: "profile.importReplay" }
  | { readonly type: "profile.signIn" }
  | { readonly type: "profile.signOut" }
  | { readonly type: "profile.rename" }
  | { readonly type: "profile.openAchievements" }
  | { readonly type: "profile.play" }
  | { readonly type: "profile.pinReplay"; readonly id: string; readonly pinned: boolean }
  | { readonly type: "profile.publishReplay"; readonly id: string }
  | { readonly type: "profile.deleteReplay"; readonly id: string }
  | { readonly type: "achievements.selectCategory"; readonly id: string }
  | { readonly type: "achievements.inspect"; readonly id: string }
  | { readonly type: "leaderboards.selectTab"; readonly id: string }
  | { readonly type: "leaderboards.selectBoard"; readonly id: string }
  | { readonly type: "leaderboards.watchReplay"; readonly id: string }
  | { readonly type: "replay.togglePause" }
  | { readonly type: "replay.seek"; readonly delta: number }
  | { readonly type: "replay.seekTo"; readonly fraction: number }
  | { readonly type: "replay.jumpChapter"; readonly direction: -1 | 1 }
  | { readonly type: "replay.restart" }
  | { readonly type: "replay.practice" }
  | { readonly type: "replay.race" }
  | { readonly type: "replay.editor.toggle" }
  | { readonly type: "replay.editor.appendClip" }
  | { readonly type: "replay.editor.media"; readonly command: "markIn" | "clear" | "export" | "cancel" | "download" }
  | { readonly type: "replay.toggleInfo" }
  | { readonly type: "replay.speed"; readonly value: number }
  | { readonly type: "replay.exit" }
  | { readonly type: "settings.selectTab"; readonly id: string }
  | { readonly type: "settings.step"; readonly key: string; readonly delta: number }
  | { readonly type: "settings.toggle"; readonly key: string }
  | { readonly type: "settings.activate"; readonly key: string }
  | { readonly type: "settings.reset" }
  /** Preview one song; `queue` is the collection it was started from, for ◀◀/▶▶. */
  | {
      readonly type: "music.editPlaylist";
      readonly op: "create" | "rename" | "delete" | "cover" | "add" | "remove" | "up" | "down";
      readonly id?: string;
      readonly songId?: string;
    }
  /** Preview a song; `queue` is what it was started from, for ◀◀/▶▶. `shuffle` plays the queue in a fresh random order instead. */
  | {
      readonly type: "music.preview";
      readonly id: string;
      readonly queue?: readonly string[];
      readonly shuffle?: true;
    }
  | { readonly type: "music.step"; readonly delta: 1 | -1 }
  | { readonly type: "music.stopPreview" }
  /** On a Radio channel: move on to its next song. */
  | { readonly type: "music.next" }
  /** Open the full Now Playing view on one of its tabs, or close it (null) back to the page under it. */
  | { readonly type: "music.player"; readonly tab: "next" | "layers" | "details" | null }
  /** Set soundtrack behavior (`adaptive`, `full`, `calm` or `dynamic`), as the Playback & mix row would. */
  | { readonly type: "music.behavior"; readonly value: string }
  /**
   * Assign to soundtrack: `open` on a source (`value`, a saved pick value) and/or a place (`place`:
   * `default`, `menu` or a stage's), step the source (`delta`), tick a `place`, pick a behavior
   * (`value`, or `inherit`), then `apply` or `close`.
   */
  | {
      readonly type: "music.assign";
      readonly op: "open" | "source" | "place" | "behavior" | "apply" | "close";
      readonly value?: string;
      readonly place?: string;
      readonly delta?: 1 | -1;
    }
  /** Return one place to the default soundtrack, or every place (null). */
  | { readonly type: "music.soundtrackReset"; readonly place: string | null }
  | { readonly type: "rename.submit" }
  | { readonly type: "rename.cancel" }
  | { readonly type: "draft.choose"; readonly index: number }
  | { readonly type: "draft.reroll" }
  | { readonly type: "reserve.choose"; readonly index: number }
  | { readonly type: "tierup.choose"; readonly index: number }
  | { readonly type: "run.resume" }
  | { readonly type: "run.restart" }
  /** `next: "setup"` leaves the run for the run setup (Adventure selected) instead of the main menu. */
  | { readonly type: "run.quit"; readonly next?: RunExitScreen }
  /** Tutorial-first PLAY: starts the tutorial course at the profile's next unfinished lesson. */
  | { readonly type: "tutorial.continue" }
  /** Leaves the tutorial on purpose for run setup; PLAY no longer leads into it. */
  | { readonly type: "tutorial.skip" }
  | { readonly type: "continue.revive" }
  | { readonly type: "continue.giveUp" }
  | { readonly type: "results.retry" }
  /** Online, after the run: back to the room with the teammate. */
  | { readonly type: "results.lobby" }
  | { readonly type: "results.watchReplay" }
  | { readonly type: "results.descendAgain" }
  | { readonly type: "playground.action"; readonly id: string }
  | { readonly type: "tutorial.action"; readonly command: "tab"; readonly tab: PracticeTab }
  | {
      readonly type: "tutorial.action";
      readonly command:
        | "open-practice"
        | "restart"
        | "select"
        | "help"
        | "demo"
        | "coach-rate"
        | "coach-compare"
        | "coach-diagnostic"
        | "skip"
        | "assist"
        | "select-annex"
        | "select-enemy"
        | "select-boss";
      readonly lessonId?: string;
    };
