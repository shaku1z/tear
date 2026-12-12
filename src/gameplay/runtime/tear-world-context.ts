import type { TearWorldConfiguration } from "./tear-world-configuration";
import { isRecord } from "../../domain/records";
import { createEnvironmentRuntime } from "../environment/environment-runtime";
import type { EnvironmentRuntimeState } from "../environment/environment-contracts";
import { recordCredit } from "../combat/player-targeting";

/**
 * Portable mutable world state. Hosts may replace a whole entity collection,
 * while simulation code keeps stable access to the current per-world values.
 * It deliberately contains no rendering, browser, persistence, or app types.
 */
export interface TearWorldState<Run, Player, Blade, Enemy, Projectile, Floater, SlowZone, Wall, BossIntro, StageBeat> {
  run(): Run | null;
  setRun(value: Run | null): void;
  /** The acting player: the one whose slot is stepping (`forEachPlayer`), else the first. */
  player(): Player | undefined;
  /** Sets the first player and starts the list over: a run starts with one player, and `addPlayer` adds the rest. */
  setPlayer(value: Player | undefined): void;
  /** The acting player's blade. */
  blade(): Blade | undefined;
  /** Sets the first player's blade. */
  setBlade(value: Blade | undefined): void;
  /** Every player, in player order. Solo is a list of one. */
  players(): readonly Player[];
  /** Every player's blade, in the same order. */
  blades(): readonly Blade[];
  /** Adds the next player and their blade after the first. */
  addPlayer(player: Player, blade: Blade): void;
  /** The index of the acting player, counting from 0. */
  actingPlayer(): number;
  /** Makes another player the acting one. Use `forEachPlayer`, which always hands back to the first. */
  setActingPlayer(index: number): void;
  enemies(): Enemy[];
  setEnemies(value: readonly Enemy[]): void;
  projectiles(): Projectile[];
  setProjectiles(value: readonly Projectile[]): void;
  floaters(): Floater[];
  setFloaters(value: readonly Floater[]): void;
  slowZones(): SlowZone[];
  setSlowZones(value: readonly SlowZone[]): void;
  temporaryWalls(): Wall[];
  setTemporaryWalls(value: readonly Wall[]): void;
  bossIntro(): BossIntro | null;
  setBossIntro(value: BossIntro | null): void;
  stageBeat(): StageBeat | null;
  setStageBeat(value: StageBeat | null): void;
}

/** What the credit rule reads and writes on an enemy. */
interface CreditedEnemy {
  readonly dead?: boolean;
  readonly dying?: boolean;
  /** The slot of the player whose damage started this enemy's death, when not the first player. */
  deathBy?: number;
}

type AnyWorldState = TearWorldState<
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown
>;

interface RunSeat {
  departed?: boolean;
  down?: boolean;
  reviveT?: number;
}

export function activePlayerCount(players: readonly RunSeat[]): number {
  return players.reduce((count, player) => count + Number(player.departed !== true), 0);
}

/** The numbered seat stays available for credit from damage already in flight. */
export function departRunPlayer(players: readonly RunSeat[], slot: number): boolean {
  const player = players[slot];
  if (!player || player.departed || activePlayerCount(players) < 2) return false;
  player.departed = true;
  delete player.reviveT;
  const remaining = players.find((candidate) => candidate.departed !== true);
  if (remaining?.down === true) delete remaining.down;
  return true;
}

/**
 * Runs `step` once for each active player in order, with that player acting, so the code inside reads that
 * player's `player()` and `blade()`. The first player acts again afterwards, even if `step` throws.
 */
export function forEachPlayer(
  state: Pick<AnyWorldState, "players" | "setActingPlayer" | "enemies">,
  step: (index: number) => void,
): void {
  const players = state.players();
  try {
    for (let index = 0; index < Math.max(1, players.length); index += 1) {
      const player = players[index];
      if (isRecord(player) && player.departed === true) continue;
      state.setActingPlayer(index);
      creditDeaths(state, index, () => {
        step(index);
      });
    }
  } finally {
    state.setActingPlayer(0);
  }
}

/**
 * Runs `step` with one player acting, then hands back to whoever acted before, even if `step` throws. What
 * the world does to a player (a hit, a root, a slow) runs this way, so its follow-ups read that player, and
 * so does what a player's shot or status does after their own slot (a kill goes to them).
 */
export function asPlayer<Result>(
  state: Pick<AnyWorldState, "actingPlayer" | "setActingPlayer" | "enemies">,
  index: number,
  step: () => Result,
): Result {
  const before = state.actingPlayer();
  state.setActingPlayer(index);
  try {
    return creditDeaths(state, index, step);
  } finally {
    state.setActingPlayer(before);
  }
}

/**
 * An enemy whose death starts while a player acts is that player's kill (the credit rule, `recordCredit`).
 * Most kills resolve at once, as the acting player; a boss dies over its death animation and resolves
 * later, so it keeps the slot in `deathBy`.
 */
function creditDeaths<Result>(state: Pick<AnyWorldState, "enemies">, index: number, step: () => Result): Result {
  if (index === 0) return step();
  const enemies = state.enemies() as readonly CreditedEnemy[];
  const ended = new Set(enemies.filter((enemy) => enemy.dead === true || enemy.dying === true));
  const result = step();
  for (const enemy of state.enemies() as CreditedEnemy[])
    if (enemy.dying === true && !ended.has(enemy)) recordCredit(enemy, "deathBy", index);
  return result;
}

/** The world's player, for code that runs only while the world has one. */
export function requireWorldPlayer<Player>(state: Readonly<{ player(): Player | undefined }>): Player {
  const player = state.player();
  if (player === undefined) throw new Error("This world has no player");
  return player;
}

export interface TearWorldStateOptions<
  Run,
  Player,
  Blade,
  Enemy,
  Projectile,
  Floater,
  SlowZone,
  Wall,
  BossIntro,
  StageBeat,
> {
  readonly run?: Run | null;
  readonly player?: Player;
  readonly blade?: Blade;
  readonly enemies?: readonly Enemy[];
  readonly projectiles?: readonly Projectile[];
  readonly floaters?: readonly Floater[];
  readonly slowZones?: readonly SlowZone[];
  readonly temporaryWalls?: readonly Wall[];
  readonly bossIntro?: BossIntro | null;
  readonly stageBeat?: StageBeat | null;
}

/** Creates one isolated mutable world state, retaining entity identity but not input array ownership. */
export function createTearWorldState<
  Run,
  Player,
  Blade,
  Enemy,
  Projectile,
  Floater,
  SlowZone,
  Wall,
  BossIntro,
  StageBeat,
>(
  options: TearWorldStateOptions<
    Run,
    Player,
    Blade,
    Enemy,
    Projectile,
    Floater,
    SlowZone,
    Wall,
    BossIntro,
    StageBeat
  > = {},
): TearWorldState<Run, Player, Blade, Enemy, Projectile, Floater, SlowZone, Wall, BossIntro, StageBeat> {
  let run: Run | null = options.run ?? null;
  // A player and their blade share an index. Before a run starts both lists may be empty.
  let players: readonly Player[] = options.player === undefined ? [] : [options.player];
  let blades: readonly Blade[] = options.blade === undefined ? [] : [options.blade];
  let acting = 0;
  let enemies = [...(options.enemies ?? [])];
  let projectiles = [...(options.projectiles ?? [])];
  let floaters = [...(options.floaters ?? [])];
  let slowZones = [...(options.slowZones ?? [])];
  let temporaryWalls = [...(options.temporaryWalls ?? [])];
  let bossIntro: BossIntro | null = options.bossIntro ?? null;
  let stageBeat: StageBeat | null = options.stageBeat ?? null;
  const state: TearWorldState<Run, Player, Blade, Enemy, Projectile, Floater, SlowZone, Wall, BossIntro, StageBeat> = {
    run: () => run,
    setRun: (value) => {
      run = value;
    },
    player: () => players[acting],
    setPlayer: (value) => {
      players = value === undefined ? [] : [value];
      blades = blades.slice(0, 1);
      acting = 0;
    },
    blade: () => blades[acting],
    setBlade: (value) => {
      blades = value === undefined ? [] : [value, ...blades.slice(1)];
    },
    players: () => players,
    blades: () => blades,
    addPlayer: (player, blade) => {
      if (players.length === 0 || blades.length !== players.length)
        throw new Error("A world adds a player after the first player and blade");
      players = [...players, player];
      blades = [...blades, blade];
    },
    actingPlayer: () => acting,
    setActingPlayer: (index) => {
      if (!Number.isSafeInteger(index) || index < 0 || index >= Math.max(1, players.length))
        throw new RangeError(`player ${String(index)} is not in this world`);
      acting = index;
    },
    enemies: () => enemies,
    setEnemies: (value) => {
      enemies = [...value];
    },
    projectiles: () => projectiles,
    setProjectiles: (value) => {
      projectiles = [...value];
    },
    floaters: () => floaters,
    setFloaters: (value) => {
      floaters = [...value];
    },
    slowZones: () => slowZones,
    setSlowZones: (value) => {
      slowZones = [...value];
    },
    temporaryWalls: () => temporaryWalls,
    setTemporaryWalls: (value) => {
      temporaryWalls = [...value];
    },
    bossIntro: () => bossIntro,
    setBossIntro: (value) => {
      bossIntro = value;
    },
    stageBeat: () => stageBeat,
    setStageBeat: (value) => {
      stageBeat = value;
    },
  };
  return Object.freeze(state);
}

/** Explicit outward services a real world needs before its implementation can become per-world. */
export interface TearWorldServices<
  RandomSnapshot,
  RandomStreamName extends string,
  RandomStream,
  Configuration extends object = object,
> {
  readonly configuration: TearWorldConfiguration<Configuration>;
  readonly random: Readonly<{
    resetRun(seed: number | string): void;
    stream(name: RandomStreamName): RandomStream;
    snapshot(): RandomSnapshot;
    restore(snapshot: RandomSnapshot): void;
  }>;
  readonly clock: Readonly<{
    seconds(): number;
    set(seconds: number): void;
    reset(): void;
    advance(seconds: number): void;
  }>;
  readonly effects: Readonly<{ resetWorld(): void; count(): number }>;
  readonly mirror: Readonly<{ reset(): void }>;
  readonly bossFeedback: Readonly<{ clear(): void }>;
}

/**
 * A host supplies narrow production services, its world state, and its
 * transient per-step records to the shared runtime. It is intentionally not a
 * replacement for app-level UI or storage.
 */
export interface TearWorldContext<
  State,
  Entities,
  Lifecycle,
  Services,
  Transient,
  Cinema,
  Environment extends EnvironmentRuntimeState = EnvironmentRuntimeState,
> {
  readonly state: State;
  readonly entities: Entities;
  readonly lifecycle: Lifecycle;
  readonly services: Services;
  readonly transient: Transient;
  readonly cinema: Cinema;
  readonly environment: Environment;
}

export function createTearWorldContext<
  State,
  Entities,
  Lifecycle,
  Services,
  Transient,
  Cinema,
  Environment extends EnvironmentRuntimeState = EnvironmentRuntimeState,
>(
  state: State,
  entities: Entities,
  lifecycle: Lifecycle,
  services: Services,
  transient: Transient,
  cinema: Cinema,
  environment: Environment = createEnvironmentRuntime({
    stageId: "unknown",
    worldId: "context",
  }) as unknown as Environment,
): TearWorldContext<State, Entities, Lifecycle, Services, Transient, Cinema, Environment> {
  return Object.freeze({ state, entities, lifecycle, services, transient, cinema, environment });
}
