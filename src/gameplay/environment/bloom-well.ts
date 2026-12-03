import type {
  EnvironmentClearReason,
  EnvironmentFieldState,
  EnvironmentForcePolicy,
  EnvironmentGeometry,
  EnvironmentObjectValidationPort,
  EnvironmentRuntimeState,
} from "./environment-contracts";
import type { TearGameplayEventPort } from "../runtime/gameplay-events";
import { publishEnvironmentEvent } from "./environment-events";
import { isObject } from "../../domain/records";
import { fieldEnemyClass, type FieldEnemyClass } from "./field-runtime";
import { GameMath } from "../../domain/geometry";

/** Bloom Wells use authored fixed ticks so warning and force do not drift with render cadence. */
export const BLOOM_WELL_TIMING = Object.freeze({
  ticksPerSecond: 120,
  warningTicks: 84,
  activeTicks: 180,
  cooldownTicks: 480,
  totalTicks: 744,
});
export type BloomWellTarget = "player" | FieldEnemyClass;

/**
 * Lift must beat gravity (2400 px/s²) or a Well is only a slow fall. The
 * authored push nets ~900 px/s² upward at full share, and the rise is capped
 * so a Well is a controllable vertical route rather than a launcher.
 *
 * `targets` is who a Well lifts and with what share of the force: the one place that decides it. A share
 * under gravity's (about 0.73) lifts nothing off the floor and only softens a fall. Flying and anchored
 * enemies are never moved, whatever their row.
 */
export const BLOOM_WELL_LIFT = Object.freeze({
  force: 3300,
  maxRiseSpeed: 600,
  targets: Object.freeze({
    player: 1,
    "light-enemy": 1,
    "heavy-enemy": 0.55,
    boss: 0,
  } satisfies Readonly<Record<BloomWellTarget, number>>),
});

export type BloomWellVariant = "stage" | "boss";

/** Whether a Well blooms again after its rest. The stage's Wells do for the whole stage; a boss's bloom once and end. */
export const BLOOM_WELL_RECURS: Readonly<Record<BloomWellVariant, boolean>> = Object.freeze({
  stage: true,
  boss: false,
});

export const ROOTBOUND_BLOOM_PATTERN_IDS = Object.freeze([
  "alternating-rise",
  "central-safe-lanes",
  "cage-route",
] as const);
export type RootboundBloomPatternId = (typeof ROOTBOUND_BLOOM_PATTERN_IDS)[number] | "last-spring";

export interface RootboundBloomPatternInput {
  readonly patternId: RootboundBloomPatternId;
  readonly bossOwnerId: string;
  readonly stageOwnerId: string;
  readonly startTick: number;
  readonly arenaWidth: number;
  readonly groundY: number;
}

export interface BloomWellDefinition {
  readonly id: string;
  readonly ownerId: string;
  readonly bossOwnerId?: string;
  readonly variant: BloomWellVariant;
  readonly geometry: EnvironmentGeometry;
  readonly patternId: string;
  readonly force?: EnvironmentForcePolicy;
}

export interface BloomWellState extends EnvironmentFieldState {
  readonly kind: "bloom-well";
  readonly factoryId: "environment-field";
  readonly bloomWellId: string;
  readonly variant: BloomWellVariant;
  readonly startTick: number;
  readonly transitionTick: number;
  readonly stageOwnerId: string;
  readonly bossOwnerId: string | null;
}

export interface BloomWellActor {
  readonly id: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  vx: number;
  vy: number;
  readonly mass?: number;
  readonly weight?: number;
  readonly anchored?: boolean;
  readonly isBoss?: boolean;
  readonly isFlyer?: boolean;
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}

function assertTick(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative safe integer`);
}

export function isValidBloomWellForcePolicy(value: unknown): value is EnvironmentForcePolicy {
  if (!isObject(value)) return false;
  const force = value as Partial<EnvironmentForcePolicy>;
  if (![force.x, force.y, force.magnitude].every((entry) => typeof entry === "number" && Number.isFinite(entry)))
    return false;
  if ((force.magnitude ?? -1) < 0 || (force.magnitude ?? Infinity) > 4000) return false;
  return GameMath.hypot(force.x ?? Infinity, force.y ?? Infinity) <= (force.magnitude ?? -1);
}

export function assertBloomWellForcePolicy(value: unknown): asserts value is EnvironmentForcePolicy {
  if (!isValidBloomWellForcePolicy(value))
    throw new RangeError("Bloom Well force vector must be finite and fit its bounded declared magnitude");
}

/** Verdant-only validation installed beside Verdant behavior at composition. */
export const BLOOM_WELL_VALIDATION: EnvironmentObjectValidationPort = Object.freeze({
  id: "verdant-bloom-well",
  validateField(field: EnvironmentFieldState) {
    if (field.kind === "bloom-well" && "bloomWellId" in field) assertBloomWellForcePolicy(field.force);
  },
});

export function createBloomWellDefinition(value: BloomWellDefinition): BloomWellDefinition {
  if (!value.id || !value.ownerId || !value.patternId)
    throw new TypeError("Bloom Well identity and pattern are required");
  assertFinite(value.geometry.x, "Bloom Well geometry.x");
  assertFinite(value.geometry.y, "Bloom Well geometry.y");
  const extent = value.geometry.radius ?? Math.max(value.geometry.w ?? 0, value.geometry.h ?? 0);
  if (!(extent > 0) || !Number.isFinite(extent))
    throw new RangeError("Bloom Well geometry must be bounded and non-empty");
  const force = value.force ?? { x: 0, y: -BLOOM_WELL_LIFT.force, magnitude: BLOOM_WELL_LIFT.force };
  assertBloomWellForcePolicy(force);
  return Object.freeze({
    ...value,
    geometry: Object.freeze({ ...value.geometry }),
    force: Object.freeze({ ...force }),
  });
}

export function createBloomWellState(input: BloomWellDefinition, startTick = 0): BloomWellState {
  const definition = createBloomWellDefinition(input);
  assertTick(startTick, "Bloom Well startTick");
  return Object.freeze({
    id: definition.id,
    factoryId: "environment-field",
    bloomWellId: definition.id,
    kind: "bloom-well",
    variant: definition.variant,
    startTick,
    transitionTick: startTick + BLOOM_WELL_TIMING.warningTicks,
    state: "warning",
    stateTick: startTick,
    timer: 0,
    ownerId: definition.bossOwnerId ?? null,
    stageOwnerId: definition.ownerId,
    bossOwnerId: definition.bossOwnerId ?? null,
    geometry: definition.geometry,
    schedule: { startTick, endTick: startTick + BLOOM_WELL_TIMING.totalTicks },
    eligibility: {
      player: BLOOM_WELL_LIFT.targets.player > 0,
      enemies: BLOOM_WELL_LIFT.targets["light-enemy"] > 0 || BLOOM_WELL_LIFT.targets["heavy-enemy"] > 0,
      bosses: BLOOM_WELL_LIFT.targets.boss > 0,
    },
    force: definition.force ?? { x: 0, y: -BLOOM_WELL_LIFT.force, magnitude: BLOOM_WELL_LIFT.force },
    cleanupReason: null,
    patternId: `bloom-well/${definition.patternId}`,
  });
}

function stateAt(startTick: number, tick: number): BloomWellState["state"] {
  const elapsed = tick - startTick;
  if (elapsed < 0) return "dormant";
  if (elapsed < BLOOM_WELL_TIMING.warningTicks) return "warning";
  if (elapsed < BLOOM_WELL_TIMING.warningTicks + BLOOM_WELL_TIMING.activeTicks) return "active";
  if (elapsed < BLOOM_WELL_TIMING.totalTicks) return "cooldown";
  return "dormant";
}
function transitionAt(startTick: number, state: BloomWellState["state"]): number {
  if (state === "warning") return startTick + BLOOM_WELL_TIMING.warningTicks;
  if (state === "active") return startTick + BLOOM_WELL_TIMING.warningTicks + BLOOM_WELL_TIMING.activeTicks;
  return startTick + BLOOM_WELL_TIMING.totalTicks;
}
function stateStartedAt(startTick: number, state: BloomWellState["state"]): number {
  if (state === "warning") return startTick;
  if (state === "active") return startTick + BLOOM_WELL_TIMING.warningTicks;
  if (state === "cooldown") return startTick + BLOOM_WELL_TIMING.warningTicks + BLOOM_WELL_TIMING.activeTicks;
  return startTick + BLOOM_WELL_TIMING.totalTicks;
}
/** The start of the cycle a tick falls in: a Well that recurs counts cycles from its first, another has only one. */
function cycleStart(state: BloomWellState, tick: number): number {
  const elapsed = tick - state.startTick;
  if (!BLOOM_WELL_RECURS[state.variant] || elapsed < 0) return state.startTick;
  return state.startTick + Math.floor(elapsed / BLOOM_WELL_TIMING.totalTicks) * BLOOM_WELL_TIMING.totalTicks;
}
/** Pure, absolute-tick lifecycle advancement; repeated renders cannot accumulate drift. */
export function advanceBloomWell(state: BloomWellState, tick: number, events?: TearGameplayEventPort): BloomWellState {
  assertTick(tick, "Bloom Well tick");
  if (state.cleanupReason !== null) return state;
  const base = cycleStart(state, tick);
  if (!BLOOM_WELL_RECURS[state.variant] && tick - base >= BLOOM_WELL_TIMING.totalTicks)
    return finishedWell(state, tick, events);
  const next = stateAt(base, tick);
  const timer = Math.max(0, tick - base) / BLOOM_WELL_TIMING.ticksPerSecond;
  const stateTick = stateStartedAt(base, next);
  if (next === state.state && stateTick === state.stateTick)
    return state.timer === timer ? state : Object.freeze({ ...state, timer });
  if (events !== undefined && (next === "active" || next === "dormant")) {
    publishEnvironmentEvent(
      events,
      {
        event: next === "active" ? "field-started" : "field-resolved",
        objectId: state.id,
        category: "field",
        objectKind: state.kind,
        ...(next === "dormant" ? { reason: "natural-expiry" as const } : {}),
      },
      tick,
    );
  }
  return Object.freeze({
    ...state,
    state: next,
    stateTick,
    transitionTick: transitionAt(base, next),
    timer,
  });
}
/** The one cycle of a Well that does not recur is over: it ends, and the environment removes it after the fade. */
function finishedWell(state: BloomWellState, tick: number, events?: TearGameplayEventPort): BloomWellState {
  if (events !== undefined)
    publishEnvironmentEvent(
      events,
      {
        event: "field-resolved",
        objectId: state.id,
        category: "field",
        objectKind: state.kind,
        reason: "natural-expiry",
      },
      tick,
    );
  return Object.freeze({
    ...state,
    state: "expired",
    stateTick: tick,
    transitionTick: tick,
    timer: BLOOM_WELL_TIMING.totalTicks / BLOOM_WELL_TIMING.ticksPerSecond,
    cleanupReason: "natural-expiry",
  });
}
/** True when the point is inside the Well's area, whatever its state. */
export function bloomWellContains(state: BloomWellState, x: number, y: number): boolean {
  if (state.geometry.radius !== undefined)
    return GameMath.hypot(x - state.geometry.x, y - state.geometry.y) <= state.geometry.radius;
  return (
    x >= state.geometry.x &&
    x <= state.geometry.x + (state.geometry.w ?? 0) &&
    y >= state.geometry.y &&
    y <= state.geometry.y + (state.geometry.h ?? 0)
  );
}

/** The share of the lift an actor gets, from the targets row. */
function liftScale(actor: BloomWellActor): number {
  if (actor.kind === "player") return BLOOM_WELL_LIFT.targets.player;
  if (actor.kind !== "enemy" || actor.isFlyer || actor.anchored) return 0;
  const weight = actor.mass ?? actor.weight ?? 1;
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  return BLOOM_WELL_LIFT.targets[fieldEnemyClass({ weight, ...(actor.isBoss === true ? { isBoss: true } : {}) })];
}

/** Applies only vertical acceleration to eligible actors; weapon transport is deliberately absent. */
export function applyBloomWellForce(
  state: BloomWellState,
  actor: BloomWellActor,
  seconds = 1 / BLOOM_WELL_TIMING.ticksPerSecond,
): boolean {
  const eligible =
    actor.kind === "player" ? state.eligibility.player : actor.kind === "enemy" ? state.eligibility.enemies : false;
  if (state.state !== "active" || !eligible || !bloomWellContains(state, actor.x, actor.y)) return false;
  const scale = liftScale(actor);
  if (scale <= 0 || !(seconds > 0) || !Number.isFinite(seconds)) return false;
  const rise = -BLOOM_WELL_LIFT.maxRiseSpeed * scale;
  if (actor.vy > rise)
    actor.vy = Math.max(rise, actor.vy + (state.force?.y ?? -BLOOM_WELL_LIFT.force) * scale * seconds);
  return true;
}

export function cleanupBloomWell(state: BloomWellState, reason: EnvironmentClearReason): BloomWellState {
  return Object.freeze({
    ...state,
    state: "expired",
    stateTick: state.stateTick,
    transitionTick: state.stateTick,
    cleanupReason: reason,
  });
}

export function isBloomWellState(value: EnvironmentFieldState): value is BloomWellState {
  return (
    value.kind === "bloom-well" &&
    value.factoryId === "environment-field" &&
    typeof (value as Partial<BloomWellState>).bloomWellId === "string"
  );
}

/** Authored Phase II arrangements expressed only as shared Bloom Well states. */
export function createRootboundBloomPattern(input: RootboundBloomPatternInput): readonly BloomWellState[] {
  if (!input.bossOwnerId || !input.stageOwnerId) throw new TypeError("Rootbound Bloom ownership is required");
  assertTick(input.startTick, "Rootbound Bloom startTick");
  if (
    !(input.arenaWidth > 0) ||
    !Number.isFinite(input.arenaWidth) ||
    !(input.groundY > 0) ||
    !Number.isFinite(input.groundY)
  )
    throw new RangeError("Rootbound Bloom arena bounds must be finite and positive");
  const height = Math.min(360, input.groundY);
  const authored =
    input.patternId === "alternating-rise"
      ? [
          { x: input.arenaWidth * 0.1, w: input.arenaWidth * 0.24, delay: 0 },
          { x: input.arenaWidth * 0.66, w: input.arenaWidth * 0.24, delay: 120 },
        ]
      : input.patternId === "central-safe-lanes"
        ? [{ x: input.arenaWidth * 0.36, w: input.arenaWidth * 0.28, delay: 0 }]
        : input.patternId === "cage-route"
          ? [
              { x: input.arenaWidth * 0.16, w: input.arenaWidth * 0.16, delay: 0 },
              { x: input.arenaWidth * 0.42, w: input.arenaWidth * 0.16, delay: 60 },
              { x: input.arenaWidth * 0.68, w: input.arenaWidth * 0.16, delay: 120 },
            ]
          : [
              { x: input.arenaWidth * 0.08, w: input.arenaWidth * 0.26, delay: 0 },
              { x: input.arenaWidth * 0.37, w: input.arenaWidth * 0.26, delay: 72 },
              { x: input.arenaWidth * 0.66, w: input.arenaWidth * 0.26, delay: 144 },
            ];
  return Object.freeze(
    authored.map((entry, index) =>
      createBloomWellState(
        {
          id: `${input.bossOwnerId}:bloom:${input.patternId}:${String(index + 1)}`,
          ownerId: input.stageOwnerId,
          bossOwnerId: input.bossOwnerId,
          variant: "boss",
          geometry: Object.freeze({ x: entry.x, y: input.groundY - height, w: entry.w, h: height }),
          patternId: `rootbound/${input.patternId}/${String(index + 1)}`,
        },
        input.startTick + entry.delay,
      ),
    ),
  );
}

export function installRootboundBloomPattern(
  environment: Pick<EnvironmentRuntimeState, "stageId" | "fields" | "addField">,
  input: Omit<RootboundBloomPatternInput, "stageOwnerId">,
): readonly BloomWellState[] {
  const states = createRootboundBloomPattern({ ...input, stageOwnerId: environment.stageId });
  const installed: BloomWellState[] = [];
  for (const state of states) {
    const existing = environment.fields().find((field) => field.id === state.id);
    if (existing !== undefined) {
      if (!isBloomWellState(existing) || existing.bossOwnerId !== input.bossOwnerId)
        throw new TypeError(`Rootbound Bloom ID collision: ${state.id}`);
      installed.push(existing);
    } else {
      environment.addField(state);
      installed.push(state);
    }
  }
  return Object.freeze(installed);
}
