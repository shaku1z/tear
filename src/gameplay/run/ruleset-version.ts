/**
 * Deterministic identity for the six-biome production campaign with Pale kept
 * as an explicitly unpublished Playground/engineering preview. v2: the Rootbound's
 * moves run on the shared boss attack layer. v3: its Phase II is rebuilt (Grafts planted one at a time,
 * fair healing) and a thrown blade cuts the stage objects a held blade cuts. v4: its Phase III is rebuilt
 * (Regrowth and Last Spring are moves on the shared layer; Regrowth keeps attacking and heals by the one table). v5: each
 * repeat of a repeating boss strike has a warning of its own, in which the hit is off. v6: the Gauntlet is a run
 * of trials, one per boss (see `gauntlet-trials.ts`). v7: a boss body hurts only inside a declared move (the
 * Rootbound's blocks instead), and a move the target could not walk out of is not chosen. v8: a Bloom Well
 * stands on the floor and lifts whoever stands in it (the player and light enemies). v9: a run's first wave,
 * and a wave that follows a story, opens with a grace in which enemies close in but cannot attack. v10: a
 * planted Rootbinder roots the allies near it (they cannot be flung or lifted until the root is cut) and no
 * longer leashes the player. v11: a planted Rootbinder snares the player with a warned mark on the ground.
 * v12: Verdant's waves are written (a stage wave script: listed enemies first and last, the pool fills between).
 * v13: the enemies a wave script lists arrive without affixes. v14: no boss event slows time (phase changes,
 * deaths, staggers and strikes); only the player's own parry does (plans/active/CINEMATICS_OVERHAUL.md, PR 1).
 * v15: a flyer launched upward mid-dive breaks its dive and hovers again (it used to stay in the dive for good).
 * v16: the Warden and the Colossus change phase in the fight, with a move instead of a scene
 * (plans/active/CINEMATICS_OVERHAUL.md, PR 2). v17: a boss's live move and its zones end on the tick its
 * phase changes and when its death starts (`endMove` in enemy-base.ts). v18: Aldric's crownfall and revive
 * happen in the fight: the crown flies onto the platform below and cracks it, and the revive starts with the
 * vault (plans/active/CINEMATICS_OVERHAUL.md, PR 3). v19: the boss arrival counts simulation ticks (42 at its
 * 0.25 time scale), so a world with no frame clock (replay verify, the headless playtest) plays it as live
 * play does; it used to run 168 full-speed ticks there (plans/active/CINEMATICS_OVERHAUL.md, the intro-clock
 * slice). v20: the new Rootbound, fought in Boss Test on the engineering channel, is a new entity kind
 * (plans/active/VERDANT_PALE_REBUILD.md, 4.1). v21: a run starts the same way live and in its replay, from one
 * record of its start choices, and keeps the cinematics setting it started with
 * (plans/completed/REPLAY_OVERHAUL_PLAN.md, PR 5b-1). v22: the new Rootbound fights its Phase II and changes into
 * Phase III with Last Bloom (plans/active/VERDANT_PALE_REBUILD.md, slice 3). v23: the Source's Unmake and true
 * form happen in the fight: the floor goes 0.8 s into the Unmake, the void stream forms under the player, who
 * keeps control, and the void run starts at 1.6 s; true form is a phase beat and its first move follows at once
 * (plans/active/CINEMATICS_OVERHAUL.md, PR 4). v24: the boss arrival runs at full speed, 120 ticks, and the boss
 * can be hit through it; its name, phase banners and named moves are one stage beat in world state, stepped
 * per tick (plans/active/CINEMATICS_OVERHAUL.md, PR 6). v25: the state a replay checks holds each actor's status
 * effects (burn, bleed, mark, stun, root, slow and the others in `ENEMY_STATUS_FIELDS` and
 * `PLAYER_STATUS_FIELDS`), so a replay that drifts on one is caught at its next checkpoint
 * (plans/completed/REPLAY_OVERHAUL_PLAN.md, step 5). v26: game rules compute sin, cos, atan2, exp, hypot and
 * powers with `GameMath` (src/domain/geometry.ts), which every browser engine rounds alike, so a run re-plays
 * the same in Chromium, Firefox and WebKit (plans/active/MULTIPLAYER_PLAN.md, step 1). v27: each player owns their
 * tuning (`CONFIG.players`), and a burn, bleed or mark keeps the strength of the player who put it on, stored on
 * the enemy (`bleedDps`, `markMult`) and checked with its other statuses (plans/active/MULTIPLAYER_PLAN.md, step 2).
 * v28: an Adventure chapter opens with its chapter card over the live arena, the player moving from the first tick;
 * the chapter's first wave comes when the card ends or a player first throws, and the chapter pages, the
 * prologue and the boss outros left play for the Codex (plans/active/CINEMATICS_OVERHAUL.md, PR 7).
 * v29: the Adventure finale plays in the world on the simulation tick: the players cut the anchors with their
 * blades, stand through the restoration and read the epilogue card, which a throw ends; no scene stops play
 * (plans/active/CINEMATICS_OVERHAUL.md, PR 8). v30: each player of a team rolls their wave rewards from their own
 * stream (`draftStreamOf`), and a player's first offer of a wave leaves out the cards offered to the players
 * before them (plans/active/MULTIPLAYER_PLAN.md, step 3b, PR S4).
 */
export const CURRENT_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v30";

/** The identity while a team's players rolled their rewards from one shared stream; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V29_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v29";

/** The identity while the Adventure finale played as a scene; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V28_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v28";

/** The identity while a burn, bleed or mark kept its putter's strength and chapters played as scenes; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V27_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v27";

/** The identity while game rules read one shared tuning for the player; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V26_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v26";

/** The identity while game rules used each engine's own Math functions; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V25_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v25";

/** The identity while a replay's checkpoints left out status effects; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V24_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v24";

/** The identity while the boss arrival played in slow motion behind a letterbox; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V23_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v23";

/** The identity while the Source stopped the fight for its void descent and true form; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V22_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v22";

/** The identity before the new Rootbound fought its Phase II in Boss Test; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V21_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v21";

/** The identity while a replay started its run apart from the live game's start; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V20_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v20";

/** The identity before the new Rootbound could be fought in Boss Test; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V19_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v19";

/** The identity while the boss arrival ran on frame seconds; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V18_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v18";

/** The identity while Aldric stopped the fight for his crownfall and revive; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V17_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v17";

/** The identity while a boss's move and zones carried over its phase change and into its death; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V16_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v16";

/** The identity while the Warden and the Colossus stopped the fight to change phase; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V15_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v15";

/** The identity while a flyer launched mid-dive stayed in its dive; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V14_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v14";

/** The identity while boss events slowed time; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V13_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v13";

/** The identity while a wave script's listed enemies still rolled affixes; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V12_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v12";

/** The identity while every Verdant wave was only a pick from the stage pool; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V11_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v11";

/** The identity while a Rootbinder did nothing to the player directly; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V10_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v10";

/** The identity while a Rootbinder leashed the player and shared knockback among its allies; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V9_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v9";

/** The identity while an enemy could attack the moment it arrived in a run's first wave; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V8_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v8";

/** The identity while a stage Bloom Well caught only what was already in the air; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V7_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v7";

/** The identity while the Rootbound's idle body hurt on contact; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V6_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v6";

/** The identity while the Gauntlet still cycled waves through the biomes; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V5_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v5";

/** The identity while a repeating boss strike came again unwarned; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V4_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v4";

/** The identity while the Rootbound's Phases I and II were rebuilt; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V3_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v3";

/** The identity while only the Rootbound's Phase I was rebuilt; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V2_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v2";

/** The six-biome identity before the Rootbound moved onto the boss attack layer; historical replays only. */
export const SIX_BIOME_PALE_PREVIEW_V1_RULESET_VERSION = "tear-rules-six-biome-verdant-r3-pale-preview-v1";

/** Frozen seven-stage engineering identity retained as historical provenance only. */
export const PALE_R3_ENGINEERING_RULESET_VERSION = "tear-rules-verdant-pale-r3-engineering-v1";

/** Prior six-stage engineering identity retained for historical replay parsing. */
export const VERDANT_R3_ENGINEERING_RULESET_VERSION = "tear-rules-verdant-r3-engineering-v1";

/** Last public/baseline identity retained for explicit replay admission tests. */
export const PRE_VERDANT_RULESET_VERSION = "tear-rules-2026.07";

/**
 * Every ruleset in order, oldest first, with what changed at that step in words a player reads.
 * Replays are admitted only under the exact ruleset they were recorded with, in every mode: a
 * step changes the simulation, so an older recording would play out differently. A recording
 * from an earlier ruleset is refused and the refusal names the first change it missed. A new
 * bump is one row here.
 *
 * When to step: for a change to what an admitted replay contains or how it plays out. Replays refuse a run with
 * an engineering-only boss (`ENGINEERING_ONLY_BOSS_IDS` in boss-definitions.ts), and the replay content hash
 * leaves those bosses out (`REPLAY_CONTENT_HASH`), so a change confined to one needs no step. No determinism
 * stream or tutorial lesson fights one; a stream that did would sit outside replay identity, and its
 * regeneration alone would not be a step.
 */
export interface RulesetStep {
  readonly version: string;
  /** Completes "This replay was recorded before …". */
  readonly change: string;
}

export const RULESET_STEPS: readonly RulesetStep[] = Object.freeze(
  [
    { version: PRE_VERDANT_RULESET_VERSION, change: "the July 2026 rules" },
    { version: VERDANT_R3_ENGINEERING_RULESET_VERSION, change: "Verdant Sanctum was added" },
    { version: PALE_R3_ENGINEERING_RULESET_VERSION, change: "Pale Traverse was added for testing" },
    { version: SIX_BIOME_PALE_PREVIEW_V1_RULESET_VERSION, change: "the campaign settled on six stages" },
    { version: SIX_BIOME_PALE_PREVIEW_V2_RULESET_VERSION, change: "the Rootbound moved onto the shared boss moves" },
    { version: SIX_BIOME_PALE_PREVIEW_V3_RULESET_VERSION, change: "the Rootbound's second phase was rebuilt" },
    { version: SIX_BIOME_PALE_PREVIEW_V4_RULESET_VERSION, change: "the Rootbound's third phase was rebuilt" },
    { version: SIX_BIOME_PALE_PREVIEW_V5_RULESET_VERSION, change: "each repeat of a boss strike got its own warning" },
    { version: SIX_BIOME_PALE_PREVIEW_V6_RULESET_VERSION, change: "the Gauntlet became a run of trials" },
    { version: SIX_BIOME_PALE_PREVIEW_V7_RULESET_VERSION, change: "a boss's body stopped hurting outside its moves" },
    { version: SIX_BIOME_PALE_PREVIEW_V8_RULESET_VERSION, change: "Bloom Wells began lifting from the floor" },
    { version: SIX_BIOME_PALE_PREVIEW_V9_RULESET_VERSION, change: "a run's first wave began with a grace" },
    { version: SIX_BIOME_PALE_PREVIEW_V10_RULESET_VERSION, change: "Rootbinders began rooting their allies" },
    { version: SIX_BIOME_PALE_PREVIEW_V11_RULESET_VERSION, change: "Rootbinders began snaring with a warning" },
    { version: SIX_BIOME_PALE_PREVIEW_V12_RULESET_VERSION, change: "Verdant's waves were written" },
    {
      version: SIX_BIOME_PALE_PREVIEW_V13_RULESET_VERSION,
      change: "the listed enemies of a wave began arriving without affixes",
    },
    { version: SIX_BIOME_PALE_PREVIEW_V14_RULESET_VERSION, change: "bosses stopped slowing time" },
    {
      version: SIX_BIOME_PALE_PREVIEW_V15_RULESET_VERSION,
      change: "a flyer launched upward mid-dive began breaking its dive",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V16_RULESET_VERSION,
      change: "the Warden and the Colossus began changing phase in the fight",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V17_RULESET_VERSION,
      change: "a boss's moves and zones began ending at its phase changes and death",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V18_RULESET_VERSION,
      change: "Aldric began his crownfall and revive in the fight",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V19_RULESET_VERSION,
      change: "the boss arrival began counting simulation ticks",
    },
    { version: SIX_BIOME_PALE_PREVIEW_V20_RULESET_VERSION, change: "the new Rootbound joined Boss Test" },
    {
      version: SIX_BIOME_PALE_PREVIEW_V21_RULESET_VERSION,
      change:
        "a run began starting the same way live and in its replay, keeping the cinematics setting it started with",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V22_RULESET_VERSION,
      change: "the new Rootbound fought its Phase II",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V23_RULESET_VERSION,
      change: "the Source began its Unmake and true form in the fight",
    },
    { version: SIX_BIOME_PALE_PREVIEW_V24_RULESET_VERSION, change: "the boss arrival began running at full speed" },
    {
      version: SIX_BIOME_PALE_PREVIEW_V25_RULESET_VERSION,
      change: "replays began checking status effects such as burn",
    },
    { version: SIX_BIOME_PALE_PREVIEW_V26_RULESET_VERSION, change: "the game's math became the same in every browser" },
    {
      version: SIX_BIOME_PALE_PREVIEW_V27_RULESET_VERSION,
      change: "a burn, bleed or mark began keeping the strength of the player who put it on",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V28_RULESET_VERSION,
      change: "an Adventure chapter began opening with its card while the player plays",
    },
    {
      version: SIX_BIOME_PALE_PREVIEW_V29_RULESET_VERSION,
      change: "the Adventure finale began playing in the world while the players play",
    },
    {
      version: CURRENT_RULESET_VERSION,
      change: "each player of a team began drawing their own rewards",
    },
  ].map((step) => Object.freeze(step)),
);

/** The reason a recording from another ruleset is refused, when this build does not know that ruleset. */
export const UNKNOWN_RULESET_REFUSAL = "recorded with a version of the game this one cannot play back";

/**
 * Why a recording cannot be watched, or null when it was recorded under the current ruleset or
 * names none (older paths decide those). The reason names the first change after the recording.
 */
export function rulesetRefusal(recordedVersion: string | undefined): string | null {
  if (recordedVersion === undefined || recordedVersion === CURRENT_RULESET_VERSION) return null;
  const recorded = RULESET_STEPS.findIndex((step) => step.version === recordedVersion);
  const missed = recorded < 0 ? undefined : RULESET_STEPS[recorded + 1];
  return missed === undefined ? UNKNOWN_RULESET_REFUSAL : `recorded before ${missed.change}`;
}
