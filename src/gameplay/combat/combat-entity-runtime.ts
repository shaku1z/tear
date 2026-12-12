import { createProjectedSupportWorkspace, resolveProjectedSupportAuras } from "./support-aura-resolver";
import { resolveWorldHazards, type WorldHazardTuning } from "./world-hazard-resolver";
import {
  planBomberDeathExplosion,
  planBossZoneCollision,
  planProjectileCollisions,
  resolveProjectileCurves,
  resolveSpecialProjectiles,
} from "./combat-entity-resolver";
import type {
  CombatActorState,
  CombatEntityIntent,
  ProjectilePatch,
  ProjectileState,
  SlowZoneState,
  SupportTuning,
} from "./combat-entity-contracts";
import { isObject } from "../../domain/records";

export interface LiveCombatEntity {
  id?: string;
  kind?: string;
  x: number;
  y: number;
  radius?: number;
  color?: string;
  hp?: number;
  maxHp?: number;
  dead: boolean;
  dying?: boolean;
  spawnT?: number;
  stun?: number;
  /** The player this enemy acts on (`pickEnemyTarget`); absent in solo. */
  targetPlayer?: number;
  isBoss?: boolean;
  isBomber?: boolean;
  supportType?: "priest" | "herald" | "mender" | "anchor";
  range?: number;
  bonded?: LiveCombatEntity | null;
  zones?: CombatActorState["zones"];
  links?: LiveCombatEntity[];
  buffs?: string[];
  auraDR?: number;
  auraDmg?: number;
  auraSpeed?: number;
  auraHaste?: number;
  tetherDR?: number;
  anchored?: boolean;
  /** Held by a root (see `setRooted` on the enemy base); it stays anchored whatever the supports decide. */
  rooted?: boolean;
  wallRequest?: { x: number } | null;
  firstPlayerDamageAt?: number | null;
  damageTakenMult?(): number;
  vx: number;
  vy: number;
  r?: number;
  family?: string;
  sweeperState?: string | null;
  onCountered?(projectile: LiveCombatEntity): void;
  owner?: unknown;
  sourceEnemy?: unknown;
  deflected?: boolean;
  /** The slot of the player this shot works for: who fired or turned it (`recordCredit`). */
  shotBy?: number;
  perfect?: boolean;
  deflectDmg?: number;
  pierce?: boolean;
  pierced?: ReadonlySet<unknown> | null;
  unparryable?: boolean;
  dmg?: number | null;
  root?: number;
  curve?: boolean;
  curved?: boolean;
  curveT?: number;
  bomb?: boolean;
  mud?: boolean;
  mine?: boolean;
  armed?: boolean;
  armT?: number;
  life?: number;
  playerOwned?: boolean;
  weaponId?: string | null;
  attackId?: number;
  throwId?: number;
  remote?: boolean;
  secondary?: boolean;
  hit?(damage: number, dx: number, dy: number): number;
  deflect?(dx: number, dy: number, speed: number, perfect: boolean, deflectBoost: number, by: number): void;
  counterSweeper?(method: string, dx: number, dy: number, speed: number, by: number): boolean;
  shatterSweeper?(reason: string): void;
}

export interface LiveCombatPlayer {
  readonly departed?: boolean;
  x: number;
  y: number;
  hw: number;
  hh: number;
  rootT: number;
  hazardT: number;
  slowMult: number;
  shield: number;
  maxShield: number;
  invulnerable?: boolean;
  hazardDmgMult: number;
  dashTimer: number;
  dashX: number;
  dashY: number;
  facing: number;
  readonly mods: Readonly<{ phaseStep?: unknown }>;
  readonly tuning: Readonly<{ blade: Readonly<{ deflectBoost: number }> }>;
  takeDamage(damage: number, sourceX: number, source: LiveCombatEntity | null): string | false;
}

export interface RuntimeSlowZone extends Omit<SlowZoneState, "id"> {
  id?: string;
}
export interface RuntimeWall {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  wall: true;
  life: number;
  maxLife: number;
}

export interface CombatEntityRuntimeHooks {
  actors(): LiveCombatEntity[];
  projectiles(): LiveCombatEntity[];
  /** The acting player. */
  player(): LiveCombatPlayer;
  /** Every player, in player order. */
  players(): readonly LiveCombatPlayer[];
  /** Runs `step` with one player acting (`asPlayer` in tear-world-context.ts). */
  asPlayer(index: number, step: () => void): void;
  slowZones(): RuntimeSlowZone[];
  setSlowZones(zones: RuntimeSlowZone[]): void;
  walls(): RuntimeWall[];
  setWalls(walls: RuntimeWall[]): void;
  platforms(): unknown[];
  ring(x: number, y: number, radius: number, color: string): void;
  burst(x: number, y: number, dx: number, dy: number, count: number, color: string): void;
  explode(x: number, y: number, color: string, scale: number): void;
  fxFlash(x: number, y: number, radius: number, color: string): void;
  floater(x: number, y: number, text: string, big: boolean, color?: string): void;
  shake(amount: number): void;
  flash(amount: number): void;
  sound(cue: "boom" | "hurt" | "deflect"): void;
  loseStyle(): void;
  shieldAbsorbed(): void;
  addStyle(style: "deflect"): void;
  dashDodge(projectile: LiveCombatEntity | null): void;
  maxStat(stat: string, value: number): void;
  checkAchievements(): void;
  noteFirstDamage(enemy: LiveCombatEntity, first: boolean): void;
  reflectedHit(enemy: LiveCombatEntity, projectile: LiveCombatEntity | null, source: LiveCombatEntity | null): void;
  bossHit(enemy: LiveCombatEntity): void;
  onKill(enemy: LiveCombatEntity, cause: string): void;
  weaponProjectileHit?(
    projectile: LiveCombatEntity,
    enemy: LiveCombatEntity,
    hit: Readonly<{
      damage: number;
      dx: number;
      dy: number;
      weaponId: string;
      attackId: number;
      throwId: number;
      remote: boolean;
      secondary: boolean;
    }>,
  ): void;
  projectileHit?(projectile: LiveCombatEntity, enemy: LiveCombatEntity): void;
  areaDamage(x: number, y: number, radius: number, damage: number, playerOwned: boolean): number;
}

export interface CombatEntityIdentityState {
  readonly nextEntityId: number;
  readonly nextWallSequence: number;
  readonly nextSlowZoneSequence: number;
  readonly claimedIds: readonly string[];
}

export interface ProjectilePhaseTuning {
  projectileDamage: number;
  projectileSpeed: number;
  deflectDamageMultiplier: number;
  runDamageMultiplier: number;
  parryStun: boolean;
  aegisParry: boolean;
  sparkCount: number;
  deflectedColor: string;
  rootColor: string;
  shakeBig: number;
  shakeSmall: number;
  achievementTracking: boolean;
  groundY: number;
  mineTrigger: number;
  blastRadius: number;
  blastDamage: number;
  sludgeZoneRadius: number;
  sludgeZoneLife: number;
  bomberColor: string;
  perfectColor: string;
  sludgeColor: string;
  flashParry: number;
  enemyShotColor: string;
}
export interface BossZonePhaseTuning {
  groundY: number;
  defaultWidth: number;
  defaultDamage: number;
  defaultTickCooldown: number;
}

const patchKeys = ["x", "y", "vx", "vy", "dead", "curved", "curveT", "armed", "armT", "life"] as const;
function legacyZero(value: number | undefined): number {
  return value === undefined || value === 0 || Number.isNaN(value) ? 0 : value;
}
function isDead(entity: LiveCombatEntity): boolean {
  return entity.dead;
}
type MutableActorSnapshot = { -readonly [Key in keyof CombatActorState]: CombatActorState[Key] };

export class CombatEntityRuntime {
  readonly #hooks: CombatEntityRuntimeHooks;
  #ids = new WeakMap<object, string>();
  readonly #claimedIds = new Set<string>();
  readonly #supportObjects = new Map<string, LiveCombatEntity>();
  readonly #supportSnapshots: CombatActorState[] = [];
  readonly #supportWorkspace = createProjectedSupportWorkspace();
  #nextEntityId = 1;
  #nextWallSequence = 1;
  #nextSlowZoneSequence = 1;
  /** The slot of the player an `as-player` intent runs as: who turns a shot inside it. */
  #acting = 0;

  constructor(hooks: CombatEntityRuntimeHooks) {
    this.#hooks = hooks;
  }
  get nextSlowZoneSequence(): number {
    return this.#nextSlowZoneSequence;
  }
  set nextSlowZoneSequence(value: number) {
    this.#nextSlowZoneSequence = value;
  }

  /** Starts a new run with a fresh deterministic actor-identity namespace. */
  resetIdentity(): void {
    this.#ids = new WeakMap<object, string>();
    this.#claimedIds.clear();
    this.#supportObjects.clear();
    this.#supportSnapshots.length = 0;
    this.#supportWorkspace.byId.clear();
    this.#supportWorkspace.intents.length = 0;
    this.#nextEntityId = 1;
    this.#nextWallSequence = 1;
    this.#nextSlowZoneSequence = 1;
  }

  captureIdentityState(): CombatEntityIdentityState {
    return Object.freeze({
      nextEntityId: this.#nextEntityId,
      nextWallSequence: this.#nextWallSequence,
      nextSlowZoneSequence: this.#nextSlowZoneSequence,
      claimedIds: Object.freeze([...this.#claimedIds].sort()),
    });
  }

  restoreIdentityState(state: CombatEntityIdentityState): void {
    if (
      ![state.nextEntityId, state.nextWallSequence, state.nextSlowZoneSequence].every(
        (value) => Number.isSafeInteger(value) && value >= 1,
      )
    ) {
      throw new RangeError("combat entity identity counters must be positive safe integers");
    }
    this.#nextEntityId = state.nextEntityId;
    this.#nextWallSequence = state.nextWallSequence;
    this.#nextSlowZoneSequence = state.nextSlowZoneSequence;
    this.#claimedIds.clear();
    for (const id of state.claimedIds) this.#claimedIds.add(id);
  }

  id(entity: object & { id?: string }, prefix: string): string {
    if (typeof entity.id === "string" && (prefix === "wall" || prefix === "zone")) return entity.id;
    let id = this.#ids.get(entity);
    if (!id) {
      do {
        id = `${prefix}:${String(this.#nextEntityId)}`;
        this.#nextEntityId += 1;
      } while (this.#claimedIds.has(id));
      this.#ids.set(entity, id);
      this.#claimedIds.add(id);
    }
    return id;
  }

  bindId(entity: object, id: string): void {
    if (!/^(?:enemy|projectile):[1-9][0-9]*$/u.test(id)) throw new RangeError(`invalid combat entity id: ${id}`);
    const existing = this.#ids.get(entity);
    if (existing !== undefined && existing !== id) throw new TypeError(`entity is already bound to ${existing}`);
    this.#ids.set(entity, id);
    this.#claimedIds.add(id);
    const sequence = Number.parseInt(id.slice(id.indexOf(":") + 1), 10);
    this.#nextEntityId = Math.max(this.#nextEntityId, sequence + 1);
  }

  actorSnapshots(objects: Map<string, LiveCombatEntity>): CombatActorState[] {
    return this.#hooks.actors().map((actor) => {
      const id = this.id(actor, "enemy");
      objects.set(id, actor);
      if (actor.bonded) objects.set(this.id(actor.bonded, "enemy"), actor.bonded);
      return {
        id,
        kind: actor.kind ?? "enemy",
        x: actor.x,
        y: actor.y,
        radius: actor.radius ?? 0,
        color: actor.color,
        hp: actor.hp ?? 0,
        maxHp: actor.maxHp ?? 0,
        dead: actor.dead,
        dying: !!actor.dying,
        spawnT: actor.spawnT ?? 0,
        stun: legacyZero(actor.stun),
        isBoss: !!actor.isBoss,
        isBomber: !!actor.isBomber,
        supportType: actor.supportType,
        range: actor.range,
        bondedId: actor.bonded ? this.id(actor.bonded, "enemy") : null,
        zones: actor.zones,
        ...(actor.targetPlayer === undefined ? {} : { targetPlayer: actor.targetPlayer }),
      } as CombatActorState;
    });
  }

  projectileSnapshots(objects: Map<string, LiveCombatEntity>): ProjectileState[] {
    return this.#hooks.projectiles().map((projectile) => {
      const id = this.id(projectile, "projectile");
      objects.set(id, projectile);
      const owner = isCombatEntity(projectile.owner) ? projectile.owner : null;
      const sourceEnemy = isCombatEntity(projectile.sourceEnemy) ? projectile.sourceEnemy : null;
      const ownerId = owner ? this.id(owner, "enemy") : null;
      const sourceEnemyId = sourceEnemy ? this.id(sourceEnemy, "enemy") : null;
      if (ownerId && owner) objects.set(ownerId, owner);
      if (sourceEnemyId && sourceEnemy) objects.set(sourceEnemyId, sourceEnemy);
      return {
        id,
        x: projectile.x,
        y: projectile.y,
        vx: projectile.vx,
        vy: projectile.vy,
        r: projectile.r ?? 0,
        dead: projectile.dead,
        family: projectile.family,
        sweeperState: projectile.sweeperState,
        hasCounteredCallback: typeof projectile.onCountered === "function",
        ownerId,
        sourceEnemyId,
        deflected: !!projectile.deflected,
        perfect: !!projectile.perfect,
        deflectDmg: projectile.deflectDmg ?? 0,
        pierce: !!projectile.pierce,
        piercedIds: new Set(
          projectile.pierced
            ? Array.from(projectile.pierced)
                .filter(isObject)
                .map((enemy) => this.id(enemy, "enemy"))
            : [],
        ),
        unparryable: !!projectile.unparryable,
        dmg: projectile.dmg,
        root: legacyZero(projectile.root),
        curve: !!projectile.curve,
        curved: !!projectile.curved,
        curveT: legacyZero(projectile.curveT),
        bomb: !!projectile.bomb,
        mud: !!projectile.mud,
        mine: !!projectile.mine,
        armed: !!projectile.armed,
        armT: legacyZero(projectile.armT),
        life: projectile.life ?? 0,
        playerOwned: !!projectile.playerOwned,
        weaponId: projectile.weaponId ?? null,
        attackId: projectile.attackId ?? 0,
        throwId: projectile.throwId ?? 0,
        remote: !!projectile.remote,
        secondary: !!projectile.secondary,
      } as ProjectileState;
    });
  }

  execute(intents: readonly CombatEntityIntent[], objects: Map<string, LiveCombatEntity>): void {
    for (const intent of intents) this.#executeOne(intent, objects);
  }

  updateSupports(dt: number, tuning: SupportTuning, anchorColor: string): void {
    const objects = this.#supportObjects;
    const result = resolveProjectedSupportAuras(
      this.#projectSupportActors(objects),
      dt,
      tuning,
      anchorColor,
      this.#supportWorkspace,
    );
    for (const state of result.actors) {
      const actor = objects.get(state.id);
      if (!actor) continue;
      actor.hp = state.hp;
      actor.dead = state.dead;
      actor.auraDR = state.auraDR;
      actor.auraDmg = state.auraDmg;
      actor.auraSpeed = state.auraSpeed;
      actor.auraHaste = state.auraHaste;
      actor.tetherDR = state.tetherDR;
      actor.anchored = state.anchored || actor.rooted === true;
      const buffs = actor.buffs ?? [];
      buffs.length = 0;
      buffs.push(...state.buffs);
      actor.buffs = buffs;
      if (state.kind === "support") {
        const links = actor.links ?? [];
        links.length = 0;
        for (const id of state.links) {
          const linked = objects.get(id);
          if (linked !== undefined) links.push(linked);
        }
        actor.links = links;
      }
      if (state.supportType === "anchor") actor.bonded = state.bondedId ? (objects.get(state.bondedId) ?? null) : null;
    }
    this.execute(result.intents, objects);
  }

  updateWorldHazards(dt: number, tuning: WorldHazardTuning): void {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError("dt must be finite and non-negative");
    const liveZones = this.#hooks.slowZones(),
      liveWalls = this.#hooks.walls(),
      liveActors = this.#hooks.actors();
    if (
      liveZones.length === 0 &&
      liveWalls.length === 0 &&
      !liveActors.some((actor) => actor.wallRequest !== null && actor.wallRequest !== undefined)
    ) {
      this.#bindActorIdentities(liveActors);
      for (const player of this.#hooks.players()) player.slowMult = 1;
      return;
    }
    const objects = new Map<string, LiveCombatEntity>(),
      wallById = new Map<string, RuntimeWall>();
    const actors = this.actorSnapshots(objects);
    const zones = liveZones.map((zone) => ({ ...zone, id: zone.id ?? this.id(zone, "zone") }));
    const walls = liveWalls.map((wall) => {
      const id = wall.id ?? this.id(wall, "wall");
      wallById.set(id, wall);
      return { ...wall, id };
    });
    const wallRequests = actors.flatMap((state) => {
      const actor = objects.get(state.id);
      return actor?.wallRequest ? [{ actorId: state.id, x: actor.wallRequest.x }] : [];
    });
    const result = resolveWorldHazards({
      dt,
      slowZones: zones,
      walls,
      wallRequests,
      nextWallSequence: this.#nextWallSequence,
      players: this.#hooks
        .players()
        .map((player) => ({ departed: player.departed === true, x: player.x, y: player.y, hh: player.hh })),
      tuning,
    });
    this.#nextWallSequence = result.nextWallSequence;
    this.#hooks.setSlowZones(result.slowZones.map((zone) => ({ ...zone })));
    for (const state of result.walls) {
      const wall = wallById.get(state.id);
      if (wall) wall.life = state.life;
    }
    for (const intent of result.intents) {
      if (intent.type === "remove-wall") {
        const wall = wallById.get(intent.wallId);
        if (!wall) continue;
        const platforms = this.#hooks.platforms(),
          index = platforms.indexOf(wall);
        if (index >= 0) platforms.splice(index, 1);
        this.#hooks.setWalls(this.#hooks.walls().filter((candidate) => candidate !== wall));
      } else if (intent.type === "materialize-wall") {
        const wall = { ...intent.wall };
        this.#hooks.platforms().push(wall);
        this.#hooks.setWalls([...this.#hooks.walls(), wall]);
      } else this.execute([intent], objects);
    }
  }

  resolveBossZones(tuning: BossZonePhaseTuning): void {
    const actors = this.#hooks.actors();
    if (!actors.some((actor) => actor.isBoss && actor.zones !== undefined && actor.zones.length > 0)) {
      this.#bindActorIdentities(actors);
      return;
    }
    const objects = new Map<string, LiveCombatEntity>();
    this.execute(
      planBossZoneCollision(
        this.actorSnapshots(objects),
        this.#hooks.players().map((player) => ({
          departed: player.departed === true,
          x: player.x,
          y: player.y,
          hw: player.hw,
          hh: player.hh,
          invulnerable: !!player.invulnerable,
          hazardT: player.hazardT,
          hazardDmgMult: player.hazardDmgMult,
        })),
        tuning,
      ),
      objects,
    );
  }

  resolveProjectilePhases(dt: number, tuning: ProjectilePhaseTuning): void {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError("dt must be finite and non-negative");
    const players = this.#hooks.players();
    {
      const objects = new Map<string, LiveCombatEntity>(),
        actors = this.actorSnapshots(objects);
      this.execute(
        planProjectileCollisions({
          projectiles: this.projectileSnapshots(objects),
          actors,
          players: players.map((player) => ({
            departed: player.departed === true,
            x: player.x,
            y: player.y,
            hw: player.hw,
            hh: player.hh,
            dashTimer: player.dashTimer,
            dashX: player.dashX,
            dashY: player.dashY,
            facing: player.facing,
            phaseStep: !!player.mods.phaseStep,
            deflectBoost: player.tuning.blade.deflectBoost,
          })),
          tuning,
        }),
        objects,
      );
    }
    if (this.#hooks.projectiles().some((projectile) => !projectile.dead && projectile.curve && !projectile.curved)) {
      const objects = new Map<string, LiveCombatEntity>();
      this.execute(
        resolveProjectileCurves({
          projectiles: this.projectileSnapshots(objects),
          actors: this.actorSnapshots(objects),
          players: players.map((player) => ({ departed: player.departed === true, x: player.x, y: player.y })),
          dt,
          defaultSpeed: tuning.projectileSpeed,
          enemyShotColor: tuning.enemyShotColor,
        }),
        objects,
      );
    }
    if (
      this.#hooks
        .projectiles()
        .some(
          (projectile) =>
            !projectile.dead && (projectile.bomb === true || projectile.mud === true || projectile.mine === true),
        )
    ) {
      const objects = new Map<string, LiveCombatEntity>(),
        actors = this.actorSnapshots(objects);
      const result = resolveSpecialProjectiles({
        projectiles: this.projectileSnapshots(objects),
        actors,
        players: players.map((player) => ({
          departed: player.departed === true,
          x: player.x,
          y: player.y,
          hw: player.hw,
          hh: player.hh,
        })),
        dt,
        tuning,
        achievementTracking: tuning.achievementTracking,
        nextSlowZoneSequence: this.#nextSlowZoneSequence,
      });
      this.#nextSlowZoneSequence = result.nextSlowZoneSequence;
      this.execute(result.intents, objects);
    }
  }

  resolveBomberDeaths(tuning: ProjectilePhaseTuning): void {
    const players = this.#hooks.players();
    for (const enemy of this.#hooks.actors()) {
      if (!enemy.dead || !enemy.isBomber || Reflect.get(enemy, "blasted") === true) continue;
      Reflect.set(enemy, "blasted", true);
      const objects = new Map<string, LiveCombatEntity>(),
        actors = this.actorSnapshots(objects),
        id = this.id(enemy, "enemy");
      const bomber = actors.find((actor) => actor.id === id);
      if (bomber)
        this.execute(
          planBomberDeathExplosion(
            bomber,
            players.map((player) => ({ departed: player.departed === true, x: player.x, y: player.y, hw: player.hw })),
            tuning,
            tuning.achievementTracking,
          ),
          objects,
        );
    }
  }

  #bindActorIdentities(actors: readonly LiveCombatEntity[]): void {
    for (const actor of actors) {
      this.id(actor, "enemy");
      if (actor.bonded) this.id(actor.bonded, "enemy");
    }
  }

  #projectSupportActors(objects: Map<string, LiveCombatEntity>): CombatActorState[] {
    objects.clear();
    const source = this.#hooks.actors(),
      snapshots = this.#supportSnapshots;
    for (let index = 0; index < source.length; index += 1) {
      const actor = source[index];
      if (actor === undefined) throw new TypeError("combat actor collection must be dense");
      const id = this.id(actor, "enemy");
      objects.set(id, actor);
      const bondedId = actor.bonded ? this.id(actor.bonded, "enemy") : null;
      if (bondedId !== null && actor.bonded) objects.set(bondedId, actor.bonded);
      let snapshot = snapshots[index] as MutableActorSnapshot | undefined;
      if (snapshot === undefined) {
        snapshot = { id, kind: "enemy", x: 0, y: 0, radius: 0, hp: 0, maxHp: 0, dead: false, spawnT: 0, stun: 0 };
        snapshots[index] = snapshot;
      }
      snapshot.id = id;
      snapshot.kind = actor.kind ?? "enemy";
      snapshot.x = actor.x;
      snapshot.y = actor.y;
      snapshot.radius = actor.radius ?? 0;
      if (actor.color === undefined) delete snapshot.color;
      else snapshot.color = actor.color;
      snapshot.hp = actor.hp ?? 0;
      snapshot.maxHp = actor.maxHp ?? 0;
      snapshot.dead = actor.dead;
      snapshot.dying = !!actor.dying;
      snapshot.spawnT = actor.spawnT ?? 0;
      snapshot.stun = legacyZero(actor.stun);
      snapshot.isBoss = !!actor.isBoss;
      snapshot.isBomber = !!actor.isBomber;
      if (actor.supportType === undefined) delete snapshot.supportType;
      else snapshot.supportType = actor.supportType;
      if (actor.range === undefined) delete snapshot.range;
      else snapshot.range = actor.range;
      snapshot.bondedId = bondedId;
      if (actor.zones === undefined) delete snapshot.zones;
      else snapshot.zones = actor.zones;
    }
    snapshots.length = source.length;
    return snapshots;
  }

  #patch(
    projectile: LiveCombatEntity | null,
    patch: ProjectilePatch | undefined,
    objects: Map<string, LiveCombatEntity>,
  ): void {
    if (!projectile || !patch) return;
    for (const key of patchKeys) if (patch[key] !== undefined) Object.assign(projectile, { [key]: patch[key] });
    if (patch.piercedIds)
      projectile.pierced = new Set(
        Array.from(patch.piercedIds, (id) => objects.get(id)).filter(
          (item): item is LiveCombatEntity => item !== undefined,
        ),
      );
  }

  #executeOne(intent: CombatEntityIntent, objects: Map<string, LiveCombatEntity>): void {
    const h = this.#hooks,
      projectile = "projectileId" in intent ? (objects.get(intent.projectileId) ?? null) : null;
    if (intent.type === "fx-ring") h.ring(intent.x, intent.y, intent.radius, intent.color);
    else if (intent.type === "fx-burst") h.burst(intent.x, intent.y, intent.dx, intent.dy, intent.count, intent.color);
    else if (intent.type === "fx-explode") h.explode(intent.x, intent.y, intent.color, intent.scale);
    else if (intent.type === "fx-flash") h.fxFlash(intent.x, intent.y, intent.radius, intent.color);
    else if (intent.type === "floater") h.floater(intent.x, intent.y, intent.text, intent.big, intent.color);
    else if (intent.type === "shake") h.shake(intent.amount);
    else if (intent.type === "flash") h.flash(intent.amount);
    else if (intent.type === "sound") h.sound(intent.sound);
    else if (intent.type === "lose-style") h.loseStyle();
    else if (intent.type === "shield-absorbed") h.shieldAbsorbed();
    else if (intent.type === "add-style") h.addStyle(intent.style);
    else if (intent.type === "dash-dodge") h.dashDodge(projectile);
    else if (intent.type === "set-player-root") h.player().rootT = intent.seconds;
    else if (intent.type === "set-player-hazard-cooldown") h.player().hazardT = intent.seconds;
    else if (intent.type === "set-player-slow") h.player().slowMult = intent.multiplier;
    else if (intent.type === "projectile-patch") this.#patch(projectile, intent.patch, objects);
    else if (intent.type === "deflect-projectile") {
      projectile?.deflect?.(intent.dx, intent.dy, intent.speed, false, intent.deflectBoost, this.#acting);
    } else if (intent.type === "counter-sweeper") {
      projectile?.counterSweeper?.(intent.method, intent.dx, intent.dy, intent.speed, this.#acting);
    } else if (intent.type === "shatter-sweeper") projectile?.shatterSweeper?.(intent.reason);
    else if (intent.type === "sweeper-countered-callback") projectile?.onCountered?.(projectile);
    else if (intent.type === "add-slow-zone") h.setSlowZones([...h.slowZones(), { ...intent.zone }]);
    else if (intent.type === "clear-wall-request") {
      const actor = objects.get(intent.actorId);
      if (actor) actor.wallRequest = null;
    } else if (intent.type === "achievement-max") h.maxStat(intent.stat, intent.value);
    else if (intent.type === "achievement-check") h.checkAchievements();
    else if (intent.type === "damage-player") this.#damagePlayer(intent, projectile, objects);
    else if (intent.type === "damage-enemy")
      this.#forShooter(projectile, () => {
        this.#damageEnemy(intent, projectile, objects);
      });
    else if (intent.type === "weapon-projectile-hit") {
      const enemy = objects.get(intent.enemyId);
      if (projectile && enemy && !enemy.dead && !enemy.dying)
        this.#forShooter(projectile, () => {
          if (h.weaponProjectileHit) h.weaponProjectileHit(projectile, enemy, intent);
          else enemy.hit?.(intent.damage, intent.dx, intent.dy);
        });
    } else if (intent.type === "damage-enemy-aoe")
      this.#forShooter(intent.sourceId ? (objects.get(intent.sourceId) ?? null) : null, () => {
        this.#damageArea(intent, objects);
      });
    else if (intent.type === "as-player")
      this.#asPlayer(intent.player, () => {
        this.execute(intent.intents, objects);
      });
  }

  #asPlayer(index: number, step: () => void): void {
    const before = this.#acting;
    this.#acting = index;
    try {
      this.#hooks.asPlayer(index, step);
    } finally {
      this.#acting = before;
    }
  }

  /**
   * What a player's shot does to enemies runs as that player (the credit rule, `recordCredit`), so a kill by
   * a shot they fired or turned is theirs. A blast with no shot behind it runs as whoever acts.
   */
  #forShooter(shot: LiveCombatEntity | null, step: () => void): void {
    if (shot === null) step();
    else this.#asPlayer(shot.shotBy ?? 0, step);
  }

  #damagePlayer(
    intent: Extract<CombatEntityIntent, { type: "damage-player" }>,
    projectile: LiveCombatEntity | null,
    objects: Map<string, LiveCombatEntity>,
  ): void {
    const outcome = this.#hooks
      .player()
      .takeDamage(intent.damage, intent.sourceX, intent.sourceId ? (objects.get(intent.sourceId) ?? null) : null);
    if (outcome && projectile && intent.acceptedProjectilePatch)
      this.#patch(projectile, intent.acceptedProjectilePatch, objects);
    if (intent.afterAttempt) this.execute(intent.afterAttempt, objects);
    this.execute(
      outcome === "hit" ? intent.onHit : outcome === "absorbed" ? intent.onAbsorbed : intent.onRejected,
      objects,
    );
  }

  #damageEnemy(
    intent: Extract<CombatEntityIntent, { type: "damage-enemy" }>,
    projectile: LiveCombatEntity | null,
    objects: Map<string, LiveCombatEntity>,
  ): void {
    const enemy = objects.get(intent.enemyId);
    if (!enemy || enemy.dead || enemy.dying || !enemy.hit) return;
    const first = enemy.firstPlayerDamageAt == null;
    enemy.hit(intent.damage, intent.dx, intent.dy);
    this.#hooks.noteFirstDamage(enemy, first);
    this.#hooks.reflectedHit(enemy, projectile, intent.sourceId ? (objects.get(intent.sourceId) ?? null) : null);
    if (projectile) this.#hooks.projectileHit?.(projectile, enemy);
    if (intent.achievementTracking) this.#hooks.bossHit(enemy);
    if (intent.parryStun > 0 && !enemy.isBoss) enemy.stun = Math.max(enemy.stun ?? 0, intent.parryStun);
    if (isDead(enemy)) {
      this.#hooks.onKill(enemy, intent.perfect ? "skill" : "");
      if (intent.perfect && intent.aegisParry) {
        const player = this.#hooks.player();
        player.shield = Math.min(player.shield + 1, player.maxShield);
      }
    }
  }

  #damageArea(
    intent: Extract<CombatEntityIntent, { type: "damage-enemy-aoe" }>,
    objects: Map<string, LiveCombatEntity>,
  ): void {
    const kills = this.#hooks.areaDamage(intent.x, intent.y, intent.radius, intent.damage, intent.playerOwned);
    if (intent.achievement?.kind === "deflected-bomb") {
      const minimum = intent.achievement.minimumKills;
      if (kills >= (minimum === undefined || minimum === 0 || Number.isNaN(minimum) ? Infinity : minimum))
        this.#hooks.maxStat("bombMultikill", kills);
      if ((intent.achievement.bomberIds ?? []).some((id) => objects.get(id)?.dead)) {
        this.#hooks.maxStat("bombDeflectKills", 1);
        this.#hooks.checkAchievements();
      }
    } else if (intent.achievement?.kind === "bomber-betrayal" && kills > 0) {
      this.#hooks.maxStat("bomberBetrayal", kills);
      this.#hooks.checkAchievements();
    }
  }
}

function isCombatEntity(value: unknown): value is LiveCombatEntity {
  return isObject(value) && "x" in value && "y" in value && "vx" in value && "vy" in value && "dead" in value;
}
