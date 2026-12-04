import type { CONFIG } from "./game-config";

/**
 * One player's tuning: the settings their weapon, upgrades, meta upgrades and difficulty change. Every player
 * in a run owns a copy (`CONFIG.players`); the world's other tuning is shared.
 */
export function createPlayerTuning<Weapons>(weapons: Weapons) {
  return {
    player: {
      w: 32,
      h: 50,
      moveSpeed: 430, // top horizontal run speed
      thrownMoveBoost: 1.15, // +15% move speed while the blade is thrown (no weapon)
      groundAccel: 5000, // how fast you reach moveSpeed on ground
      airAccel: 2800, // air control
      friction: 6000, // ground stopping power when no input
      jumpSpeed: 920, // initial upward velocity on jump
      coyoteTime: 0.1, // grace window to jump after leaving ground
      jumpBuffer: 0.1, // grace window to register early jump press
      maxFall: 1800,
      hp: 100,
      hitIframe: 0.9, // invuln window after taking a hit
      dmgTakenMult: 1, // scaled down by the "Tough Hide" upgrade
      knockbackMult: 1, // weapon chassis: how far enemy hits displace the player
    },

    dash: {
      speed: 1500, // burst speed
      duration: 0.15, // how long the burst lasts
      cooldown: 0.55, // time before you can dash again
      iframe: 0.15, // invuln during the dash
      endSpeedKeep: 0.35, // fraction of dash speed retained when it ends
      steer: 15, // mid-dash steering rate: hold W/S/A/D to bend the dash that way
    },

    blade: {
      length: 95, // hilt -> tip distance
      handOffsetX: 0, // hand anchor relative to player center
      handOffsetY: -6,
      aimRadius: 85, // reticle orbits the player within this radius (= resting tether length)
      minTether: 0.45, // hold left-click -> tether eases down to this fraction of aimRadius
      aimSensitivity: 0.9, // mouse-movement -> reticle movement (pointer-lock mode)
      springStiffness: 150, // pull of the blade toward the reticle (lag/momentum source)
      damping: 7.5, // velocity damping (higher = less floaty)
      gravity: 900, // weight of the blade itself (droops when idle)
      maxReach: 120, // elastic leash: max hilt distance from hand (momentum overshoot)
      leashStiffness: 55, // how hard the leash pulls back past maxReach
      maxSpeed: 7000, // hard clamp so it never explodes
      angleSmooth: 35, // how quickly the blade angle settles (higher = snappier)
      leadAmount: 0.45, // how much a fast swing whips the tip ahead of the aim line
      leadSpeedRef: 2600, // swing speed at which the lead is fully applied
      minHitSpeed: 950, // tip speed below this deals no damage
      damageScale: 0.0092, // damage per (px/s) of tip speed over the minimum (lower base)
      maxDamage: 58,
      enemyHitIframe: 0.18, // per-enemy cooldown between blade hits
      deflectMinSpeed: 700, // tip speed needed to deflect a projectile
      deflectBoost: 1.25, // speed multiplier applied to deflected projectiles
      deflectDmgMult: 1, // Counterforce: bonus damage on reflected shots
      perfectSpeed: 2400, // tip speed for a PERFECT parry (homing ricochet, bonus dmg)
      counterParryFactor: 0.55, // perfect-parry threshold multiplier when swinging straight back at the shot
      slamMultiplier: 1.8, // damage multiplier for a downward airborne slam
      slamMinDownSpeed: 1750, // downward tip speed needed to count as a slam
      slamPowerSpeed: 1700, // player descent speed for a full committed "power slam"
      slamPowerBonus: 0.7, // up to +70% slam damage from a fast committed descent
      slamEmpowerAt: 0.5, // descent fraction above which a slam becomes a POWER SLAM (⇊)
      launchMinUpSpeed: 1250, // upward tip speed needed to pop an enemy airborne
      launchPower: 780, // upward velocity imparted by a launcher swing
      risingSpeedRef: 850, // player upward speed for a full rising-uppercut bonus
      risingDmgBonus: 0.9, // up to +90% launch damage while rising fast (jump / up-dash)
      risingLaunchBonus: 0.7, // up to +70% extra pop/knockback on a rising uppercut

      // right-click to throw the blade; right-click near it (within reclaimDistance) to recall
      throw: {
        speed: 1900, // base launch speed (faster than before)
        speedFromSwing: 0.45, // + this * tip speed at release (flinging adds speed)
        maxSpeed: 4600,
        damage: 22, // base pierce damage (lower than before)
        damageFromSpeed: 0.008, // + per (px/s) of launch speed
        recallMult: 1, // Whetstone: bonus damage on the returning (recall) blade
        hiMult: 1.4, // throw (outgoing) hits enemies ABOVE half HP harder
        loMult: 0.65, // ...and below-half HP softer (recall is the reverse: a finisher)
        lobRadius: 160, // hammer "lob" throw: shockwave radius on impact
        lobStun: 0.8, // hammer "lob" throw: stun applied to caught enemies
        reclaimDistance: 384, // how close you must be to recall (~tether)
        returnSpeed: 3400, // speed the blade flies back to your hand (snappy)
        maxLife: 2.5, // safety: embed after this long in flight
      },
    },

    // ---- five weapon identities (exclusive mechanics live here, not in the draft pool) ----
    weapons,

    // ---- skill shaping: rewards clean, committed, stylish swings over flailing ----
    skill: {
      pokeFloor: 0.4, // a pure straight thrust deals 40% of a clean perpendicular cut
      commitRef: 620, // hilt speed (px/s) for full "committed arm swing" credit
      commitFloor: 0.5, // a tip-flick with a still hand deals 50%
      styleDamage: 0.06, // +6% swing damage per trick tier above 1 (NICE..TEARING)
      styleDamageMax: 0.4, // hard cap on the style->damage bonus
      aerialRaveCap: 0.5, // Aerial Rave airborne-damage cap (raised by its tiers)
    },

    // ---- resilience: survivability is EARNED through skill, never a heal button ----
    resilience: {
      parryGuardTime: 1.2, // Riposte: seconds of damage reduction after a perfect parry
      parryGuardMult: 0.4, // ...damage taken during that window (-60%)
      flowGuardTier: 3, // Flow Guard: trick multiplier (x3 = BRUTAL) needed to be protected
      flowGuardMult: 0.7, // ...damage taken while above that rank (-30%)
      maxShield: 2, // Aegis: max stored one-hit absorb pips
      bloodriteHeal: 8, // Bloodrite: HP restored per SKILL kill (slam/spike/perfect-parry)
      lifestealPerSwing: 1.5, // Vampiric Edge: HP per swing...
      lifestealCd: 0.5, // ...but at most once per this many seconds (capped per-swing, not per-hit)
    },

    // ---- status effects (applied by Special abilities; ticked on enemies) ----
    status: {
      bleedDps: 6, // damage per second PER bleed stack
      bleedDur: 3.2, // bleed duration in seconds (refreshed when re-stacked)
      bleedMax: 8, // max bleed stacks on one enemy
      burnDps: 20, // burn damage per second
      burnDur: 2.6, // burn duration
      markMult: 1.3, // a MARKED enemy takes +30% damage from everything
      markDur: 4.0, // mark duration
    },

    // ---- "Attack Trick" style meter ----
    trick: {
      decay: 2.6, // seconds without a trick before the meter starts draining
      drainRate: 26, // gauge points lost per second once draining
      hitLoss: 0.5, // fraction of the gauge lost when you take a hit
      variety: 1.5, // points multiplier when the trick differs from the last one
      // gauge thresholds -> score multiplier + rank name
      tiers: [
        { at: 0, mult: 1, name: "" },
        { at: 14, mult: 1.5, name: "NICE" },
        { at: 34, mult: 2, name: "STYLISH" },
        { at: 64, mult: 3, name: "BRUTAL" },
        { at: 110, mult: 4, name: "SAVAGE" },
        { at: 175, mult: 5, name: "TEARING!" },
      ],
      pts: {
        hit: 2,
        reversal: 8,
        break: 8,
        cleave: 5,
        lash: 5,
        recoilCut: 7,
        throwHit: 4,
        threadcut: 8,
        wheelCut: 5,
        deflect: 5,
        launch: 5,
        slam: 8,
        superslam: 11,
        updraft: 10,
        parry: 12,
      },
    },
    score: {
      scoreMult: 1, // raised by the "Bounty Hunter" upgrade
      coinMult: 1, // raised by the "Fortune" upgrade
    },
  };
}

export type PlayerTuning = (typeof CONFIG)["players"][number];

/** A tuning record for each of the two players a run can hold, each made fresh. */
export function playerPair<Tuning>(create: () => Tuning): [Tuning, Tuning] {
  return [create(), create()];
}
/** A player's status strengths: what their burn, bleed and mark do to an enemy they land on. */
export type StatusTuning = PlayerTuning["status"];
/** How much of a player's break pressure stuns an enemy they hit (their hammer's thresholds). */
export type BreakTuning = Pick<PlayerTuning["weapons"]["hammer"], "breakThreshold" | "bossBreakThreshold">;

/** Player `playerIndex`'s own tuning in a world's configuration; 0 is the solo player. */
export function playerTuning(config: { readonly players: readonly PlayerTuning[] }, playerIndex: number): PlayerTuning {
  const tuning = config.players[playerIndex];
  if (tuning === undefined) throw new RangeError(`A run holds no player ${String(playerIndex)}`);
  return tuning;
}
