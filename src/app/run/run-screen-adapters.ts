import type { GameRuntimeDependencies } from "../shell/game-runtime-dependencies";
import type { GamePlayer, GameRun } from "../../gameplay/runtime/game-runtime-state";
import type { RewardDecision, TeamRewardRuntime } from "../../gameplay/run/reward-runtime";
import { requireWorldPlayer } from "../../gameplay/runtime/tear-world-context";
import type { createLiveScreenRenderers } from "../../presentation/screens/live-screen-renderers";
import {
  buildAbilityCards,
  buildDraftCard,
  buildGameoverSnapshot,
  buildPausedSnapshot,
  buildResultLog,
  buildRunProgressSnapshot,
  buildTierCards,
  buildWinSnapshot,
  type AchievementProgressSource,
  type UpgradePresentationSource,
} from "../../presentation/run-screen-snapshots";
import type { GauntletResult, RunResultInfo } from "../../gameplay/run/outcome-planner";
import { bossName } from "../../gameplay/run/content-director";
import { waveTitle } from "../../gameplay/run/wave-rules";
import { GAUNTLET_TICKS_PER_SECOND } from "../../domain/gauntlet-records";
import type { RunExitScreen } from "../../domain/screen-actions";
import type { OnlineRunView } from "./live-online-run";
import type { GauntletResultSource, RaceResultSource } from "../../presentation/run-screen-snapshots";

/** A Gauntlet result in the units the result screens show. */
function gauntletResultSource(result: GauntletResult | undefined): Readonly<{ gauntlet?: GauntletResultSource }> {
  if (result === undefined) return {};
  const seconds = (ticks: number) => ticks / GAUNTLET_TICKS_PER_SECOND;
  return {
    gauntlet: {
      trialsCleared: result.trialsCleared,
      trialCount: result.trialCount,
      bossName: bossName(result.boss),
      seconds: seconds(result.ticks),
      hits: result.hits,
      best: result.best === null ? null : { seconds: seconds(result.best.ticks), hits: result.best.hits },
      newBest: result.newBest,
    },
  };
}
import type { TutorialSessionView } from "../../gameplay/training/tutorial-controller";

type Dependencies = Pick<
  GameRuntimeDependencies,
  "ACH" | "CG" | "CONFIG" | "DAILY" | "FX" | "PROFILE" | "SFX" | "UPGRADES" | "nextTierDesc"
>;
type ActionRun = GameRun & { adRevived?: boolean };
type Upgrade = GameRuntimeDependencies["UPGRADES"][number];
type UpgradeRewardRuntime = Omit<TeamRewardRuntime<Upgrade>, "seat" | "seatScreen" | "tierUpCount">;
type ScreenRenderers = ReturnType<typeof createLiveScreenRenderers>;
type AbilityCategories = Parameters<typeof buildDraftCard>[2];
type AbilityCategory = Parameters<typeof buildDraftCard>[3];
type RewardChoice = Upgrade;
type Achievement = NonNullable<ReturnType<Dependencies["ACH"]["byId"]>>;

/** Early-campaign/retry guidance, rather than a persisted first-ever-run flag. */
export function campaignDraftGuidance(
  mode: string,
  wave: number,
  stageClears: number,
  campaignClears: number,
): string | undefined {
  return mode === "campaign" && wave === 1 && stageClears === 0 && campaignClears === 0
    ? "This choice lasts for this run only. Clear waves, build your abilities, then face the chapter boss."
    : undefined;
}

export interface RunScreenState {
  readonly screen: () => string;
  readonly run: () => ActionRun;
  readonly player: () => GamePlayer;
  /** Every player in the run, in slot order. */
  readonly players: () => readonly GamePlayer[];
  readonly scroll: () => number;
  readonly setScroll: (value: number) => void;
  readonly continueSeconds: () => number;
  readonly replayAvailable: () => boolean;
  readonly setContinueSeconds: (value: number) => void;
  readonly setScreen: (screen: "menu" | "playing" | "confirmquit" | RunExitScreen) => void;
  readonly outcome: () => RunResultInfo;
}

export interface RunScreenServices {
  readonly dependencies: Dependencies;
  readonly reward: UpgradeRewardRuntime;
  readonly onlineReward?: ((decision: RewardDecision) => boolean) | undefined;
  /** Online, the whole seconds left on this player's reward before a card is taken for them. */
  readonly rewardSeconds?: () => number | undefined;
  /** Online, the teammate's name while the run is shared; undefined in a run of one device. */
  readonly onlineRun?: () => OnlineRunView | undefined;
  readonly renderers: ScreenRenderers;
  readonly categories: () => AbilityCategories;
  readonly fallbackCategory: () => AbilityCategory;
  readonly categoryOrder: readonly string[];
  readonly specialColor: string;
  readonly abilityBadge: (choice: RewardChoice) => Readonly<{ label: string; color: string }>;
  readonly formatTime: (seconds: number) => string;
  readonly clamp: (value: number, minimum: number, maximum: number) => number;
  readonly trickColor: (multiplier: number) => string;
  readonly saveBest: (mode: string, difficulty: string, wave: number, score: number, seconds: number) => void;
  readonly awardCoins: (score: number) => void;
  readonly cinema: Readonly<{ active: boolean; cancel(reason: string): void }>;
  /** Ends a finale in progress without winning, returning the world's mix (the run is being left). */
  readonly cancelFinale: () => void;
  readonly terminateRun: (reason: "quit") => void;
  readonly addFloater: (x: number, y: number, text: string, big: boolean, color: string) => void;
  readonly addShake: (amount: number) => void;
  readonly addFlash: (amount: number) => void;
  readonly requestPointer: () => void;
  readonly persistentEffects?: () => boolean;
  readonly tutorialSession?: () => TutorialSessionView | undefined;
  /** Steps the Drills tabs with Q / E and the pad bumpers, as on every tabbed screen. */
  readonly stepPracticeTab?: (session: TutorialSessionView) => void;
}

export interface LiveRunScreenAdapters {
  readonly renderDraft: () => void;
  readonly renderReserve: () => void;
  readonly renderTierUp: () => void;
  readonly renderPaused: () => void;
  readonly renderConfirmQuit: () => void;
  readonly renderContinue: () => void;
  readonly renderGameover: () => void;
  readonly renderWin: () => void;
  readonly rerollDraft: () => void;
  readonly chooseUpgrade: (index: number) => void;
  readonly chooseReserve: (index: number) => void;
  readonly chooseTierUp: (index: number) => void;
  /** Ends the run as QUIT does and opens `next` (the main menu unless named). */
  readonly quitRun: (next?: RunExitScreen) => void;
  readonly reviveByAd: () => void;
}

export function createLiveRunScreenAdapters(state: RunScreenState, services: RunScreenServices): LiveRunScreenAdapters {
  const { dependencies: d, reward, renderers } = services;
  /** The player whose reward is on screen: in a team, the one choosing now. */
  const chooserPlayer = (): GamePlayer => state.players()[reward.chooser()] ?? requireWorldPlayer(state);
  /** In a team, the choosing player's number (counting from 1) for the screen's title. */
  const whose = (): { player?: number; timer?: number } => {
    if (state.players().length <= 1) return {};
    const timer = services.rewardSeconds?.();
    return { player: reward.chooser() + 1, ...(timer === undefined ? {} : { timer }) };
  };
  const presentUpgrade = (upgrade: RewardChoice): UpgradePresentationSource => ({
    id: upgrade.id,
    name: upgrade.name,
    desc: upgrade.desc,
    cat: upgrade.cat,
    unique: upgrade.unique,
    ...(upgrade.tiers === undefined ? {} : { tiers: upgrade.tiers.map((tier) => ({ desc: tier.desc })) }),
  });
  const draftCard = (choice: RewardChoice) =>
    buildDraftCard(
      presentUpgrade(choice),
      chooserPlayer().mods,
      services.categories(),
      services.fallbackCategory(),
      services.abilityBadge(choice),
      services.specialColor,
    );
  const abilityCardsOf = (player: GamePlayer) =>
    buildAbilityCards(
      d.UPGRADES.map(presentUpgrade),
      player.mods,
      services.categories(),
      services.fallbackCategory(),
      services.categoryOrder,
      services.specialColor,
    );
  /** The run's abilities: the player's own, or in a team every player's in slot order, each marked with its player. */
  const abilityCards = () => {
    const players = state.players();
    if (players.length <= 1) return abilityCardsOf(requireWorldPlayer(state));
    return players.flatMap((player, slot) =>
      abilityCardsOf(player).map((card) => ({ ...card, label: `P${String(slot + 1)} · ${card.label}` })),
    );
  };
  const progressRows = () => {
    if (services.persistentEffects?.() === false) return [];
    const run = state.run();
    const dailies = d.DAILY.today().map((challenge) => {
      const done = d.DAILY.isDone(challenge),
        current = d.DAILY.progress(challenge);
      return {
        label: challenge.txt(challenge.goal),
        current,
        goal: challenge.goal,
        done,
        detail: done ? "✓ +" + String(challenge.shards) : String(current) + " / " + String(challenge.goal),
      };
    });
    return buildRunProgressSnapshot({
      dailies,
      achievementIds: Object.keys(d.PROFILE.data.ach),
      runAchievementIds: run._achSnap,
      achievements: d.ACH.list,
      byId: (id) => d.ACH.byId(id),
      unlocked: (id) => d.PROFILE.unlocked(id),
      progress: (achievement) => withAchievement(achievement, 0, (source) => d.ACH.progress(source)),
      progressText: (achievement) => withAchievement(achievement, "", (source) => d.ACH.progressText(source)),
      shardsFor: (achievement) => withAchievement(achievement, 0, (source) => d.ACH.shardsFor(source)),
      coinsFor: (achievement) => withAchievement(achievement, 0, (source) => d.ACH.coinsFor(source)),
      rarityColor: (achievement) =>
        withAchievement(achievement, d.ACH.RARITY.common.color, (source) => d.ACH.RARITY[source.rarity].color),
    });
  };
  const resultLog = () => buildResultLog(state.outcome().log, services.trickColor);

  return Object.freeze({
    renderDraft(): void {
      const snapshot = reward.snapshot();
      if (!snapshot) return;
      const onboarding = campaignDraftGuidance(
        state.run().mode,
        snapshot.wave,
        d.PROFILE.stat("stageClears"),
        d.PROFILE.stat("campaignClears"),
      );
      renderers.draft({
        id: "draft",
        ...whose(),
        wave: snapshot.wave,
        rerolls: snapshot.rerolls,
        cards: snapshot.choices.map(draftCard),
        ...(onboarding === undefined ? {} : { onboarding }),
      });
    },
    renderReserve(): void {
      const snapshot = reward.snapshot();
      if (snapshot)
        renderers.reserve({
          id: "reserve",
          ...whose(),
          cards: snapshot.reserveChoices.map(draftCard),
        });
    },
    renderTierUp(): void {
      const snapshot = reward.snapshot();
      if (!snapshot) return;
      const maximum = Math.max(0, Math.ceil(snapshot.choices.length / 4) * 288 - 576);
      const scroll = services.clamp(state.scroll(), 0, maximum);
      state.setScroll(scroll);
      renderers.tierup({
        id: "tierup",
        ...whose(),
        canScrollUp: scroll > 0,
        canScrollDown: scroll < maximum,
        cards: buildTierCards(
          snapshot.choices.map(presentUpgrade),
          chooserPlayer().mods,
          services.categories(),
          services.fallbackCategory(),
          (upgrade) => {
            const source = d.UPGRADES.find((entry) => entry.id === upgrade.id);
            return source ? d.nextTierDesc(source, chooserPlayer().mods) : upgrade.desc;
          },
        ),
      });
    },
    renderPaused(): void {
      const run = state.run();
      let tutorial = services.tutorialSession?.();
      if (tutorial?.practiceOnly === true && services.stepPracticeTab) {
        services.stepPracticeTab(tutorial);
        tutorial = services.tutorialSession?.();
      }
      if (tutorial !== undefined) {
        renderers.paused({ id: "paused", abilities: [], progress: [], tutorial });
        return;
      }
      if (run.mode === "playground") {
        renderers.paused({
          id: "paused",
          playground: true,
          runSummary: "PLAYGROUND   ·   " + services.formatTime(run.runTime),
          abilities: abilityCards(),
          progress: [],
        });
        return;
      }
      const online = services.onlineRun?.();
      renderers.paused({
        ...buildPausedSnapshot({
          ...(online === undefined ? {} : { online: { teammate: online.teammate, restart: online.canRestart } }),
          summary:
            waveTitle(run.mode, run.wave, run.isBossWave === true, run.bossOrder.length) +
            "   ·   " +
            String(run.score) +
            " pts   ·   " +
            services.formatTime(run.runTime) +
            (run.race ? "   ·   RACE / UNRANKED" : ""),
          abilities: abilityCards(),
          progress: progressRows(),
        }),
      });
    },
    renderConfirmQuit(): void {
      const tutorial = services.tutorialSession?.();
      renderers.confirmquit({
        id: "confirmquit",
        practice: services.persistentEffects?.() === false,
        ...(tutorial === undefined
          ? {}
          : { tutorial: tutorial.practiceOnly === true || tutorial.courseCompleted ? "drills" : "course" }),
      });
    },
    renderContinue(): void {
      const seconds = state.continueSeconds();
      renderers.continue({ id: "continue", seconds: seconds > 1e8 ? 0 : seconds, requesting: false });
    },
    renderGameover(): void {
      const outcome = state.outcome();
      const online = services.onlineRun?.();
      const next = online?.next;
      renderers.gameover({
        ...buildGameoverSnapshot({
          wave: outcome.wave,
          score: outcome.score,
          time: outcome.time,
          isNew: outcome.isNew,
          best: outcome.best,
          earned: outcome.earned,
          coins: outcome.coins,
          replayAvailable: state.replayAvailable(),
          abilities: abilityCards(),
          progress: progressRows(),
          log: resultLog(),
          formatTime: services.formatTime,
          ...gauntletResultSource(outcome.gauntlet),
          ...raceResultSource(state.run()),
        }),
        ...(online === undefined || next === undefined
          ? {}
          : {
              online: {
                teammate: online.teammate,
                host: online.host,
                ...(next.own === undefined ? {} : { own: next.own }),
                ...(next.teammate === undefined ? {} : { teammateChoice: next.teammate }),
              },
            }),
      });
    },
    renderWin(): void {
      const outcome = state.outcome();
      renderers.win(
        buildWinSnapshot({
          campaign: outcome.campaign === true,
          score: outcome.score,
          wave: outcome.wave,
          time: outcome.time,
          isNew: outcome.isNew,
          earned: outcome.earned,
          coins: outcome.coins,
          difficulty: outcome.diff ?? "",
          log: resultLog(),
          formatTime: services.formatTime,
          ...gauntletResultSource(outcome.gauntlet),
          ...raceResultSource(state.run()),
        }),
      );
    },
    rerollDraft(): void {
      if (state.screen() === "draft" && !services.onlineReward?.({ kind: "reroll" })) reward.reroll();
    },
    chooseUpgrade(index: number): void {
      if (!services.onlineReward?.({ kind: "draft", index })) reward.selectDraft(index);
    },
    chooseReserve(index: number): void {
      if (!services.onlineReward?.({ kind: "reserve", index })) reward.selectReserve(index);
    },
    chooseTierUp(index: number): void {
      if (!services.onlineReward?.({ kind: "tier", index })) reward.selectTier(index);
    },
    quitRun(next: RunExitScreen = "menu"): void {
      const run = state.run();
      const completed = run.waveLog.length;
      if (completed > 0 && services.persistentEffects?.() !== false) {
        services.saveBest(run.mode, run.diff, completed, run.score, run.runTime);
        services.awardCoins(run.score);
      }
      if (services.cinema.active) services.cinema.cancel("quit-run");
      services.cancelFinale();
      services.terminateRun("quit");
      // The screen rules let a run be left only from its quit confirm, to the main menu, so a run
      // ended from its pause takes that same route (no confirm is drawn on the way) before opening
      // `next`. Every way out of a run (QUIT, SKIP TUTORIAL, START A RUN) comes through here.
      if (state.screen() === "paused") state.setScreen("confirmquit");
      state.setScreen("menu");
      if (next !== "menu") state.setScreen(next);
    },
    reviveByAd(): void {
      state.setContinueSeconds(1e9);
      d.CG.rewarded(
        () => {
          const player = state.player(),
            run = state.run();
          player.hp = Math.round(player.maxHp * 0.35);
          player.iframe = 1.6;
          run.adRevived = true;
          d.FX.ring(player.x, player.y, 16, d.CONFIG.colors.perfect);
          d.FX.burst(player.x, player.y, 0, -1, 16, d.CONFIG.colors.perfect);
          services.addFloater(player.x, player.y - 44, "REVIVED", true, d.CONFIG.colors.perfect);
          services.addShake(d.CONFIG.juice.shakeBig);
          services.addFlash(d.CONFIG.juice.flashParry);
          d.SFX.parry();
          state.setScreen("playing");
          services.requestPointer();
        },
        (accepted) => {
          if (!accepted && state.screen() === "continue") state.setContinueSeconds(5);
        },
      );
    },
  });

  function withAchievement<T>(
    achievement: AchievementProgressSource,
    fallback: T,
    project: (source: Achievement) => T,
  ): T {
    const source = d.ACH.byId(achievement.id);
    return source === undefined ? fallback : project(source);
  }
}

/** A race's raced replay, for the results line; nothing for any other run. */
function raceResultSource(run: Readonly<{ race?: RaceResultSource }> | null): { race?: RaceResultSource } {
  return run?.race === undefined ? {} : { race: run.race };
}
