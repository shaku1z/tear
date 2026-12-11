// Draft upgrades. UPGRADES (unique:false) stack and can be drafted again; UNIQUE ABILITIES (unique:true) are owned
// once. An upgrade changes its owner's own tuning and player, sets flags on their `mods` or binds their hooks.

import type { CONFIG as GAME_CONFIG } from "../config/game-config";
import type { PlayerTuning, StatusTuning } from "../config/player-tuning";
import { bindUpgradeHook } from "./upgrade-hooks";

export type UpgradeCategory = "offense" | "throw" | "parry" | "mobility" | "resilience" | "utility";

export interface UpgradePlayerPort {
  /** This player's slot in the world's players list (`recordCredit`). */
  readonly slot: number;
  maxHp: number;
  maxDashCharges: number;
  dashCharges: number;
  dashCd: number;
  afterimageDuration: number;
  afterimageSpeedMult: number;
  hardTurnStacks: number;
  guardT: number;
  maxShield: number;
  abilityRevives: number;
  tempoStk: number;
  tempoT: number;
  iframe: number;
  heal(amount: number): void;
}

export interface UpgradeBladePort {
  channelMods: {
    throwPower: number;
    throwSpeed: number;
    remoteRange: number;
    secondaryPower: number;
    returnSpeed: number;
    controlDuration: number;
  };
  throwSizeMult: number;
  freeRecall: boolean;
}

export interface UpgradeEnemyPort {
  readonly x: number;
  readonly y: number;
  readonly dead: boolean;
  readonly isBoss?: boolean;
  stun: number;
  markT: number;
  enraged: boolean;
  cfg?: { breakSpeed?: number };
  applyBleed?(stacks: number, status: StatusTuning, by: number): void;
  applyMark?(status: StatusTuning): void;
}

export interface UpgradeEvent {
  x: number;
  y: number;
  cause: string;
  player: UpgradePlayerPort;
  enemy?: UpgradeEnemyPort;
  sourceEnemy?: UpgradeEnemyPort;
  enemies: readonly UpgradeEnemyPort[];
  cleanElimination: boolean;
  fx: {
    explode(x: number, y: number, color: string, scale: number): void;
    ring(x: number, y: number, radius: number, color: string): void;
  };
  dealAoE(x: number, y: number, radius: number, damage: number): void;
  dischargeStormbank?(mods: UpgradeMods): void;
  addOverrunStack?(mods: UpgradeMods): void;
  applySever?(enemy: UpgradeEnemyPort, tier: number): void;
}

export type UpgradeEventHandler = (event: UpgradeEvent) => void;

export interface UpgradeMods {
  weaponId?: string;
  onHit: UpgradeEventHandler[];
  onSwingHit: UpgradeEventHandler[];
  onKill: UpgradeEventHandler[];
  onParry: UpgradeEventHandler[];
  onPerfectParry: UpgradeEventHandler[];
  onSlam: UpgradeEventHandler[];
  onDashStart: UpgradeEventHandler[];
  onDashContact: UpgradeEventHandler[];
  onThrowLaunch: UpgradeEventHandler[];
  onThrowResolve: UpgradeEventHandler[];
  onThrowSecondary: UpgradeEventHandler[];
  onReturnHit: UpgradeEventHandler[];
  onWeaponCatch: UpgradeEventHandler[];
  onEnemyFirstDamaged: UpgradeEventHandler[];
  onEnemyDeath: UpgradeEventHandler[];
  onSkillKill: UpgradeEventHandler[];
  onReflectedHit: UpgradeEventHandler[];
  owned: Record<string, number>;
  ownedList: string[];
  throwRamp: number;
  deflectPierce: boolean;
  deflectSplit: boolean;
  airBonus: number;
  tempest: boolean;
  stormRecall: boolean;
  phantomDash: number;
  berserk: boolean;
  lifesteal: number;
  parryGuard: boolean;
  flowGuard: boolean;
  slamShield: boolean;
  bloodrite: boolean;
  phaseStep: boolean;
  crater: boolean;
  aerialRave: number;
  ricochet: boolean;
  vortexRecall: boolean;
  slipstream: boolean;
  tier: Record<string, number>;
  stormMult: number;
  killHeal: number;
  bloodGuard: boolean;
  flowRegen: boolean;
  aegisParry: boolean;
  shieldBurst: boolean;
  razorStun: boolean;
  stormBurst: boolean;
  phantomRefund: boolean;
  bleedHit: number;
  bleedDetonate: boolean;
  bleedNova: boolean;
  sunderHit: boolean;
  sunderShatter: boolean;
  sunderSpread: boolean;
  impale: number;
  impaleAll: boolean;
  impaleRecall: boolean;
  tempo: number;
  tempoMax: number;
  tempoSurge: boolean;
  backlash: number;
  backlashMark: boolean;
  backlashSurge: boolean;
  cinder: boolean;
  cinderSlow: boolean;
  cinderNova: boolean;
  concussive: number;
  concStun: boolean;
  concRefund: boolean;
  parryStun: boolean;
  waveHeal: number;
  reservePick: boolean;
  draftRerolls: number;
  expandedDraft: boolean;
  overdrive: number;
  secondPass: number;
  remoteLink: boolean;
  redirect: boolean;
  capture: number;
  collapse: boolean;
  stormbank: number;
  stormCharges: number;
  stormEchoes: { x: number; y: number; t: number; arcT: number }[];
  overrun: number;
  overrunStacks: number;
  overrunHoldT: number;
  overrunDecayT: number;
  redlineT: number;
  sever: number;
  severPulseLock: boolean;
}

export interface UpgradeApplyContext {
  /** The world's shared tuning: enemies, colours and the upgrade mechanics' constants. */
  config: typeof GAME_CONFIG;
  /** The owner's own tuning, which their upgrades change. */
  tuning: PlayerTuning;
  player: UpgradePlayerPort;
  blade: UpgradeBladePort;
  mods: UpgradeMods;
}

export interface UpgradeTier {
  desc: string;
  apply(context: UpgradeApplyContext): void;
}

export interface UpgradeDefinition {
  id: string;
  name: string;
  unique: boolean;
  cat: UpgradeCategory;
  desc: string;
  rare?: boolean;
  maxStacks?: number;
  tiers?: readonly UpgradeTier[];
  apply(context: UpgradeApplyContext): void;
}

export interface UpgradeRandomPort {
  next(): number;
}

export interface RollUpgradeOptions {
  random: UpgradeRandomPort;
  excludeIds?: readonly string[];
  forceSpecial?: boolean;
}

function newMods(): UpgradeMods {
  return {
    onHit: [],
    onSwingHit: [],
    onKill: [],
    onParry: [],
    onPerfectParry: [],
    onSlam: [],
    onDashStart: [],
    onDashContact: [],
    // normalized combat-event hooks (Weapons WA1) — abilities subscribe here; weapons
    // and the combat loop emit. Kept as arrays so `fire()` works uniformly.
    onThrowLaunch: [],
    onThrowResolve: [],
    onThrowSecondary: [],
    onReturnHit: [],
    onWeaponCatch: [],
    onEnemyFirstDamaged: [],
    onEnemyDeath: [],
    onSkillKill: [],
    onReflectedHit: [],
    owned: {},
    ownedList: [],
    // unique-ability flags, read by the combat loop:
    throwRamp: 0, // per-pierce damage/speed ramp on a thrown blade
    deflectPierce: false, // deflected shots pass through enemies
    deflectSplit: false, // deflected shots split into 3 bouncing shards
    airBonus: 0, // +damage fraction while airborne (Air Superiority)
    tempest: false, // empowered updraft launches nearby enemies too
    stormRecall: false, // legacy save flag backing Second Pass
    phantomDash: 0, // dash damages enemies you pass through (dmg amount)
    berserk: false, // +25% damage while below half HP
    // ---- resilience (healing rework): survivability earned through skill ----
    lifesteal: 0, // Vampiric Edge: HP per swing (capped per-swing in the loop)
    parryGuard: false, // Riposte: damage-reduction window after a perfect parry
    flowGuard: false, // Flow Guard: damage reduction while the trick rank is high
    slamShield: false, // Aegis: slam kills grant a one-hit absorb pip
    bloodrite: false, // Bloodrite: skill kills heal a little HP
    // ---- skill-expression abilities ----
    phaseStep: false, // Phase Step: dashing through a shot deflects it
    crater: false, // Crater: empowered Power Slams erupt in a scaling shockwave
    aerialRave: 0, // Aerial Rave: swing damage grows the longer you stay airborne
    // ---- reworked throw / dash kit ----
    ricochet: false, // legacy save flag backing Redirect
    vortexRecall: false, // legacy save flag backing Collapse
    slipstream: false, // Slipstream: +damage briefly after a dash ends
    // ---- ability tiers (evolved on boss kills) ----
    tier: {}, // id -> current tier (1 when acquired, up to 3)
    stormMult: 1.85,
    killHeal: 0,
    bloodGuard: false,
    flowRegen: false,
    aegisParry: false,
    shieldBurst: false,
    razorStun: false,
    stormBurst: false,
    phantomRefund: false,
    // ---- new Special abilities (status-effect kit) ----
    bleedHit: 0,
    bleedDetonate: false,
    bleedNova: false,
    sunderHit: false,
    sunderShatter: false,
    sunderSpread: false,
    impale: 0,
    impaleAll: false,
    impaleRecall: false,
    tempo: 0,
    tempoMax: 1,
    tempoSurge: false,
    backlash: 0, // Backlash: counter-shock damage on a perfect parry (0 = off)
    backlashMark: false, // Backlash T2: the shock also MARKS
    backlashSurge: false, // Backlash T3: bigger shock + brief invulnerability
    cinder: false, // Cinder Trail: dashing ignites enemies you pass (BURN)
    cinderSlow: false, // Cinder T2: hotter burn that also slows
    cinderNova: false, // Cinder T3: a burning enemy's death erupts in fire
    concussive: 0, // Concussive Dash: shockwave damage when a dash ends (0 = off)
    concStun: false, // Concussive T2: the shockwave stuns
    concRefund: false, // Concussive T3: a dash that catches 2+ enemies refunds itself
    parryStun: false, // Backfire (parry unique): reflected shots stun what they strike
    waveHeal: 0, // Bulwark (resilience stack): extra HP healed on each wave clear
    reservePick: false, // shop: reserve an unchosen card for the next normal draft
    draftRerolls: 0, // shop: limited rerolls shared across the whole run
    expandedDraft: false, // shop: normal drafts contain four cards
    overdrive: 0,
    secondPass: 0,
    remoteLink: false,
    redirect: false,
    capture: 0,
    collapse: false,
    stormbank: 0,
    stormCharges: 0,
    stormEchoes: [],
    overrun: 0,
    overrunStacks: 0,
    overrunHoldT: 0,
    overrunDecayT: 0,
    redlineT: 0,
    sever: 0,
    severPulseLock: false,
  };
}

const PHANTOM_DAMAGE = [26, 44, 64] as const;
const CONCUSSIVE_DAMAGE = [24, 42, 60] as const;
const BACKLASH_DAMAGE = [26, 44, 70] as const;

const UPGRADES: readonly UpgradeDefinition[] = [
  // ===== stackable upgrades =====
  {
    id: "vitality",
    name: "Vitality",
    unique: false,
    cat: "resilience",
    desc: "+30 max HP, and heal 30.",
    apply: ({ player }) => {
      player.maxHp += 30;
      player.heal(30);
    },
  },
  {
    id: "keen_edge",
    name: "Keen Edge",
    unique: false,
    cat: "offense",
    desc: "+12% swing damage.",
    apply: ({ tuning }) => {
      tuning.blade.damageScale *= 1.12;
      tuning.blade.maxDamage = Math.round(tuning.blade.maxDamage * 1.06);
    },
  },
  {
    id: "fleet",
    name: "Fleet Foot",
    unique: false,
    cat: "mobility",
    desc: "+8% move speed, higher jump.",
    apply: ({ tuning }) => {
      tuning.player.moveSpeed *= 1.08;
      tuning.player.jumpSpeed *= 1.03;
    },
  },
  {
    id: "quick_recovery",
    name: "Quick Recovery",
    unique: false,
    cat: "mobility",
    desc: "-25% dash cooldown.",
    apply: ({ tuning }) => {
      tuning.dash.cooldown *= 0.75;
    },
  },
  {
    id: "long_reach",
    name: "Long Reach",
    unique: false,
    cat: "utility",
    desc: "+ blade reach and length.",
    apply: ({ tuning }) => {
      tuning.blade.aimRadius += 18;
      tuning.blade.length += 8;
      tuning.blade.maxReach += 18;
    },
  },
  {
    id: "heavy_swing",
    name: "Heavy Swing",
    unique: false,
    cat: "offense",
    desc: "+25% knockback, stronger launches.",
    apply: ({ config, tuning }) => {
      config.enemy.knockbackTaken *= 1.25;
      config.ranged.knockbackTaken *= 1.25;
      tuning.blade.launchPower *= 1.1;
    },
  },
  {
    id: "deadly_throw",
    name: "Deadly Throw",
    unique: false,
    cat: "throw",
    desc: "+20% thrown-blade damage, and it flies faster.",
    apply: ({ blade }) => {
      blade.channelMods.throwPower *= 1.2;
      blade.channelMods.throwSpeed *= 1.08;
    },
  },
  {
    id: "vampiric",
    name: "Vampiric Edge",
    unique: false,
    cat: "resilience",
    desc: "Swings trickle back a sliver of HP (once per swing).",
    apply: ({ mods, tuning }) => {
      mods.lifesteal += tuning.resilience.lifestealPerSwing;
    },
  },
  {
    id: "air_superiority",
    name: "Air Superiority",
    unique: false,
    cat: "offense",
    desc: "+15% damage while airborne.",
    apply: ({ mods }) => {
      mods.airBonus += 0.15;
    },
  },
  {
    id: "tough_hide",
    name: "Tough Hide",
    unique: false,
    cat: "resilience",
    desc: "Take 12% less damage.",
    apply: ({ tuning }) => {
      tuning.player.dmgTakenMult *= 0.88;
    },
  },
  {
    id: "air_dash",
    name: "Air Dash",
    unique: true,
    cat: "mobility",
    desc: "Gain a second dash you can use in mid-air. Charges refill when you land.",
    // additive so it STACKS with Aether Step (meta shop) instead of both flat-capping at 2.
    // Safe as +=: unique (picked once per run) and applied to a fresh player (base 1).
    apply: ({ player }) => {
      player.maxDashCharges += 1;
      player.dashCharges = player.maxDashCharges;
    },
  },
  {
    id: "afterimage",
    name: "Afterimage",
    unique: true,
    cat: "mobility",
    desc: "After a dash ends, gain +25% movement speed for 1 second.",
    apply: ({ player }) => {
      player.afterimageDuration = 1;
      player.afterimageSpeedMult = 1.25;
    },
  },
  {
    id: "hard_turn",
    name: "Hard Turn",
    unique: false,
    cat: "mobility",
    desc: "+10% steering authority during the final third of a dash.",
    apply: ({ player }) => {
      player.hardTurnStacks += 1;
    },
  },
  {
    id: "bounty",
    name: "Bounty Hunter",
    unique: false,
    cat: "utility",
    desc: "+15% score from kills.",
    apply: ({ tuning }) => {
      tuning.score.scoreMult *= 1.15;
    },
  },
  {
    id: "glass_cannon",
    name: "Glass Cannon",
    unique: false,
    cat: "offense",
    desc: "+30% ALL damage (swing + throw), but you take +25% more.",
    apply: ({ tuning }) => {
      tuning.blade.damageScale *= 1.3;
      tuning.blade.maxDamage = Math.round(tuning.blade.maxDamage * 1.2);
      tuning.blade.throw.damage *= 1.3;
      tuning.blade.throw.damageFromSpeed *= 1.3;
      tuning.player.dmgTakenMult *= 1.25;
    },
  },

  // ===== unique abilities =====
  // ---- resilience: the healing rework's "earned survivability" set ----
  {
    id: "bloodrite",
    name: "Bloodrite",
    unique: true,
    rare: true,
    cat: "resilience",
    desc: "Slam, spike and perfect-parry kills heal 8 HP.",
    apply: (context) => {
      context.mods.bloodrite = true;
      bindUpgradeHook("bloodrite", context);
    },
    tiers: [
      {
        desc: "Slam, spike and perfect-parry kills heal 16 HP and grant a 1s damage-reduction guard.",
        apply: ({ mods, tuning }) => {
          tuning.resilience.bloodriteHeal = 16;
          mods.bloodGuard = true;
        },
      },
      {
        desc: "Slam, spike and perfect-parry kills heal 22 HP and grant a 1s damage-reduction guard. Other kills heal 4 HP.",
        apply: ({ mods, tuning }) => {
          tuning.resilience.bloodriteHeal = 22;
          mods.killHeal = 4;
        },
      },
    ],
  },
  {
    id: "riposte",
    name: "Riposte",
    unique: true,
    cat: "parry",
    desc: "After a perfect parry, take 60% less damage for 1.2s.",
    apply: ({ mods }) => {
      mods.parryGuard = true;
    },
    tiers: [
      {
        desc: "After a perfect parry, heal 6 HP and take 75% less damage for 1.8s.",
        apply: (context) => {
          context.tuning.resilience.parryGuardTime = 1.8;
          context.tuning.resilience.parryGuardMult = 0.25;
          bindUpgradeHook("riposte:2", context);
        },
      },
      {
        desc: "After a perfect parry, heal 6 HP and become invincible for 2.3s.",
        apply: ({ tuning }) => {
          tuning.resilience.parryGuardTime = 2.3;
          tuning.resilience.parryGuardMult = 0.0;
        },
      },
    ],
  },
  {
    id: "flow_guard",
    name: "Flow Guard",
    unique: true,
    cat: "resilience",
    desc: "Take 30% less damage at a ×3 multiplier or higher.",
    apply: ({ mods }) => {
      mods.flowGuard = true;
    },
    tiers: [
      {
        desc: "Take 50% less damage at a ×3 multiplier or higher.",
        apply: ({ tuning }) => {
          tuning.resilience.flowGuardMult = 0.5;
        },
      },
      {
        desc: "Take 50% less damage at ×2 or higher. At ×3 or higher, also regenerate 7 HP/s.",
        apply: ({ mods, tuning }) => {
          tuning.resilience.flowGuardMult = 0.5;
          tuning.resilience.flowGuardTier = 2;
          mods.flowRegen = true;
        },
      },
    ],
  },
  {
    id: "aegis",
    name: "Aegis",
    unique: true,
    cat: "resilience",
    desc: "Slam kills grant a one-hit shield (max 2).",
    apply: ({ player, mods, tuning }) => {
      mods.slamShield = true;
      player.maxShield = tuning.resilience.maxShield;
    },
    tiers: [
      {
        desc: "Slam and perfect-parry kills grant a one-hit shield (max 3).",
        apply: ({ player, mods, tuning }) => {
          tuning.resilience.maxShield = 3;
          player.maxShield = 3;
          mods.aegisParry = true;
        },
      },
      {
        desc: "Slam and perfect-parry kills grant a one-hit shield (max 4). Absorbed hits release a 28-damage shockwave.",
        apply: ({ player, mods, tuning }) => {
          tuning.resilience.maxShield = 4;
          player.maxShield = 4;
          mods.shieldBurst = true;
        },
      },
    ],
  },

  // ---- skill-expression abilities ----
  {
    id: "phase_step",
    name: "Phase Step",
    unique: true,
    cat: "parry",
    desc: "Dash through an enemy shot to deflect it — turn defense into offense.",
    apply: ({ mods }) => {
      mods.phaseStep = true;
    },
  },
  {
    id: "backfire",
    name: "Backfire",
    unique: true,
    cat: "parry",
    desc: "Your reflected shots STUN the enemies they strike.",
    apply: ({ mods }) => {
      mods.parryStun = true;
    },
  },
  {
    id: "crater",
    name: "Crater",
    unique: true,
    cat: "offense",
    desc: "Power Slams (slams from a fast fall) erupt in a shockwave that grows with fall speed.",
    apply: ({ mods }) => {
      mods.crater = true;
    },
  },
  {
    id: "aerial_rave",
    name: "Aerial Rave",
    unique: true,
    cat: "offense",
    desc: "Airborne swing damage grows by 25% per second, up to +50%.",
    apply: ({ mods }) => {
      mods.aerialRave = 0.25;
    },
    tiers: [
      {
        desc: "Airborne swing damage grows by 42% per second, up to +80%.",
        apply: ({ mods, tuning }) => {
          mods.aerialRave = 0.42;
          tuning.skill.aerialRaveCap = 0.8;
        },
      },
      {
        desc: "Airborne swing damage grows by 60% per second, up to +130%.",
        apply: ({ mods, tuning }) => {
          mods.aerialRave = 0.6;
          tuning.skill.aerialRaveCap = 1.3;
        },
      },
    ],
  },

  {
    id: "seismic_slam",
    name: "Seismic Slam",
    unique: true,
    cat: "offense",
    desc: "Slams blast nearby enemies for 22.",
    apply: (ctx) => {
      bindUpgradeHook("seismic_slam", ctx);
    },
  },
  {
    id: "detonate",
    name: "Detonate",
    unique: true,
    cat: "offense",
    desc: "Kills explode for 18 to nearby foes.",
    apply: (ctx) => {
      bindUpgradeHook("detonate", ctx);
    },
  },
  {
    id: "adrenaline",
    name: "Adrenaline",
    unique: true,
    cat: "mobility",
    desc: "Kills instantly refresh your dash.",
    apply: (ctx) => {
      bindUpgradeHook("adrenaline", ctx);
    },
  },

  // Overdrive interaction ramp, capped in the combat loop so it cannot snowball
  {
    id: "throw_momentum",
    name: "Overdrive",
    unique: true,
    cat: "throw",
    desc: "Throw interactions build +10% speed and power per hit during the active throw, up to the throw caps.",
    apply: ({ mods }) => {
      mods.overdrive = 0.1;
      mods.throwRamp = 0.1;
    },
    tiers: [
      {
        desc: "Throw interactions build +18% speed and power per hit during the active throw, up to the throw caps.",
        apply: ({ mods }) => {
          mods.overdrive = 0.18;
          mods.throwRamp = 0.18;
        },
      },
      {
        desc: "Throw interactions build +26% speed and power per hit, up to the throw caps. Direct hits also stun non-bosses for 0.45s.",
        apply: ({ mods }) => {
          mods.overdrive = 0.26;
          mods.throwRamp = 0.26;
          mods.razorStun = true;
        },
      },
    ],
  },
  {
    id: "throw_giant",
    name: "Greatblade",
    unique: true,
    cat: "throw",
    desc: "The blade becomes huge while thrown (normal size in hand).",
    apply: ({ blade }) => {
      blade.throwSizeMult = 1.7;
    },
  },
  {
    id: "parry_pierce",
    name: "Piercing Parry",
    unique: true,
    cat: "parry",
    desc: "Parried projectiles pierce through every enemy.",
    apply: ({ mods }) => {
      mods.deflectPierce = true;
    },
  },
  {
    id: "parry_split",
    name: "Scatter Parry",
    unique: true,
    cat: "parry",
    desc: "Parried projectiles split into 3 that ricochet up to 3 times.",
    apply: ({ mods }) => {
      mods.deflectSplit = true;
    },
  },

  {
    id: "tempest",
    name: "Tempest",
    unique: true,
    cat: "offense",
    desc: "Rising updrafts also launch all nearby enemies skyward.",
    apply: ({ mods }) => {
      mods.tempest = true;
    },
  },
  {
    id: "storm_recall",
    name: "Second Pass",
    unique: true,
    cat: "throw",
    desc: "Your throw follow-up (throw again while it is out) deals +85% damage.",
    apply: ({ mods }) => {
      mods.secondPass = 1.85;
      mods.stormRecall = true;
    },
    tiers: [
      {
        desc: "Your throw follow-up deals +140% damage.",
        apply: ({ mods }) => {
          mods.secondPass = 2.4;
          mods.stormMult = 2.4;
        },
      },
      {
        desc: "Your throw follow-up deals +200% damage. Catching the weapon also releases a 30-damage shockwave.",
        apply: ({ mods }) => {
          mods.secondPass = 3.0;
          mods.stormMult = 3.0;
          mods.stormBurst = true;
        },
      },
    ],
  },
  {
    id: "phantom_dash",
    name: "Phantom Dash",
    unique: true,
    cat: "mobility",
    desc: `Dashing through enemies deals ${String(PHANTOM_DAMAGE[0])} phase-slice damage.`,
    apply: ({ mods }) => {
      mods.phantomDash = PHANTOM_DAMAGE[0];
    },
    tiers: [
      {
        desc: `Dashing through enemies deals ${String(PHANTOM_DAMAGE[1])} phase-slice damage.`,
        apply: ({ mods }) => {
          mods.phantomDash = PHANTOM_DAMAGE[1];
        },
      },
      {
        desc: `Dashing through enemies deals ${String(PHANTOM_DAMAGE[2])} phase-slice damage. Slice kills also refresh your dash.`,
        apply: ({ mods }) => {
          mods.phantomDash = PHANTOM_DAMAGE[2];
          mods.phantomRefund = true;
        },
      },
    ],
  },
  {
    id: "boomerang",
    name: "Remote Link",
    unique: true,
    cat: "throw",
    desc: "Control your weapon from greater distance and for longer.",
    apply: ({ blade, mods }) => {
      blade.freeRecall = true;
      blade.channelMods.remoteRange *= 1.65;
      blade.channelMods.controlDuration *= 1.45;
      mods.remoteLink = true;
    },
  },
  {
    id: "ricochet",
    name: "Redirect",
    unique: true,
    cat: "throw",
    desc: "Thrown attacks gain an additional route change toward another target.",
    apply: ({ mods }) => {
      mods.redirect = true;
      mods.ricochet = true;
    },
  },
  {
    id: "vortex_recall",
    name: "Collapse",
    unique: true,
    cat: "throw",
    desc: "Your weapon’s return action pulls nearby enemies into its path.",
    apply: ({ mods }) => {
      mods.collapse = true;
      mods.vortexRecall = true;
    },
  },
  {
    id: "slipstream",
    name: "Slipstream",
    unique: true,
    cat: "mobility",
    desc: "For a moment after a dash, your hits land for +35% — dash in, strike hard.",
    apply: ({ mods }) => {
      mods.slipstream = true;
    },
  },
  {
    id: "berserk",
    name: "Berserker",
    unique: true,
    cat: "offense",
    desc: "+25% damage while below half HP.",
    apply: ({ mods }) => {
      mods.berserk = true;
    },
  },
  {
    id: "last_stand",
    name: "Last Stand",
    unique: true,
    rare: true,
    cat: "resilience",
    desc: "Once per run, refuse to fall — rise from a killing blow with 40% HP.",
    apply: ({ player }) => {
      player.abilityRevives += 1;
    },
  },

  // ===== more stackable upgrades — keep every category at 4+ =====
  {
    id: "whetstone",
    name: "Whetstone",
    unique: false,
    cat: "throw",
    desc: "Your throw follow-up (throw again while it is out) hits +25% harder.",
    apply: ({ blade }) => {
      blade.channelMods.secondaryPower *= 1.25;
    },
  },
  {
    id: "gyroblade",
    name: "Gyroblade",
    unique: false,
    cat: "throw",
    desc: "The thrown blade flies and returns 12% faster.",
    apply: ({ blade }) => {
      blade.channelMods.throwSpeed *= 1.12;
      blade.channelMods.returnSpeed *= 1.12;
    },
  },
  {
    id: "quickdraw",
    name: "Quickdraw",
    unique: false,
    cat: "throw",
    desc: "+ recall range, and the blade snaps back faster.",
    apply: ({ blade }) => {
      blade.channelMods.remoteRange *= 1.2;
      blade.channelMods.returnSpeed *= 1.1;
    },
  },
  {
    id: "steady_hand",
    name: "Steady Hand",
    unique: false,
    cat: "parry",
    desc: "Perfect parries land more easily — a more forgiving window.",
    apply: ({ tuning }) => {
      tuning.blade.perfectSpeed *= 0.93;
    },
  },
  {
    id: "wide_guard",
    name: "Wide Guard",
    unique: false,
    cat: "parry",
    desc: "Deflect shots even with slower swings.",
    apply: ({ tuning }) => {
      tuning.blade.deflectMinSpeed *= 0.87;
    },
  },
  {
    id: "counterforce",
    name: "Counterforce",
    unique: false,
    cat: "parry",
    desc: "Reflected shots fly faster and hit +18% harder.",
    apply: ({ tuning }) => {
      tuning.blade.deflectBoost *= 1.1;
      tuning.blade.deflectDmgMult *= 1.18;
    },
  },
  {
    id: "tailwind",
    name: "Tailwind",
    unique: false,
    cat: "mobility",
    desc: "Higher jump and sharper air control.",
    apply: ({ tuning }) => {
      tuning.player.jumpSpeed *= 1.05;
      tuning.player.airAccel *= 1.16;
    },
  },
  {
    id: "kinetic",
    name: "Kinetic Charge",
    unique: false,
    cat: "mobility",
    desc: "+9% dash distance, and longer dash i-frames.",
    apply: ({ tuning }) => {
      tuning.dash.speed *= 1.09;
      tuning.dash.iframe *= 1.16;
    },
  },
  {
    id: "bulwark",
    name: "Bulwark",
    unique: false,
    cat: "resilience",
    desc: "Recover an extra 10 HP each time you clear a wave.",
    apply: ({ mods }) => {
      mods.waveHeal += 10;
    },
  },
  {
    id: "showtime",
    name: "Showtime",
    unique: false,
    cat: "utility",
    desc: "Your trick meter lingers — it drains 25% slower.",
    apply: ({ tuning }) => {
      tuning.trick.decay *= 1.3;
      tuning.trick.drainRate *= 0.8;
    },
  },
  {
    id: "fortune",
    name: "Fortune",
    unique: false,
    maxStacks: 5,
    cat: "utility",
    desc: "+12% final coins. Milestone bonuses unlock at stacks 3 and 5.",
    apply: () => undefined,
  },

  // ===== more SPECIAL abilities (tiered; keep every combat category at 3+) =====
  // --- OFFENSE ---
  {
    id: "rupture",
    name: "Rupture",
    unique: true,
    cat: "offense",
    desc: "Cuts inflict 1 BLEED stack: 6 damage/s per stack for 3.2s, up to 8 stacks.",
    apply: (context) => {
      context.mods.bleedHit = 1;
      bindUpgradeHook("rupture", context);
    },
    tiers: [
      {
        desc: "Cuts inflict 2 BLEED stacks. Slams also detonate nearby bleed for its remaining damage.",
        apply: ({ mods }) => {
          mods.bleedHit = 2;
          mods.bleedDetonate = true;
        },
      },
      {
        desc: "Cuts inflict 3 BLEED stacks. Slams detonate nearby bleed; bleeding deaths also inflict 3 stacks on nearby foes.",
        apply: ({ mods }) => {
          mods.bleedHit = 3;
          mods.bleedNova = true;
        },
      },
    ],
  },
  {
    id: "sunder",
    name: "Sunder",
    unique: true,
    cat: "offense",
    desc: "Hits MARK enemies: +30% damage taken for 4s.",
    apply: (context) => {
      context.mods.sunderHit = true;
      bindUpgradeHook("sunder", context);
    },
    tiers: [
      {
        desc: "Hits MARK enemies: +40% damage taken for 4s. Marks also shatter armored guards.",
        apply: ({ mods, tuning }) => {
          tuning.status.markMult = 1.4;
          mods.sunderShatter = true;
        },
      },
      {
        desc: "Hits MARK enemies: +50% damage taken for 4s. Marks shatter armored guards; hitting marked foes also spreads MARK nearby.",
        apply: ({ mods, tuning }) => {
          tuning.status.markMult = 1.5;
          mods.sunderSpread = true;
        },
      },
    ],
  },
  // --- THROW ---
  {
    id: "impale",
    name: "Capture",
    unique: true,
    cat: "throw",
    desc: "Direct throw hits bind targets for 0.7s. The first flying hit inflicts 3 BLEED stacks.",
    apply: ({ mods }) => {
      mods.capture = 1;
      mods.impale = 3;
    },
    tiers: [
      {
        desc: "Direct throw hits bind targets for 0.95s. All flying hits inflict 4 BLEED stacks.",
        apply: ({ mods }) => {
          mods.capture = 2;
          mods.impale = 4;
          mods.impaleAll = true;
        },
      },
      {
        desc: "Direct throw hits bind targets for 1.2s. All flying hits inflict 5 BLEED stacks; return hits also detonate bleed.",
        apply: ({ mods }) => {
          mods.capture = 3;
          mods.impale = 5;
          mods.impaleRecall = true;
        },
      },
    ],
  },
  {
    id: "stormbank",
    name: "Stormbank",
    unique: true,
    cat: "throw",
    desc: "Slam, spike and perfect-parry kills bank up to 5 charges. Your next landed throw gains up to +40% damage and chain lightning.",
    apply: (context) => {
      context.mods.stormbank = 1;
      bindUpgradeHook("stormbank:charge", context);
      bindUpgradeHook("stormbank:resolve", context);
    },
    tiers: [
      {
        desc: "Bank up to 8 charges for up to +48% throw damage and chain lightning. Lightning also stuns non-bosses for 0.4s.",
        apply: ({ mods }) => {
          mods.stormbank = 2;
        },
      },
      {
        desc: "Bank up to 10 charges for up to +65% throw damage and chain lightning (0.4s non-boss stun). Discharge also leaves a 2s Storm Echo.",
        apply: ({ mods }) => {
          mods.stormbank = 3;
        },
      },
    ],
  },
  {
    id: "overrun",
    name: "Overrun",
    unique: true,
    cat: "offense",
    desc: "Kills within 1.25s of first contact build up to 4 stacks: +5% damage each, held for 4s before gradual decay.",
    apply: (context) => {
      context.mods.overrun = 1;
      bindUpgradeHook("overrun", context);
    },
    tiers: [
      {
        desc: "Kills within 1.25s of first contact build up to 6 stacks: +5% damage and now +3% move speed each, held for 4s before decay.",
        apply: ({ mods }) => {
          mods.overrun = 2;
        },
      },
      {
        desc: "Kills within 1.25s of first contact build up to 6 stacks: +5% damage and +3% speed each. At max stacks, REDLINE prevents decay for 4s; quick kills refresh it.",
        apply: ({ mods }) => {
          mods.overrun = 3;
        },
      },
    ],
  },
  {
    id: "sever",
    name: "Sever",
    unique: true,
    cat: "parry",
    desc: "Perfect parries Sever attackers for 4s: -30% damage dealt (bosses: -15% for 3s).",
    apply: (context) => {
      context.mods.sever = 1;
      bindUpgradeHook("sever:parry", context);
      bindUpgradeHook("sever:reflected", context);
    },
    tiers: [
      {
        desc: "Perfect parries Sever attackers for 4s: -45% damage dealt (bosses: -25% for 3s). Reflected hits also apply tier I Sever.",
        apply: ({ mods }) => {
          mods.sever = 2;
        },
      },
      {
        desc: "Perfect parries Sever attackers for 4s: -60% damage dealt (bosses: -35% for 3s). Reflected hits and Severed deaths also apply tier I Sever.",
        apply: ({ mods }) => {
          mods.sever = 3;
        },
      },
    ],
  },
  // --- PARRY ---
  {
    id: "tempo",
    name: "Tempo",
    unique: true,
    cat: "parry",
    desc: "Perfect parries grant TEMPO for 4s: +25% damage, +18% move speed and a refreshed dash.",
    apply: (context) => {
      context.mods.tempo = 0.25;
      bindUpgradeHook("tempo", context);
    },
    tiers: [
      {
        desc: "Perfect parries grant TEMPO for 4s: +30% damage per stack (max 2), +18% move speed and a refreshed dash.",
        apply: ({ mods }) => {
          mods.tempo = 0.3;
          mods.tempoMax = 2;
        },
      },
      {
        desc: "Perfect parries grant TEMPO for 4s: +34% damage per stack (max 2), +18% move speed and a refreshed dash. Also extends slow-mo.",
        apply: ({ mods }) => {
          mods.tempo = 0.34;
          mods.tempoSurge = true;
        },
      },
    ],
  },
  {
    id: "backlash",
    name: "Backlash",
    unique: true,
    cat: "parry",
    desc: `Perfect parries release a ${String(BACKLASH_DAMAGE[0])}-damage counter-shock that stuns non-bosses for 0.55s.`,
    apply: (context) => {
      context.mods.backlash = BACKLASH_DAMAGE[0];
      bindUpgradeHook("backlash", context);
    },
    tiers: [
      {
        desc: `Perfect parries release a ${String(BACKLASH_DAMAGE[1])}-damage counter-shock that stuns non-bosses for 0.55s and now MARKS foes.`,
        apply: ({ mods }) => {
          mods.backlash = BACKLASH_DAMAGE[1];
          mods.backlashMark = true;
        },
      },
      {
        desc: `Perfect parries release a wider ${String(BACKLASH_DAMAGE[2])}-damage counter-shock: MARKS foes, stuns non-bosses for 1.1s and grants 1s invincibility.`,
        apply: ({ mods }) => {
          mods.backlash = BACKLASH_DAMAGE[2];
          mods.backlashSurge = true;
        },
      },
    ],
  },
  // --- MOBILITY ---
  {
    id: "cinder",
    name: "Cinder Trail",
    unique: true,
    cat: "mobility",
    desc: "Dashing through enemies inflicts BURN: 20 damage/s for 2.6s.",
    apply: ({ mods }) => {
      mods.cinder = true;
    },
    tiers: [
      {
        desc: "Dashing inflicts BURN: 30 damage/s for 3.4s. Burning foes also move 35% slower.",
        apply: ({ mods, tuning }) => {
          tuning.status.burnDps = 30;
          tuning.status.burnDur = 3.4;
          mods.cinderSlow = true;
        },
      },
      {
        desc: "Dashing inflicts BURN: 34 damage/s for 3.4s and 35% slower movement. Burning deaths also ignite nearby foes.",
        apply: ({ mods, tuning }) => {
          tuning.status.burnDps = 34;
          mods.cinderNova = true;
        },
      },
    ],
  },
  {
    id: "concussive",
    name: "Concussive Dash",
    unique: true,
    cat: "mobility",
    desc: `Dash ends release a ${String(CONCUSSIVE_DAMAGE[0])}-damage shockwave with knockback.`,
    apply: ({ mods }) => {
      mods.concussive = CONCUSSIVE_DAMAGE[0];
    },
    tiers: [
      {
        desc: `Dash ends release a ${String(CONCUSSIVE_DAMAGE[1])}-damage shockwave with knockback and a 0.5s stun on non-bosses.`,
        apply: ({ mods }) => {
          mods.concussive = CONCUSSIVE_DAMAGE[1];
          mods.concStun = true;
        },
      },
      {
        desc: `Dash ends release a ${String(CONCUSSIVE_DAMAGE[2])}-damage shockwave with knockback and a 0.5s stun on non-bosses. Catching 2+ foes also refreshes your dash.`,
        apply: ({ mods }) => {
          mods.concussive = CONCUSSIVE_DAMAGE[2];
          mods.concRefund = true;
        },
      },
    ],
  },
];

/** Authored order is the stable progression catalog order used by exported references. */
export const CANONICAL_UPGRADE_IDS = Object.freeze(UPGRADES.map((upgrade) => upgrade.id));

// draft weighting:
//   STACKS  (w 1)    — the frequent baseline; repeat them freely
//   UNIQUE  (w 0.6)  — slightly rarer than stacks, but still common (each only once)
//   SPECIAL (w 0.28) — the prized tiered abilities; deliberately uncommon, but the
//                      game GUARANTEES at least 2 are offered per stage (see opts.forceSpecial)
function upWeight(u: UpgradeDefinition): number {
  if (u.tiers) return u.rare ? 0.16 : 0.28;
  if (u.unique) return 0.6;
  return 1;
}

const REQUIRED_CONTEXT_KEYS = ["config", "tuning", "player", "blade", "mods"] as const;

function assertUpgradeContext(context: UpgradeApplyContext | null | undefined): asserts context is UpgradeApplyContext {
  if (context === undefined || context === null) throw new TypeError("Upgrade context is required");
  for (const key of REQUIRED_CONTEXT_KEYS) {
    if ((context as Partial<UpgradeApplyContext>)[key] === undefined)
      throw new TypeError(`Upgrade context missing ${key}`);
  }
}
// roll N distinct choices; owned unique/special abilities are excluded.
function rollUpgrades(n: number, mods: UpgradeMods | null | undefined, opts?: RollUpgradeOptions): UpgradeDefinition[] {
  if (!opts?.random) throw new TypeError("rollUpgrades requires a deterministic RandomSource");
  const owned = mods?.owned ?? {};
  const excluded = new Set(opts.excludeIds ?? []);
  const pool = UPGRADES.filter((u) => !excluded.has(u.id))
    .filter((u) => !(u.unique && owned[u.id]))
    .filter((u) => !(u.maxStacks !== undefined && (owned[u.id] ?? 0) >= u.maxStacks))
    .map((u) => ({ u, w: upWeight(u) }));
  const out: UpgradeDefinition[] = [];
  while (out.length < n && pool.length) {
    let total = 0;
    for (const e of pool) total += e.w;
    let r = opts.random.next() * total,
      idx = 0;
    for (let i = 0; i < pool.length; i++) {
      const entry = pool[i];
      if (entry && (r -= entry.w) <= 0) {
        idx = i;
        break;
      }
    }
    const selected = pool.splice(idx, 1)[0];
    if (selected) out.push(selected.u);
  }
  // per-stage guarantee: if asked to force a Special and none rolled, swap one in
  if (opts.forceSpecial && !out.some((u) => u.tiers)) {
    const specials = UPGRADES.filter((u) => u.tiers && !owned[u.id] && !excluded.has(u.id) && !out.includes(u));
    if (specials.length) {
      let ri = out.findIndex((u) => !u.tiers && !u.unique); // replace a stack if possible
      if (ri < 0) ri = out.findIndex((u) => !u.tiers);
      if (ri < 0) ri = out.length - 1;
      const special = specials[Math.floor(opts.random.next() * specials.length)];
      if (ri >= 0 && special) out[ri] = special;
    }
  }
  return out;
}

function applyUpgrade(up: UpgradeDefinition, ctx: UpgradeApplyContext): void {
  assertUpgradeContext(ctx);
  ctx.mods.owned[up.id] = (ctx.mods.owned[up.id] ?? 0) + 1;
  ctx.mods.ownedList.push(up.id);
  ctx.mods.tier[up.id] ??= 1; // acquired at tier 1
  up.apply(ctx);
}

// ---- ability tiers (evolved on boss kills) ----
// owned abilities that define a next tier and haven't maxed out yet
function availableTierUps(mods: UpgradeMods): UpgradeDefinition[] {
  const out: UpgradeDefinition[] = [];
  for (const id in mods.owned) {
    const up = UPGRADES.find((u) => u.id === id);
    if (!up?.tiers) continue;
    const cur = mods.tier[id] ?? 1; // current tier (1..3)
    if (cur - 1 < up.tiers.length) out.push(up); // a further tier exists
  }
  return out;
}
function nextTierDesc(up: UpgradeDefinition, mods: UpgradeMods): string {
  const cur = mods.tier[up.id] ?? 1;
  const t = up.tiers?.[cur - 1];
  return t?.desc ?? "";
}
function tierUp(id: string, ctx: UpgradeApplyContext): void {
  assertUpgradeContext(ctx);
  const up = UPGRADES.find((u) => u.id === id);
  if (!up?.tiers) return;
  const cur = ctx.mods.tier[id] ?? 1;
  const t = up.tiers[cur - 1];
  if (!t) return;
  t.apply(ctx);
  ctx.mods.tier[id] = cur + 1;
}

export { UPGRADES, applyUpgrade, availableTierUps, newMods, nextTierDesc, rollUpgrades, tierUp };
