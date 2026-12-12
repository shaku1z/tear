import { modeSurface } from "../../gameplay/run/mode-catalog";
import type { LiveCampaignTrainingAssembly } from "../campaign/live-campaign-training-assembly";
import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { LiveSessionServices } from "../shell/session-services-composition";
import { trainingRunRequiresPreflight } from "../training/training-host";
import type { LiveWorldSessionState } from "../world/world-session-state";
import {
  isRunDifficultySelection,
  isRunModeSelection,
  type LiveInterfaceCompositionOptions,
} from "./interface-composition";
import type { LiveInterfaceInteractionState } from "./interface-interaction-state";
import type { LiveScreenNavigation } from "./live-screen-navigation";
import type { MultiplayerRoomPorts } from "./screen-action-bindings";

export interface LiveScreenActionsOptions {
  readonly dependencies: GameRuntimeDependencies;
  readonly session: LiveWorldSessionState;
  readonly services: Pick<LiveSessionServices, "controllers" | "settingsController">;
  readonly campaignTraining: Pick<
    LiveCampaignTrainingAssembly,
    "training" | "startRunWithPreflight" | "dispatchPlaygroundAction" | "tutorialSessionActions"
  >;
  readonly navigation: Pick<LiveScreenNavigation, "screen" | "setScreen" | "back">;
  readonly interaction: Pick<LiveInterfaceInteractionState, "setScroll">;
  readonly run: () => GameRun;
  /** The browser pointer-lock request, not the input-authority-owned one. */
  readonly requestPointerLock: () => void;
  readonly multiplayer?: MultiplayerRoomPorts | undefined;
}

/** The semantic action table that menu, setup, profile and replay screens dispatch into. */
export function createLiveScreenActions(
  options: LiveScreenActionsOptions,
): LiveInterfaceCompositionOptions["screens"]["actions"] {
  const { dependencies, session, navigation, run: liveRun, requestPointerLock: requestLock } = options;
  const { Cloud } = dependencies;
  const { setScreen } = navigation;
  const { settingsController } = options.services;
  const { resumeSavedFinale, claimSavedFinale, endRun, retryRun } = options.services.controllers.api;
  const {
    training: trainingHost,
    startRunWithPreflight,
    dispatchPlaygroundAction,
    tutorialSessionActions,
  } = options.campaignTraining;
  return {
    setScreen,
    back: () => {
      navigation.back();
    },
    resetScroll: () => {
      options.interaction.setScroll(0);
    },
    setSetupSelection: (kind, id) => {
      if (kind === "mode" && isRunModeSelection(id) && dependencies.surfaces.admits(modeSurface(id))) {
        session.setSelectedMode(id);
        if (trainingRunRequiresPreflight(id)) void trainingHost.ensureLoaded();
      } else if (kind === "difficulty" && isRunDifficultySelection(id)) session.setSelectedDifficulty(id);
      else if (kind === "weapon") session.setSelectedWeapon(id);
      else if (kind === "boss") session.setSelectedBoss(id);
    },
    ...(options.multiplayer ? { multiplayer: options.multiplayer } : {}),
    startSelectedRun: () => {
      startRunWithPreflight(session.selectedMode(), session.selectedDifficulty());
    },
    // Closed with nobody joined: open joining. Open: close it, keeping who joined. Closed with players: they leave.
    toggleCoop: () => {
      const seats = dependencies.COOP_SEATS;
      if (seats.joining()) seats.setJoining(false);
      else if (seats.joined().length > 0) seats.leave();
      else seats.setJoining(true);
    },
    skipTutorial: () => {
      dependencies.PROFILE.skipTutorial();
    },
    startRun: (mode, difficulty) => {
      if (isRunModeSelection(mode) && isRunDifficultySelection(difficulty)) startRunWithPreflight(mode, difficulty);
    },
    currentRun: liveRun,
    resumeFinale: resumeSavedFinale,
    claimFinale: claimSavedFinale,
    requestPointer: requestLock,
    endRun,
    retryRun,
    lastReplay: () => session.lastReplay(),
    campaignDifficulty: () => session.outcome()?.diff ?? "normal",
    resetSettings: () => {
      settingsController.reset();
    },
    signIn: () => {
      void Cloud.signIn();
    },
    signOut: () => {
      void Cloud.signOut();
    },
    dispatchPlayground: dispatchPlaygroundAction,
    tutorialAction: (action) => {
      tutorialSessionActions.dispatch(action);
    },
  };
}
