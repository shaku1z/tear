import type { RewardDecision } from "../../../gameplay/run/reward-runtime";
import type { GameAction } from "../../../input/game-action";

interface Choice {
  readonly id: string;
}

interface RewardSnapshot {
  readonly choices: readonly Choice[];
  readonly reserveChoices: readonly Choice[];
}

interface RuntimeControl {
  readonly enabled?: boolean;
  readonly label: string;
  readonly action: () => void;
}

/** One player's reward: their own screen, their offer and their picks. */
export interface RewardSeatRouting {
  readonly screen: () => string;
  readonly reward: () => RewardSnapshot | null;
  readonly chooseUpgrade: (index: number) => void;
  readonly chooseReserve: (index: number) => void;
  readonly chooseTier: (index: number) => void;
  readonly rerollDraft: () => void;
}

/** DOM-free semantic routing contract for the live runtime's screen actions. */
export interface TearBenchActionRouting extends RewardSeatRouting {
  readonly setScreen: (screen: "playing" | "paused") => void;
  readonly runMode: () => string;
  /** Each player's reward, by slot; without it, the first player's is this routing's own. */
  readonly seat?: (player: number) => RewardSeatRouting | undefined;
  readonly dispatchPlayground: (abilityId: string) => void;
  readonly renderControls: () => void;
  readonly controls: () => readonly RuntimeControl[];
  readonly focus: () => number;
}

export function liveRewardChoiceIds(context: TearBenchActionRouting): readonly string[] {
  const reward = context.reward();
  const screen = context.screen();
  if (screen === "reserve") return reward?.reserveChoices.map((choice) => choice.id) ?? [];
  if (screen === "draft" || screen === "tierup") return reward?.choices.map((choice) => choice.id) ?? [];
  return [];
}

/**
 * The action a reward decision is, by the choice's id: what a record holds, and what `routeLiveTearBenchAction`
 * turns back into the same decision. Undefined for an index the reward does not offer.
 */
export function rewardDecisionAction(decision: RewardDecision, reward: RewardSnapshot): GameAction | undefined {
  if (decision.kind === "reroll") return { type: "draft-reroll" };
  const choice = (decision.kind === "reserve" ? reward.reserveChoices : reward.choices)[decision.index];
  if (choice === undefined) return undefined;
  const type =
    decision.kind === "draft" ? "draft-choice" : decision.kind === "reserve" ? "reserve-choice" : "tier-up-choice";
  return { type, choiceId: choice.id };
}

const REWARD_ACTIONS: ReadonlySet<GameAction["type"]> = new Set([
  "draft-choice",
  "reserve-choice",
  "tier-up-choice",
  "draft-reroll",
]);

/**
 * Routes a semantic action without reading or producing browser events. A reward action goes to the reward of
 * the player who took it (`player`, from its envelope); the run's other screens are the first player's.
 */
export function routeLiveTearBenchAction(context: TearBenchActionRouting, action: GameAction, player = 0): boolean {
  if (REWARD_ACTIONS.has(action.type)) {
    const seat = context.seat?.(player) ?? (player === 0 ? context : undefined);
    return seat !== undefined && routeRewardAction(seat, action);
  }
  if (player !== 0) return false;
  const screen = context.screen();
  if (action.type === "pause") {
    if (screen === "playing") context.setScreen("paused");
    else if (screen === "paused") context.setScreen("playing");
    else return false;
    return true;
  }
  if (action.type === "ability") {
    if (context.runMode() !== "playground") return false;
    if (action.phase === "pressed") context.dispatchPlayground(action.abilityId);
    return true;
  }
  if (action.type === "confirm" || action.type === "interact") {
    context.renderControls();
    const controls = context.controls();
    const focused = context.focus();
    const control = controls[focused >= 0 ? focused : controls.findIndex((entry) => entry.enabled !== false)];
    if (control === undefined || control.enabled === false) return false;
    control.action();
    return true;
  }
  if (action.type !== "cancel") return false;
  context.renderControls();
  const control = context
    .controls()
    .find(
      (entry) => entry.enabled !== false && /back|cancel|resume|give up|main menu/u.test(entry.label.toLowerCase()),
    );
  if (control === undefined) return false;
  control.action();
  return true;
}

/** A reward action on one player's reward: a pick by the choice's id, on the screen that offers it. */
export function routeRewardAction(seat: RewardSeatRouting, action: GameAction): boolean {
  const screen = seat.screen();
  const reward = seat.reward();
  const choices = action.type === "reserve-choice" ? reward?.reserveChoices : reward?.choices;
  const choiceId = "choiceId" in action ? action.choiceId : undefined;
  const index = choiceId === undefined ? -1 : (choices?.findIndex((choice) => choice.id === choiceId) ?? -1);
  if (action.type === "draft-choice" && screen === "draft" && index >= 0) seat.chooseUpgrade(index);
  else if (action.type === "reserve-choice" && screen === "reserve" && index >= 0) seat.chooseReserve(index);
  else if (action.type === "tier-up-choice" && screen === "tierup" && index >= 0) seat.chooseTier(index);
  else if (action.type === "draft-reroll" && screen === "draft") seat.rerollDraft();
  else return false;
  return true;
}
