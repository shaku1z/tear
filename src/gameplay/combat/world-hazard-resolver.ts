import type {
  BossZonePlayerState,
  CombatActorState,
  CombatEntityIntent,
  SlowZoneState,
  TemporaryWallState,
  WallRequestState,
} from "./combat-entity-contracts";
import { toPlayer } from "./player-targeting";

export interface WorldHazardTuning {
  readonly groundY: number;
  readonly sludgeSlow: number;
  readonly geoWallW: number;
  readonly geoWallH: number;
  readonly geoWallLife: number;
  readonly sludgeColor: string;
}

export interface ResolveWorldHazardsInput {
  readonly dt: number;
  readonly slowZones: readonly SlowZoneState[];
  readonly walls: readonly TemporaryWallState[];
  readonly wallRequests: readonly WallRequestState[];
  readonly nextWallSequence: number;
  /** Every player, in player order: each one is slowed by the zones they stand in. */
  readonly players: readonly Readonly<{ x: number; y: number; hh: number; departed?: boolean }>[];
  readonly tuning: WorldHazardTuning;
}

export interface WorldHazardResolution {
  readonly slowZones: readonly SlowZoneState[];
  readonly walls: readonly TemporaryWallState[];
  readonly nextWallSequence: number;
  /** Each player's slow, in player order. */
  readonly playerSlowMultipliers: readonly number[];
  readonly intents: readonly CombatEntityIntent[];
}

export function resolveWorldHazards(input: ResolveWorldHazardsInput): WorldHazardResolution {
  if (!Number.isFinite(input.dt) || input.dt < 0) throw new RangeError("dt must be finite and non-negative");
  const intents: CombatEntityIntent[] = [];
  const slowZones = input.slowZones
    .map((zone) => ({ ...zone, life: zone.life - input.dt }))
    .filter((zone) => zone.life > 0);
  const walls: TemporaryWallState[] = [];
  for (let index = input.walls.length - 1; index >= 0; index -= 1) {
    const wall = input.walls[index];
    if (wall === undefined) continue;
    const aged = { ...wall, life: wall.life - input.dt };
    if (aged.life <= 0) intents.push({ type: "remove-wall", wallId: aged.id });
    else walls.unshift(aged);
  }

  let nextWallSequence = input.nextWallSequence;
  for (const request of input.wallRequests) {
    const wall: TemporaryWallState = {
      id: `geomancer-wall:${String(nextWallSequence)}`,
      x: request.x - input.tuning.geoWallW / 2,
      y: input.tuning.groundY - input.tuning.geoWallH,
      w: input.tuning.geoWallW,
      h: input.tuning.geoWallH,
      wall: true,
      life: input.tuning.geoWallLife,
      maxLife: input.tuning.geoWallLife,
    };
    nextWallSequence += 1;
    walls.push(wall);
    intents.push(
      { type: "materialize-wall", actorId: request.actorId, wall },
      { type: "fx-ring", x: request.x, y: input.tuning.groundY, radius: 18, color: input.tuning.sludgeColor },
      { type: "clear-wall-request", actorId: request.actorId },
    );
  }

  const playerSlowMultipliers = input.players.map((player, index) => {
    if (player.departed === true) return 1;
    let multiplier = 1;
    const feet = player.y + player.hh;
    for (const zone of slowZones) {
      if (Math.abs(player.x - zone.x) < zone.r && feet >= zone.y - 12) {
        multiplier = Math.min(multiplier, input.tuning.sludgeSlow);
      }
    }
    intents.push(toPlayer(index, [{ type: "set-player-slow", multiplier }]));
    return multiplier;
  });
  return { slowZones, walls, nextWallSequence, playerSlowMultipliers, intents };
}

export interface BossZoneTuning {
  readonly groundY: number;
  readonly defaultWidth: number;
  readonly defaultDamage: number;
  readonly defaultTickCooldown: number;
}

function legacyPositiveFallback(value: number | undefined, fallback: number): number {
  return value === undefined || value === 0 ? fallback : value;
}

/** The boss's zones against every player, in player order: each player standing in one takes its damage. */
export function planBossZoneCollision(
  actors: readonly CombatActorState[],
  players: readonly BossZonePlayerState[],
  tuning: BossZoneTuning,
): readonly CombatEntityIntent[] {
  const boss = actors.find((actor) => actor.isBoss && actor.zones !== undefined && actor.zones.length > 0);
  if (boss === undefined) return [];
  return players.flatMap((player, index) => {
    const hit = player.departed === true ? [] : planBossZoneHit(boss, player, tuning);
    return hit.length === 0 ? [] : [toPlayer(index, hit)];
  });
}

function planBossZoneHit(
  boss: CombatActorState,
  player: BossZonePlayerState,
  tuning: BossZoneTuning,
): readonly CombatEntityIntent[] {
  const onFloor = player.y + player.hh >= tuning.groundY - 8;
  let selected: { damage: number; cooldown: number } | null = null;
  for (const zone of boss.zones ?? []) {
    const halfWidth = legacyPositiveFallback(zone.w, tuning.defaultWidth) / 2;
    if ((zone.fullHeight || onFloor) && zone.on !== false && Math.abs(player.x - zone.x) < halfWidth) {
      selected = {
        damage: zone.dmg ?? tuning.defaultDamage,
        cooldown: legacyPositiveFallback(zone.tickCd, tuning.defaultTickCooldown),
      };
      break;
    }
  }
  if (selected === null || player.hazardT > 0 || player.invulnerable) return [];
  return [
    {
      type: "damage-player",
      damage: selected.damage * player.hazardDmgMult,
      sourceX: boss.x,
      sourceId: boss.id,
      cause: "boss-zone",
      afterAttempt: [{ type: "set-player-hazard-cooldown", seconds: selected.cooldown }],
      onHit: [{ type: "sound", sound: "hurt" }, { type: "lose-style" }],
      onAbsorbed: [{ type: "shield-absorbed" }],
      onRejected: [],
    },
  ];
}
