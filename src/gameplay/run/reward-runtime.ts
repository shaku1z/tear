import {
  RewardSelectionController,
  transitionRewardSelection,
  type DraftRoller,
  type RewardChoice,
  type RewardSelectionIntent,
  type RewardSelectionSnapshot,
  type RewardSelectionTransition,
} from "./reward-selection";
import type { RunMode } from "./session";

export interface RewardTransitionRun<TChoice extends RewardChoice> {
  wave: number;
  specialBlock: number;
  specialsOffered: number;
  reservedUpgrade: TChoice | null;
}

/** The choosing player's own upgrades that shape a draft: rerolls left, tiers and the draft upgrades. */
export interface RewardPlayerMods {
  draftRerolls: number;
  readonly tier: Readonly<Record<string, number>>;
  readonly expandedDraft?: boolean;
  readonly reservePick?: boolean;
  readonly owned: Readonly<Record<string, number>>;
}

export interface RewardRuntimeRun<TChoice extends RewardChoice> extends RewardTransitionRun<TChoice> {
  readonly mode: RunMode;
}

export type RewardScreen = "draft" | "reserve" | "tierup" | "playing";

export interface RewardTransitionPorts<TChoice extends RewardChoice> {
  applyUpgrade(choice: TChoice): void;
  tierUp(choice: TChoice): void;
  emitLoadout(choiceId: string, tier: number, wave: number): void;
  rewardEffect(event: "pickup" | "tierup"): void;
  consumeInput(): void;
  resetUi(intent: Extract<RewardSelectionIntent<TChoice>, { type: "reset-ui" }>): void;
  setScreen(screen: RewardScreen): void;
  startNextWave(): void;
  requestPointer(): void;
}

export function executeRewardTransition<TChoice extends RewardChoice>(
  transition: RewardSelectionTransition<TChoice>,
  run: RewardTransitionRun<TChoice>,
  mods: Pick<RewardPlayerMods, "draftRerolls" | "tier">,
  ports: RewardTransitionPorts<TChoice>,
): void {
  const snapshot = transition.snapshot;
  mods.draftRerolls = snapshot.rerolls;
  run.specialBlock = snapshot.specialBlock;
  run.specialsOffered = snapshot.specialsOffered;
  run.reservedUpgrade = snapshot.reservedChoice;
  for (const intent of transition.intents) {
    switch (intent.type) {
      case "apply-upgrade":
        ports.applyUpgrade(intent.choice);
        break;
      case "tier-up":
        ports.tierUp(intent.choice);
        break;
      case "loadout-event":
        ports.emitLoadout(intent.choiceId, mods.tier[intent.choiceId] ?? 1, run.wave);
        break;
      case "reward-effect":
        ports.rewardEffect(intent.event);
        break;
      case "consume-input":
        ports.consumeInput();
        break;
      case "reset-ui":
        ports.resetUi(intent);
        break;
      case "set-screen":
        ports.setScreen(intent.screen);
        break;
      case "start-next-wave":
        ports.startNextWave();
        break;
      case "request-pointer":
        ports.requestPointer();
        break;
    }
  }
}

export type RewardDecision =
  Readonly<{ kind: "draft" | "reserve" | "tier"; index: number }> | Readonly<{ kind: "reroll" }>;

/**
 * Every pick a player may make on their open reward, rerolls aside: a card of their draft or reserve, or a
 * tier-up. None when no reward is open. When a player's time runs out online, the game makes one of these for them.
 */
export function rewardPicks(
  snapshot: Pick<RewardSelectionSnapshot<RewardChoice>, "phase" | "choices" | "reserveChoices"> | null,
): readonly RewardDecision[] {
  if (snapshot === null) return [];
  const each = (kind: "draft" | "reserve" | "tier", cards: readonly unknown[]) =>
    cards.map((_, index): RewardDecision => ({ kind, index }));
  if (snapshot.phase === "draft") return each("draft", snapshot.choices);
  if (snapshot.phase === "reserve") return each("reserve", snapshot.reserveChoices);
  if (snapshot.phase === "tierup") return each("tier", snapshot.choices);
  return [];
}

export interface RewardRuntime<TChoice extends RewardChoice> {
  readonly decide: (decision: RewardDecision) => void;
  readonly selection: RewardSelectionController<TChoice> | null;
  readonly snapshot: () => RewardSelectionSnapshot<TChoice> | null;
  readonly restore: (snapshot: RewardSelectionSnapshot<TChoice> | null) => void;
  readonly reset: () => void;
  readonly openDraft: () => void;
  readonly openTier: (choices: readonly TChoice[]) => void;
  readonly reroll: () => void;
  readonly selectDraft: (index: number) => void;
  readonly selectReserve: (index: number) => void;
  readonly selectTier: (index: number) => void;
}

export interface RewardRuntimeOptions<TChoice extends RewardChoice> {
  /** Sees every decision that changes the reward, before it applies (the live replay tap records it). */
  readonly observeDecision?: (decision: RewardDecision, before: RewardSelectionSnapshot<TChoice>) => void;
  readonly run: () => RewardRuntimeRun<TChoice>;
  /** The choosing player's own upgrades. */
  readonly playerMods: () => RewardPlayerMods;
  readonly roll: DraftRoller<TChoice>;
  readonly transitionPorts: RewardTransitionPorts<TChoice>;
}

/** Owns reward-controller replacement and every portable draft/reserve/tier transition. */
export function createRewardRuntime<TChoice extends RewardChoice>(
  options: RewardRuntimeOptions<TChoice>,
): RewardRuntime<TChoice> {
  let selection: RewardSelectionController<TChoice> | null = null;
  const create = (): RewardSelectionController<TChoice> => {
    const run = options.run(),
      mods = options.playerMods();
    return new RewardSelectionController<TChoice>({
      mode: run.mode,
      expandedDraft: mods.expandedDraft === true,
      reservePick: mods.reservePick === true,
      rerolls: mods.draftRerolls,
      specialBlock: run.specialBlock,
      specialsOffered: run.specialsOffered,
      reservedChoice: run.reservedUpgrade,
    });
  };
  const execute = (transition: ReturnType<RewardSelectionController<TChoice>["dispatch"]>): void => {
    executeRewardTransition(transition, options.run(), options.playerMods(), options.transitionPorts);
  };
  const decide = (decision: RewardDecision): void => {
    if (selection === null) return;
    const before = selection.snapshot();
    const event =
      decision.kind === "reroll"
        ? { type: "reroll" as const, roll: options.roll }
        : decision.kind === "draft"
          ? { type: "select-draft" as const, index: decision.index }
          : decision.kind === "reserve"
            ? { type: "select-reserve" as const, index: decision.index }
            : { type: "select-tier-up" as const, index: decision.index };
    const result = transitionRewardSelection(before, event);
    if (result.snapshot === before) return;
    options.observeDecision?.(decision, before);
    selection.restore(result.snapshot);
    execute(result);
  };
  return {
    decide,
    get selection() {
      return selection;
    },
    snapshot: () => selection?.snapshot() ?? null,
    restore: (snapshot) => {
      if (snapshot === null) {
        selection = null;
        return;
      }
      selection = create();
      selection.restore(snapshot);
    },
    reset: () => {
      selection = create();
    },
    openDraft: () => {
      selection = create();
      execute(selection.openDraft(options.run().wave, options.roll));
    },
    openTier: (choices) => {
      selection = create();
      execute(selection.openTierUp(choices));
    },
    reroll: () => {
      decide({ kind: "reroll" });
    },
    selectDraft: (index) => {
      decide({ kind: "draft", index });
    },
    selectReserve: (index) => {
      decide({ kind: "reserve", index });
    },
    selectTier: (index) => {
      decide({ kind: "tier", index });
    },
  };
}

function playerAvailable<TChoice extends RewardChoice>(player: RewardSeat<TChoice> | undefined): boolean {
  return player !== undefined && player.departed !== true;
}

/** One player's reward progress after the first player's, whose stays on the run itself. */
export interface SeatRewardProgress<TChoice extends RewardChoice> {
  specialBlock: number;
  specialsOffered: number;
  reservedUpgrade: TChoice | null;
}

export interface TeamRewardRun<TChoice extends RewardChoice> extends RewardRuntimeRun<TChoice> {
  /** Each later player's reward progress, in slot order from the second; written only for a team. */
  otherRewards?: SeatRewardProgress<TChoice>[];
}

/** What a team's reward needs from one player: their upgrades and what their picks do to them. */
export interface RewardSeat<TChoice extends RewardChoice> {
  readonly departed?: boolean;
  readonly mods: RewardPlayerMods;
  applyUpgrade(choice: TChoice): void;
  tierUp(choice: TChoice): void;
  rewardEffect(event: "pickup" | "tierup"): void;
}

export interface TeamRewardOptions<TChoice extends RewardChoice> {
  /** Sees every decision that changes a player's reward, with that player's slot, before it applies. */
  readonly observeDecision?: (slot: number, decision: RewardDecision, before: RewardSelectionSnapshot<TChoice>) => void;
  readonly run: () => TeamRewardRun<TChoice>;
  /** Every player of the run, in slot order. */
  readonly seats: () => readonly RewardSeat<TChoice>[];
  /** Rolls a player's draft from that player's own random stream (`draftStreamOf`). */
  readonly roll: (slot: number, request: Parameters<DraftRoller<TChoice>>[0]) => readonly TChoice[];
  /**
   * The player this device shows and drives, when each player picks on their own device at once (online);
   * undefined when the players share one screen and pick in turn (local co-op).
   */
  readonly ownSeat?: () => number | undefined;
  /** The tier-ups a player may take after a boss; none gives them a draft instead. */
  readonly tierChoices: (slot: number) => readonly TChoice[];
  readonly transitionPorts: Omit<RewardTransitionPorts<TChoice>, "applyUpgrade" | "tierUp" | "rewardEffect">;
}

/**
 * A team's reward: as `RewardRuntime`, the reward of the player choosing now (the first still choosing, as the
 * run's screen shows), and every player's by slot. A team of one is the first player's reward.
 */
export interface TeamRewardRuntime<TChoice extends RewardChoice> extends RewardRuntime<TChoice> {
  /** The slot of the player choosing now: the first whose reward is still open, else the first. */
  readonly chooser: () => number;
  readonly depart: (slot: number) => void;
  readonly seat: (slot: number) => RewardRuntime<TChoice> | undefined;
  /** A player's own screen: their draft, reserve or tier-up, or "playing" once they have picked. */
  readonly seatScreen: (slot: number) => RewardScreen;
  /** Every player's tier-ups after a boss, summed: any opens the boss reward (`openTier`). */
  readonly tierUpCount: () => number;
}

/** The reward progress of the player in `slot`: the run's own fields for the first, `otherRewards` after. */
function seatRun<TChoice extends RewardChoice>(run: TeamRewardRun<TChoice>, slot: number): RewardRuntimeRun<TChoice> {
  if (slot === 0) return run;
  const others = (run.otherRewards ??= []);
  let progress = others[slot - 1];
  while (progress === undefined) {
    others.push({ specialBlock: -1, specialsOffered: 0, reservedUpgrade: null });
    progress = others[slot - 1];
  }
  return {
    get wave() {
      return run.wave;
    },
    get mode() {
      return run.mode;
    },
    get specialBlock() {
      return progress.specialBlock;
    },
    set specialBlock(value) {
      progress.specialBlock = value;
    },
    get specialsOffered() {
      return progress.specialsOffered;
    },
    set specialsOffered(value) {
      progress.specialsOffered = value;
    },
    get reservedUpgrade() {
      return progress.reservedUpgrade;
    },
    set reservedUpgrade(value) {
      progress.reservedUpgrade = value;
    },
  };
}

/**
 * Every player picks their own reward (MULTIPLAYER_PLAN.md step 2, PR 5d): a wave's reward opens one
 * selection per player, in slot order, each rolled from their own upgrades and applied to them. The run's
 * screen shows the first player still choosing, and the next wave starts once the last one has picked. A
 * team of one is exactly the first player's `RewardRuntime`.
 */
export function createTeamRewardRuntime<TChoice extends RewardChoice>(
  options: TeamRewardOptions<TChoice>,
): TeamRewardRuntime<TChoice> {
  const ports = options.transitionPorts;
  const runtimes: RewardRuntime<TChoice>[] = [];
  let screens: RewardScreen[] = [];
  let waiting = 0;
  /** While a wave's rewards open: each player's first offer leaves out what the players before them were offered. */
  let opening = false;
  /** Online, this device's player's own screen; on a shared screen, the first player still choosing. */
  const teamScreen = (): RewardScreen => {
    const own = options.ownSeat?.();
    if (own !== undefined) return screens[own] ?? "playing";
    return screens.find((screen) => screen !== "playing") ?? "playing";
  };
  const completed = (): void => {
    waiting -= 1;
    if (waiting <= 0) ports.startNextWave();
  };
  /** The player in `slot` now: a host's players change from run to run, the runtimes do not. */
  const player = (slot: number): RewardSeat<TChoice> => {
    const found = options.seats()[slot];
    if (found === undefined) throw new Error(`no player in slot ${String(slot)}`);
    return found;
  };
  /** The reward of `slot`, made on first use; it reads its player only when it opens or applies a pick. */
  const runtimeOf = (slot: number): RewardRuntime<TChoice> =>
    (runtimes[slot] ??= createRewardRuntime<TChoice>({
      ...(options.observeDecision === undefined
        ? {}
        : { observeDecision: (decision, before) => options.observeDecision?.(slot, decision, before) }),
      run: () => seatRun(options.run(), slot),
      playerMods: () => player(slot).mods,
      roll: (request) => (opening ? rollApart(slot, request) : options.roll(slot, request)),
      transitionPorts: {
        ...ports,
        applyUpgrade: (choice) => {
          player(slot).applyUpgrade(choice);
        },
        tierUp: (choice) => {
          player(slot).tierUp(choice);
        },
        rewardEffect: (event) => {
          player(slot).rewardEffect(event);
        },
        setScreen: (screen) => {
          screens[slot] = screen;
          ports.setScreen(teamScreen());
        },
        startNextWave: completed,
      },
    }));
  /**
   * A player's first offer of a wave without the cards the players before them were offered, so a team never
   * sees the same draft; when that leaves too few cards, the full pool. Only the opening offers depend on each
   * other: they open in slot order on every device, while picks and rerolls may apply in either order.
   */
  const rollApart = (slot: number, request: Parameters<DraftRoller<TChoice>>[0]): readonly TChoice[] => {
    const offered = runtimes.slice(0, slot).flatMap((runtime) => {
      const before = runtime.snapshot();
      return before?.phase === "draft" ? before.choices.map(({ id }) => id) : [];
    });
    if (offered.length === 0) return options.roll(slot, request);
    const apart = options.roll(slot, { ...request, excludeIds: [...request.excludeIds, ...offered] });
    return apart.length >= request.count ? apart : options.roll(slot, request);
  };
  const seat = (slot: number): RewardRuntime<TChoice> | undefined =>
    playerAvailable(options.seats()[slot]) ? runtimeOf(slot) : undefined;
  /** The first player's reward, which is the run's own: it exists before a run has players, as a menu reads it. */
  const first = (): RewardRuntime<TChoice> => runtimeOf(0);
  /** Opens every player's reward; `tier` gives a player their tier-ups after a boss when they have any. */
  const open = (tier: boolean): void => {
    const seats = options.seats();
    screens = Array.from({ length: seats.length }, () => "playing");
    waiting = seats.filter(playerAvailable).length;
    opening = true;
    try {
      seats.forEach((member, slot) => {
        if (!playerAvailable(member)) return;
        const choices = tier ? options.tierChoices(slot) : [];
        if (choices.length > 0) runtimeOf(slot).openTier(choices);
        else runtimeOf(slot).openDraft();
      });
    } finally {
      opening = false;
    }
  };
  /**
   * Whose reward the screen's controls drive: online, this device's player, always; on a shared screen picks
   * happen in turn, and it is the first open reward's (PR 6b).
   */
  const chooser = (): number =>
    options.ownSeat?.() ??
    Math.max(
      0,
      screens.findIndex((screen) => screen !== "playing"),
    );
  const choosing = (): RewardRuntime<TChoice> => runtimeOf(chooser());
  return {
    chooser,
    depart: (slot) => {
      if (screens[slot] === undefined || screens[slot] === "playing") return;
      screens[slot] = "playing";
      runtimes[slot]?.restore(null);
      ports.setScreen(teamScreen());
      completed();
    },
    decide: (decision) => {
      choosing().decide(decision);
    },
    get selection() {
      return choosing().selection;
    },
    snapshot: () => choosing().snapshot(),
    restore: (snapshot) => {
      first().restore(snapshot);
    },
    reset: () => {
      screens = [];
      waiting = 0;
      for (let slot = 0; slot < Math.max(1, options.seats().length); slot += 1) runtimeOf(slot).reset();
    },
    openDraft: () => {
      open(false);
    },
    openTier: (choices) => {
      if (options.seats().length > 1) open(true);
      else first().openTier(choices);
    },
    reroll: () => {
      choosing().reroll();
    },
    selectDraft: (index) => {
      choosing().selectDraft(index);
    },
    selectReserve: (index) => {
      choosing().selectReserve(index);
    },
    selectTier: (index) => {
      choosing().selectTier(index);
    },
    seat,
    seatScreen: (slot) => screens[slot] ?? "playing",
    tierUpCount: () =>
      options
        .seats()
        .reduce((count, member, slot) => count + (playerAvailable(member) ? options.tierChoices(slot).length : 0), 0),
  };
}
