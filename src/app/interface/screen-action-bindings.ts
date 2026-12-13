import type { ShopShardsPort } from "../screens/menu-screen-adapters";
import { createScreenActionRouter } from "./screen-action-router";
import type { AppScreen } from "../../domain/screen-catalog";
import type { LibraryScreenAdapters } from "../library/library-screen-adapters";
import type { ReplayScreenAdapter } from "../replay/replay-screen";
import type { KeptReplay } from "../replay/live-replay-production";
import type { SettingsRenameAdapters } from "../screens/settings-rename-adapters";
import type { RunDifficulty, RunMode } from "../../gameplay/run/session";
import { screenActionAvailable, type SurfaceAvailability } from "../../domain/surface-availability";
import type { ScreenAction } from "../../presentation/screens/contracts";
import type { RunExitScreen } from "../../domain/screen-actions";
import { equipCosmetic } from "../../domain/cosmetics";
import { createLoadout, switchLoadout } from "../../domain/cosmetic-loadouts";
import { getMusicLibrary } from "../../audio/music/library";
import { setMusicPreview, shuffledQueue, stepMusicPreview } from "../../audio/music/preview";
import { musicListener, requestNextSong } from "../../audio/music/music-source";

export interface MultiplayerRoomPorts {
  readonly host: () => void;
  readonly join: (code: string) => void;
  /** The room code in pasted text (a code or an invite link), as the player reads it; undefined when there is none. */
  readonly readCode: (text: string) => string | undefined;
  readonly copy: (what: "link" | "code") => void;
  /** Online, after the run: RETRY or LOBBY with the teammate. False when the room cannot carry another run. */
  readonly next: (choice: "retry" | "lobby") => boolean;
  /** Online, RESTART from the pause menu restarts the run on both games. False when the room cannot. */
  readonly restart: () => boolean;
  readonly start: () => void;
  readonly leave: () => void;
}

/** Room codes are 12 characters; dashes between groups of four are allowed. */
const ROOM_CODE_ENTRY = Object.freeze({ minLength: 12, maxLength: 14 });

export interface ScreenActionBindingPorts {
  /** `fresh`: a link to a part of the screen, so it starts at the top rather than where it was left. */
  readonly setScreen: (screen: AppScreen, options?: Readonly<{ fresh?: boolean }>) => void;
  /** Returns to the screen the current one was opened from. */
  readonly back: () => void;
  readonly resetScroll: () => void;
  readonly setSetupSelection: (kind: "mode" | "difficulty" | "weapon" | "boss", id: string) => void;
  /** Co-op on the setup screen (`setup.coop`). */
  readonly toggleCoop: () => void;
  /** The online room on the Multiplayer screen; absent when this build has no room relay. */
  readonly multiplayer?: MultiplayerRoomPorts;
  readonly startSelectedRun: () => void;
  readonly startRun: (mode: RunMode, difficulty: RunDifficulty) => void;
  /** Records that the player left the tutorial on purpose. */
  readonly skipTutorial: () => void;
  readonly currentRun: () => Readonly<{ mode: RunMode; diff: RunDifficulty }>;
  readonly resumeFinale: () => void;
  readonly claimFinale: () => void;
  readonly chooseDraft: (index: number) => void;
  readonly rerollDraft: () => void;
  readonly chooseReserve: (index: number) => void;
  readonly chooseTier: (index: number) => void;
  readonly requestPointer: () => void;
  /** Ends the run as QUIT does and opens `next` (the main menu unless named); see the run adapter. */
  readonly quitRun: (next?: RunExitScreen) => void;
  readonly revive: () => void;
  readonly endRun: () => void;
  readonly retryRun: () => void;
  /** The run just ended, kept on this device; null when it was not kept. */
  readonly lastReplay: () => KeptReplay | null;
  readonly campaignDifficulty: () => RunDifficulty;
  readonly resetSettings: () => void;
  readonly buyShopItem: (id: string) => void;
  readonly shop: ShopShardsPort;
  readonly signIn: () => void;
  readonly signOut: () => void;
  readonly dispatchPlayground: (id: string) => void;
  readonly tutorialAction?: (action: Extract<ScreenAction, { type: "tutorial.action" }>) => void;
  readonly library: LibraryScreenAdapters;
  readonly replay: ReplayScreenAdapter;
  readonly settings: SettingsRenameAdapters;
}

export function createLiveScreenActionBindings(ports: ScreenActionBindingPorts) {
  /** The one way out of a run: it ends as QUIT ends it, then `next` opens (the run setup with Adventure selected). */
  const leaveRun = (next: RunExitScreen = "menu"): void => {
    ports.quitRun(next);
    if (next === "setup") ports.setSetupSelection("mode", "campaign");
  };
  return createScreenActionRouter({
    navigate: (action) => {
      ports.setScreen(action.to, action.resetScroll === true ? { fresh: true } : undefined);
      if (action.resetScroll) ports.resetScroll();
      if (action.tab !== undefined) {
        if (action.to === "profile") ports.library.selectProfileTab(action.tab);
        else if (action.to === "codex") ports.library.selectCodexTab(action.tab);
        else if (action.to === "settings") ports.settings.selectSettingsTab(action.tab);
        else if (action.to === "shop") ports.shop.openShopAt(action.tab);
      }
      // MUSIC opens on Home from outside; inside it, the tab names the page.
      if (action.to === "music") ports.settings.selectMusicPage(action.tab ?? "home");
    },
    "navigate.back": () => {
      ports.back();
    },
    "menu.resumeFinale": () => {
      ports.resumeFinale();
    },
    "menu.claimFinale": () => {
      ports.claimFinale();
    },
    "setup.selectMode": (action) => {
      ports.setSetupSelection("mode", action.id);
    },
    "setup.selectDifficulty": (action) => {
      ports.setSetupSelection("difficulty", action.id);
    },
    "setup.selectWeapon": (action) => {
      ports.setSetupSelection("weapon", action.id);
    },
    "setup.selectBoss": (action) => {
      ports.setSetupSelection("boss", action.id);
    },
    "setup.coop": () => {
      ports.toggleCoop();
    },
    "multiplayer.host": () => {
      ports.multiplayer?.host();
    },
    "multiplayer.join": () => {
      const room = ports.multiplayer;
      if (!room) return;
      ports.settings.beginNaming({
        subject: "room",
        initial: "",
        ...ROOM_CODE_ENTRY,
        readPaste: room.readCode,
        commit: (code) => {
          room.join(code);
        },
      });
    },
    "multiplayer.copy": (action) => {
      ports.multiplayer?.copy(action.what);
    },
    "multiplayer.start": () => {
      ports.multiplayer?.start();
    },
    "multiplayer.leave": () => {
      ports.multiplayer?.leave();
    },
    "setup.start": () => {
      ports.startSelectedRun();
    },
    "draft.choose": (action) => {
      ports.chooseDraft(action.index);
    },
    "draft.reroll": () => {
      ports.rerollDraft();
    },
    "reserve.choose": (action) => {
      ports.chooseReserve(action.index);
    },
    "tierup.choose": (action) => {
      ports.chooseTier(action.index);
    },
    "rename.submit": () => {
      ports.settings.submitRename();
    },
    "rename.cancel": () => {
      ports.settings.cancelRename();
    },
    "run.resume": () => {
      ports.setScreen("playing");
      ports.requestPointer();
    },
    "run.restart": () => {
      if (ports.multiplayer?.restart() === true) {
        // The run holds, saying so, until the new one starts on both games.
        ports.setScreen("playing");
        ports.requestPointer();
        return;
      }
      const run = ports.currentRun();
      ports.startRun(run.mode, run.diff);
    },
    "run.quit": (action) => {
      leaveRun(action.next);
    },
    "tutorial.continue": () => {
      ports.setSetupSelection("mode", "tutorial");
      ports.startSelectedRun();
    },
    "tutorial.skip": () => {
      ports.skipTutorial();
      leaveRun("setup");
    },
    "continue.revive": () => {
      ports.revive();
    },
    "continue.giveUp": () => {
      ports.endRun();
    },
    "results.retry": () => {
      if (ports.multiplayer?.next("retry") !== true) ports.retryRun();
    },
    "results.lobby": () => {
      ports.multiplayer?.next("lobby");
      ports.setScreen("multiplayer");
    },
    "results.watchReplay": () => {
      const kept = ports.lastReplay();
      if (kept !== null) void ports.replay.watch(kept.record, kept.key, "gameover");
    },
    "results.descendAgain": () => {
      ports.startRun("campaign", ports.campaignDifficulty());
    },
    "settings.selectTab": (action) => {
      ports.settings.selectSettingsTab(action.id);
    },
    "settings.step": (action) => {
      ports.settings.stepSetting(action.key, action.delta);
    },
    "settings.toggle": (action) => {
      ports.settings.toggleSetting(action.key);
    },
    "settings.activate": (action) => {
      ports.settings.activateSetting(action.key);
    },
    "settings.reset": () => {
      ports.resetSettings();
    },
    "music.editPlaylist": (action) => {
      ports.settings.editPlaylist(action);
    },
    "music.preview": (action) => {
      const library = getMusicLibrary();
      if (!library) return;
      const { found } = musicListener(library);
      const queue = action.queue?.filter(found);
      if (action.shuffle && queue && queue.length > 0) {
        const order = shuffledQueue(queue, Math.random);
        setMusicPreview(order[0] ?? null, order);
      } else if (found(action.id)) setMusicPreview(action.id, queue);
    },
    "music.step": (action) => {
      stepMusicPreview(action.delta);
    },
    "music.stopPreview": () => {
      setMusicPreview(null);
    },
    "music.next": () => {
      requestNextSong();
    },
    "music.player": (action) => {
      ports.settings.openMusicPlayer(action.tab);
    },
    "music.soundtrackSet": (action) => {
      ports.settings.setSoundtrack(action);
    },
    "music.soundtrackReset": (action) => {
      ports.settings.resetSoundtrack(action.place);
    },
    "music.behavior": (action) => {
      ports.settings.chooseMusicBehavior(action.value);
    },
    "shop.buy": (action) => {
      ports.buyShopItem(action.id);
    },
    "shop.selectTab": (action) => {
      ports.shop.selectShopTab(action.id);
    },
    "shop.selectCategory": (action) => {
      ports.shop.selectShopCategory(action.id);
    },
    "shop.inspect": (action) => {
      ports.shop.inspectShopItem(action.id);
    },
    "shards.buy": (action) => {
      ports.shop.buyCosmetic(action.id);
    },
    "shards.equip": (action) => {
      ports.shop.changeCosmetics((catalog, state, now) => equipCosmetic(catalog, state, action.slot, action.id, now));
    },
    "shards.newLoadout": () => {
      ports.shop.changeCosmetics((_catalog, state, now) => createLoadout(state, now));
    },
    "shards.useLoadout": (action) => {
      ports.shop.changeCosmetics((_catalog, state, now) => switchLoadout(state, action.id, now));
    },
    "shards.renameLoadout": (action) => {
      const target = ports.shop.loadoutNameTarget(action.id);
      if (target) ports.settings.beginNaming(target);
    },
    "shards.deleteLoadout": (action) => {
      ports.shop.pressDeleteLoadout(action.id);
    },
    "profile.selectTab": (action) => {
      ports.library.selectProfileTab(action.id);
    },
    "profile.filterReplays": (action) => {
      ports.library.replays.filter(action.id);
    },
    "profile.watchReplay": (action) => {
      ports.library.replays.watch(action.id);
    },
    "profile.downloadReplay": (action) => {
      ports.library.replays.download(action.id);
    },
    "profile.importReplay": () => {
      ports.library.replays.importFile();
    },
    "profile.signIn": () => {
      ports.signIn();
    },
    "profile.signOut": () => {
      ports.signOut();
    },
    "profile.rename": () => {
      ports.settings.beginRename(false);
    },
    "profile.openAchievements": () => {
      ports.setScreen("achievements");
      ports.resetScroll();
    },
    "profile.play": () => {
      ports.setScreen("setup");
    },
    "profile.pinReplay": (action) => {
      ports.library.replays.pin(action.id, action.pinned);
    },
    "profile.publishReplay": (action) => {
      ports.library.replays.share(action.id);
    },
    "profile.deleteReplay": (action) => {
      ports.library.replays.remove(action.id);
    },
    "achievements.selectCategory": (action) => {
      ports.library.selectAchievementCategory(action.id);
    },
    "achievements.inspect": () => {
      /* inspection is represented by the focused card */
    },
    "leaderboards.selectTab": (action) => {
      ports.library.selectLeaderboardTab(action.id);
    },
    "leaderboards.selectBoard": (action) => {
      ports.library.selectLeaderboardBoard(action.id);
    },
    "leaderboards.watchReplay": (action) => {
      ports.library.watchReplay(action.id, "leaderboards");
    },
    "replay.togglePause": () => {
      ports.replay.togglePause();
    },
    "replay.seek": (action) => {
      ports.replay.seekBy(action.delta);
    },
    "replay.seekTo": (action) => {
      ports.replay.seekToFraction(action.fraction);
    },
    "replay.jumpChapter": (action) => {
      ports.replay.jumpChapter(action.direction);
    },
    "replay.restart": () => {
      ports.replay.restart();
    },
    "replay.practice": () => {
      ports.replay.practice();
    },
    "replay.race": () => {
      ports.replay.race();
    },
    "replay.editor.toggle": () => {
      ports.replay.toggleReplayEditor();
    },
    "replay.editor.appendClip": () => {
      ports.replay.appendClip();
    },
    "replay.editor.media": (action) => {
      const actions = {
        markIn: ports.replay.markClipIn,
        clear: ports.replay.clearClips,
        export: ports.replay.exportClips,
        cancel: ports.replay.cancelClipExport,
        download: ports.replay.downloadClip,
      };
      actions[action.command]();
    },
    "replay.toggleInfo": () => {
      ports.replay.toggleInfo();
    },
    "replay.speed": (action) => {
      ports.replay.setSpeed(action.value);
    },
    "replay.exit": () => {
      ports.replay.exit();
    },
    "playground.action": (action) => {
      ports.dispatchPlayground(action.id);
    },
    "tutorial.action": (action) => {
      ports.tutorialAction?.(action);
    },
    "codex.selectTab": (action) => {
      ports.library.selectCodexTab(action.id);
    },
    "codex.selectFilter": (action) => {
      ports.library.selectCodexFilter(action.id);
    },
    "codex.cycleSort": () => {
      ports.library.cycleCodexSort();
    },
    "codex.inspect": (action) => {
      ports.library.inspectCodexEntry(action.id);
    },
  });
}

/**
 * Surface gate in front of the exhaustive action router. An action whose
 * surface the build does not admit (an engineering screen or a hidden
 * unfinished feature) is inert, whichever path dispatched it.
 */
export function gateScreenActions(
  surfaces: SurfaceAvailability,
  dispatch: (action: ScreenAction) => void,
): (action: ScreenAction) => void {
  return (action) => {
    if (screenActionAvailable(surfaces, action)) dispatch(action);
  };
}
