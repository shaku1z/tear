# TEAR — Unified UI refinement: design concepts and governance handoff

**Status:** Discussion draft; not an implementation plan approved for execution.  
**Prepared:** 2026-12-09.  
**Repository:** `shaku1z/tear`, inspected through GitHub; the relevant search results returned commit `146ba37f34494fa0d4b7d01d2d4d6dbb8db3b3be`. Individual file reads used the default branch; recheck the exact current head before implementing.  
**Scope:** Both Shop tabs, Select Run, main menu, Codex, Profile, Achievements, Leaderboards, Settings, Music and Replay; future customization considerations; review and delivery governance.

This document consolidates the design conversation, including earlier full-screen concepts, their subsequent revision, illustrative scene art, sample content, layout choices, and repository-derived observations. The artwork is schematic, not captured gameplay or approved game assets. No source file, branch, pull request, ledger record or deployment has been changed. The owner asked to discuss the document before any work starts.

## 1. Owner direction and design intent

The owner likes the existing game continuing to play behind menus and changing stages, and does not want the revised Shop to occupy the entire screen. The UI can remain centered and become wider than today if useful; leave meaningful background visible. Retain the improvements from the earlier concepts, without crowding the screen or overdesigning unnecessary features. The owner is interested in customizable UI themes and potentially customizable living backgrounds later. The owner specifically noticed misalignment and elements moving on Play when selections change.

The proposed design direction is an evolution of Tear's field sheet and living combat diorama, not a new storefront, dashboard, skill tree, or UI framework. Functionality should determine composition. The most important new behavior is selection stability: content changes; unrelated geometry does not.

### Design rules

- Preserve the spaced `T E A R` wordmark, living attract scene, biome-sensitive surfaces, sharp rectangular cuts, restrained borders and recognizable primary action.
- Keep the main menu open; centered sheets sit over the running attract scene. Do not add full-screen blur, heavy dimming, shop environments, generic storefront decoration, or gratuitous panels.
- Solid readable content surfaces; do not let platforms or actors show through text. Use semantic palette roles, not hardcoded production colors from mockups.
- Gold (`#e0a326`) denotes coin progression; cyan (`#13c4d6`, actual accent sourced from the game) denotes cosmetics/primary actions where appropriate; profile purple is already used. Color never carries state alone.
- Retain clear focus and selection, purchase feedback, reduced motion and equivalent pointer/keyboard/controller access. Phone paths must not be removed; current governance pauses new phone/touch layout work (see section 9).
- The screen title, context, tabs, body and footer should share a stable grid. Reserve dimensions for variable descriptions and action labels. Scroll/measure/wrap before shrinking type. One primary decision at a time.
- Do not change gameplay, coin/shard economy, unlock conditions, saves, achievements, replay compatibility, mode eligibility or semantics merely to modernize the UI.

### Source of truth and existing geometry

`src/presentation/ui-ledger.ts` defines the desktop sheet `{ x: vw/2 - 620, y: 44, w: 1240, h: vh - 80 }`. At 1600×900 it covers 1240×820 = 70.6% of the authored canvas. `page-frame.ts` and `screen-primitives.ts` use a centered 1120-wide content column. Compact sheet: 40 logical px horizontal inset, 20 vertical. The main menu already anchors its rail to the true visible edge and has an attract-scene fade. The screen catalog differentiates menu, world and standalone frames.

Proposed desktop trial: centered 1320×710 sheet (x=140, y=95 at 1600×900), 65.1% coverage. More horizontal space, more scenery visible above and below; side margins shrink from 180 to 140. This is a visual starting point, not an approved fixed size. Test a narrower alternative if the visible actors are lost. Derive all header/body/footer/control bounds and scroll ranges from a single geometry source; do not set a new sheet width while leaving hard-coded old content bounds.

Typography discrepancy: `docs/VISUAL_DESIGN_DIRECTION.md` specifies Courier New for ordinary UI, Barlow Condensed for explicit cinematic display, IBM Plex Mono for cinematic lore; `ui-tokens.ts` assigns Barlow Condensed to hierarchy/actions and IBM Plex Mono to prose/data. Verify the actual renderer's font usage and reconcile documentation only as necessary. The diagrams use Courier-style text to approximate Tear; they do not select a new production font.

## 2. Shop: decisions and concept history

### Original direction (V1, superseded as the preferred composition)

The original dark full-screen proposals were a cosmetic armory and a permanent progression armory ledger. Their three-area structure was category rail, catalog and inspector. Shards added animated item previews, dedicated collections and a loadout wardrobe; Upgrades added current vs next-rank comparison, cost/remaining balance, category progression and single-purchase unlock treatment. These concepts improved functionality but took too much of the living scene and added permanent chrome. Preserve their useful ideas, not their full-screen framing.

### Refined V2 (preferred discussion direction)

Use the same centered field sheet and shared header for UPGRADES and SHARDS. Balance at upper right; one context line; category chips across the top; left browse area (~55%) and right inspector (~45%); centered BACK in the footer. No permanent navigation rail, no additional nested dashboard containers, no unnecessary decorative chart. Scroll only the catalog as needed and keep the selected item's primary action stable.

#### Upgrades

Current `meta.ts` has 22 upgrades and **92 ranks** (Vitality 7 items/33 ranks; Blade 5/28; Tempo 4/18; Fortune 6/13). Earlier conversation initially misstated the total as 88; 92 is the corrected sum. Current shop uses 2 columns, category rules, glyphs, pips, description and immediate BUY. Proposed: one selected category, scan-friendly rows showing glyph/name/ranks/price, selected item inspector with current effect → next effect, remaining balance or shortfall, purchase action. Inspecting never purchases. Single-purchase mechanics use unlocked/not unlocked rather than decorative rank ladders. Preserve purchase flash and balance interpolation already in the code. Distinguish maxed, owned, unaffordable and available states. First-run guidance remains optional progression, not required to play. Do not imply every mode uses upgrades (training has separate rules).

| Category | Existing upgrade | Max rank | Base cost / explicit costs | Effect (catalog) |
|---|---|---:|---:|---|
| Vitality | Toughness | 8 | 325 | +12 starting max HP per rank |
| Vitality | Thick Skin | 6 | 475 | -4% damage taken per rank, multiplicative |
| Vitality | Lifeline | 4 | 550 | +5 HP on wave clear per rank |
| Vitality | Second Wind | 1 | 6,000 | Once per run revive with 35% HP |
| Vitality | Aerial Bracing | 5 | 500 | -3% airborne damage per rank |
| Vitality | Hazard Boots | 5 | 450 | -6% environmental hazard damage per rank |
| Vitality | Second Breath | 4 | 750 | Once per stage below 30% HP, regenerate 1.25% max HP/s for 4s per rank |
| Blade | Sharpness | 8 | 375 | +6% damage scale per rank; max damage scales separately by 5% |
| Blade | Long Arm | 5 | 425 | +12 aim radius/max reach and +6 blade length per rank |
| Blade | Throwing Arm | 6 | 400 | +8% thrown damage per rank |
| Blade | Sling Grip | 5 | 500 | -4% thrown-blade release recovery per rank |
| Blade | Recall Window | 4 | 550 | Recall 0.10s earlier per rank |
| Tempo | Swiftness | 6 | 350 | +4% move speed per rank |
| Tempo | Conditioning | 6 | 375 | -6% dash cooldown per rank |
| Tempo | Aether Step | 1 | 3,500 | Extra air dash charge |
| Tempo | Momentum Transfer | 5 | 450 | +6% dash momentum carry per rank |
| Fortune | Head Start | 1 | 3,000 | Start with random non-unique upgrade |
| Fortune | Coin Magnet | 5 | 650 | +8% score-derived coins per rank |
| Fortune | Warding | 2 | 1,100 | One starting one-hit shield per rank |
| Fortune | Reserve Pick | 1 | 6,500 | Reserve an unchosen card for next normal draft |
| Fortune | Reroll | 3 | 3,000 / 5,500 / 9,000 | One normal-draft reroll charge per rank, shared across run |
| Fortune | Expanded Draft | 1 | 10,000 | Four normal draft cards instead of three |

Prices above are base prices, not an additional shop source of truth. Existing cost formula uses `Math.round(base * (1 + .28*level + .09*level*level) / 25) * 25`, except explicit `costs` arrays. Use runtime `META.cost`, `META.canBuy`, and authoritative effects; do not duplicate this table or formula in production code. Example at 4,200 coins: Toughness rank 2→3, +24→+36 HP, 625 coins, 3,575 remaining; Thick Skin rank 1→2, 650; Lifeline rank 1→2, 750. Sharpness rank 2→3 gives rounded +12%→+19% damage-scale bonus (do not confuse with separately scaled max damage). Conditioning rank 1→2 gives rounded −6%→−12% dash cooldown. Reroll uses fixed array costs. At max, show MAX instead of offering a purchase. At rank zero, handle one-off `now()` functions carefully: several return the unlocked effect even when passed zero; display not unlocked. Use actual state to build comparisons and avoid misleading compound rounding.

#### Shards

Current cosmetic slots with ready rendering hooks: blade, trail, spark, title, banner. Other planned slots exist but are not ready; do not expose them as usable. Current snapshot handles ownership, loadouts, collections, locks and fresh items; grid uses color swatches. Replace swatches with meaningful static previews; animate only the selected cosmetic, respect reduced motion. Blade: actual equipped weapon geometry/tint. Trail: looping swing demonstration. Hit sparks: impact burst. Titles and banners: miniature passport. Separate preview from equip/purchase; never silently change actual loadout. Loadout management and collections open inside the same sheet on demand, not permanently taking over the body. Keep existing grants, collection conditions, ownership and persistence. Collection reward is not a purchase.

| Example | Tier | Shards | Look from catalog |
|---|---|---:|---|
| Violet Trail | Common | 25 | `#7a4ff0` |
| Blue Trail | Rare | 150 | `#2f7bd6`, `#5b9cf0` |
| Rootbound Trail | Epic | 400 | `#2f9e6b`, `#a8a032`, hold fade |
| Silver Blade | Rare | 150 | `#8a97b0`, `#b4c4dc`, `#6f86b8` |
| Blue Sparks | Rare | 150 | `#4f9fe0`, `#8ec5f0`, line burst |
| Wanderer | Common | 25 | WANDERER |
| Violet Banner | Common | 25 | `#1b2130`, `#7a4ff0`, split |
| Rootbound Banner | Epic | 400 | `#1f4a34`, `#a8a032`, split |
| Root Collector | Epic | Collection reward | ROOT COLLECTOR |

Existing tiers: common 25, rare 150, epic 400, legendary 900. Rootbound Collection unlock is a Rootbound boss defeat; reward is Root Collector. Show actual per-item and collection requirements from the snapshot, not a new assumption about purchase availability. Example collection screen: 1/2 collected, trail owned, banner 400; example browser uses a different illustrative state (trail unowned and purchasable). These are independent scenarios, not a single consistent save.

Example loadout: Default — Silver Blade, Violet Trail, Blue Sparks, Wanderer, Violet Banner. Preserve named preset switching, new/rename/delete (including existing confirmation) and equip rules. No new cosmetics, theme unlock economy or balance changes in this proposal.

## 3. Select Run / Play — highest-priority correction

`src/presentation/screens/menu-setup.ts` uses fixed desktop columns `modeX=240,width=380; difficultyX=640,width=360; weaponX=1020,width=340`. The START button uses `Math.max(300, Math.round(canvas.measureText(view.startSummary).width) + 110)`; DRILLS and CO-OP are anchored relative to this changing width. The START summary varies by mode/difficulty/weapon; training hides difficulty. The difficulty slot becomes a text box, descriptions use measured heights, weapon detail follows the measured description, and mode-dependent information replaces the stakes band. Compact setup returns before the desktop stakes/coop rendering; do not assume all content is equivalent across densities. These are verified source observations, not screenshot findings. Different column widths alone are not necessarily a defect; use equal columns as a design trial rather than arbitrarily changing all widths.

Keep the three-column setup: MODE, DIFFICULTY, WEAPON. Align column headings, rows, top and bottom edges. Reserve fixed description and details areas with measured wrapping or an explicit detail view; never let descriptions push the footer. Separate run summary from button size. START, DRILLS, BACK and CO-OP have reserved, stable locations; when an action is unavailable, leave its slot empty or communicate unavailability without moving unrelated actions. Do not make a fake disabled button for a route that does not exist. Preserve stable keyboard/controller focus with clear entry/back semantics. One proposal puts BACK in the left footer for this screen; verify whether the shared centered BACK convention should instead win. The owner has not approved that exception.

Public mode catalog: Adventure, Endless, Gauntlet, Playground, Tutorial; engineering-only Boss Test and Enemy Test must not leak into release. Difficulty: Easy, Normal, Hard, Extreme, One-Hit. Weapon roster: Sword, Hammer, Greatsword, Chainblade, Riftlock. Current mode catalog supports co-op in Endless (and surface policy must admit it); other modes do not. Playground/Tutorial have mode-controlled difficulty and omit score/bounty information. Keep first-run tutorial routing, Drills eligibility, selected boss picker in permitted engineering surfaces, selection persistence and co-op joining/joined states. Do not collapse the columns when training is selected. Personal best and daily bounties get a small stable context band; any new detailed bounty/weapon view or action requires owner review and proper semantic routing (not a dead link).

Example selection states for testing: Endless / Normal / Sword, Endless / One-Hit / Greatsword, Adventure / Hard / Chainblade, Gauntlet / Extreme / Riftlock, Playground / mode-controlled / Hammer, Tutorial / mode-controlled / Sword, co-op available/joining/joined, first-run and post-tutorial, engineering Boss Test/Enemy Test. All must preserve unrelated anchor geometry. Sample descriptions and weapon illustrations below are schematic; use actual catalog copy/geometry at implementation.

## 4. Other menus — redesign only where useful

| Screen | Current source observation | Proposed change | Priority |
|---|---|---|---|
| Main menu | Fixed desktop rail and title anchors; live scene, identity currencies, PLAY, navigation and music row; pending finale recovery | Keep rail and open world; refine spacing, button rhythm, padding/focus, identity strip; preserve pending-finale action and tutorial-first PLAY | Low |
| Codex | Abilities, Bestiary, Guide, Story; card grids, filters and tier inspection | Browse + inspect for ability/bestiary only; compact card thumbnails; full effects, tiers/stacks, counterplay; search optional pending owner review; retain Guide/Story reading layout | High |
| Profile | Passport with title/banner, Bests/Stats/Replays; desktop replay row reserves 482 px for five actions | Compact passport featuring actual cosmetics; aligned records; WATCH prominent, management actions optionally secondary if all remain accessible; preserve sign-in/cloud state, journey, import/export/pin/share/delete | Medium-high |
| Achievements | Daily challenge cards, progression band, category tabs, permanent grid | Compact daily section, preserve reward/expiry/progress, optional All/In progress/Unlocked filter, scan-friendly rows or cards, no extra navigation panels | Medium |
| Leaderboards | Mode/difficulty filters, podium (140 logical px), ranked table, own rank, Replay Feed | Smaller podium, stable filter/table columns, more room for ranks, visible own position; keep time and WATCH, feed, loading/error/empty states | Medium |
| Settings | Fixed shared control-column alignment; stepper/toggle/info/action rows, reset header | Keep layout; consistent labels and measured row heights, align controls and reset; sliders only a proposal, no need to replace steppers. Future appearance settings belong here | Low |
| Music | Dedicated Home/Radio/Songs/Settings/stage collection rail, library content and transport | Keep library-specific composition, preserve stage collections, transport, state and compact layout; shared tokens and spacing only | Low |
| Replay playback | Dark top info and fixed bottom progress/transport; Practice/Race when applicable | Retain gameplay-first full world; fix only evidenced alignment/overflow; no forced sheet; preserve replay workflow and retired ruleset behavior | Low |

In-run pause/results/draft/reserve/tier-up/revive/quit confirmation and Playground are separate gameplay compositions, not candidates for automatic shop-sheet migration. Preserve existing overlay arming, input guards and gameplay visibility. Any redesign there requires separate evidence and owner direction.

## 5. Shared compositions and future customization

1. Open rail — main menu, living scene is the hero.
2. Selection sheet — Select Run, aligned columns and fixed action band.
3. Browser + inspector — Shop and Codex browse tabs; one selection, one detail surface.
4. Content sheet — Profile, Achievements, Leaderboards, Settings, reading/table/list layouts.
5. Library — Music's existing rail + content + transport.
6. Transport — Replay playback; unobstructed arena.

Shared frame, semantic action vocabulary, focus/scroll, tokens and reusable row/card primitives should be extended in place. Do not build speculative frameworks. Layout, UI theme (semantic surfaces, typography, contrast, accents) and living background (attract scene/biome choices) can later be independently configurable. Example themes Original (paper `#f3f3eb`), Obsidian (`#121b26`), Ember (`#2b2324`, accent `#e5a455`) are exploratory, not production tokens. Do not add a theme store, background unlocks, custom settings or new persistence until owner approves them. Respect contrast, semantic gold/cyan distinctions, reduced motion and performance when that work eventually occurs.

## 6. Visual reference index and sample fixtures

The following visual appendix contains standalone SVG source for each reconstructed concept; there is no external image dependency. GitHub and many Markdown viewers show the fenced SVG as code, not a rendered image. Save any block as an `.svg` file or use the companion HTML visual reference to view the diagrams. The previous interactive chat controls are represented as state specifications and static illustrations; this is not a pixel-identical export of chat UI or a functioning game. All background shapes, fighters and blade depictions are original illustrative vectors, not Tear screenshots. Every scene uses schematic mountains, platforms, actors and swing arcs to communicate how much living background remains visible.

Sample fixture data: 4,200 coins, 8,750 lifetime earned, 1,240 shards, 12/92 owned ranks (example aggregate), example category ranks 4/33 Vitality, 3/28 Blade, 3/18 Tempo, 2/13 Fortune. The sample player has 18 achievement unlocks; mockup totals such as 60 are not verified catalog counts. Example records (Adventure Normal wave 30 28:12 84,200; Endless Hard wave 42 35:09 126,800; Gauntlet Normal — 18:24 52,400), leaderboard names Runner A–G, scores and replay times are fictitious. Example cosmetics and price data are verified as listed in section 2; sample ownership and eligibility are illustrative. Example daily challenge labels are placeholders, not the live daily challenge catalog. All dimensions and labels below are proposals, not owner-approved final UI.

### A01 — Existing geometry (schematic)

1600×900 authored canvas shown at 60% scale; exact current sheet x=180, y=44, w=1240, h=820. No actual screen capture.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="108" y="26" width="744" height="492" fill="#f5f4ef" stroke="#8d9c95" stroke-width="1" opacity="1"/>
<rect x="108" y="26" width="744" height="3" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<text x="480" y="253" font-family="Courier New, monospace" font-size="25" fill="#35443c" font-weight="bold" text-anchor="middle" letter-spacing="0">CURRENT FIELD SHEET</text>
<text x="480" y="283" font-family="Courier New, monospace" font-size="15" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">1240 × 820 logical px · 70.6% coverage</text>
</svg>
```

### A02 — Refined geometry

Trial size: wider but shorter, more scenery overall; same safe canvas and solid sheet.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">PROPOSED FIELD SHEET</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="480" y="250" font-family="Courier New, monospace" font-size="28" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">1320 × 710</text>
<text x="480" y="279" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">65.1% coverage · centered · 140 / 95 logical px margins</text>
</svg>
```

### A03 — Original Shards V1

Archived full-screen three-area concept, useful features retained but geometry superseded.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<text x="28" y="57" font-family="Courier New, monospace" font-size="34" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="220" y="54" font-family="Courier New, monospace" font-size="16" fill="#13c4d6" font-weight="normal" text-anchor="start" letter-spacing="0">UPGRADES     SHARDS</text>
<text x="932" y="54" font-family="Courier New, monospace" font-size="25" fill="#13c4d6" font-weight="bold" text-anchor="end" letter-spacing="0">⬡ 1,240</text>
<path d="M28 82H932" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="28" y="109" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">CATEGORIES</text>
<rect x="28" y="125" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="151.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Blade</text>
<rect x="28" y="180" width="150" height="45" fill="#17232d" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="103.0" y="206.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="middle" letter-spacing="0">Swing trail</text>
<rect x="28" y="235" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="261.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Hit sparks</text>
<rect x="28" y="290" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="316.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Title</text>
<rect x="28" y="345" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="371.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Banner</text>
<path d="M28 500H932" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="28" y="510" width="110" height="22" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="83.0" y="525.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="195.0" y="125" width="168.5" height="116" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="202.0" y="132" width="154.5" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M215.0 181Q249.55 118 343.5 148.25Q279.25 149.31 237.67000000000002 185Z" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M215.0 181Q249.55 118 343.5 148.25" fill="none" stroke="#13c4d6" stroke-width="2.4" opacity="1"/>
<g transform="translate(289.645 168.92000000000002) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="204.0" y="208" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Default</text>
<text x="204.0" y="223" font-family="Courier New, monospace" font-size="10" fill="#13c4d6" font-weight="normal" text-anchor="start" letter-spacing="0">EQUIPPED</text>
<rect x="371.5" y="125" width="168.5" height="116" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="378.5" y="132" width="154.5" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M391.5 181Q426.05 118 520.0 148.25Q455.75 149.31 414.17 185Z" fill="#7a4ff0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M391.5 181Q426.05 118 520.0 148.25" fill="none" stroke="#7a4ff0" stroke-width="2.4" opacity="1"/>
<g transform="translate(466.145 168.92000000000002) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="380.5" y="208" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Violet Trail</text>
<text x="380.5" y="223" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 25</text>
<rect x="195.0" y="251" width="168.5" height="116" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="202.0" y="258" width="154.5" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M215.0 307Q249.55 244 343.5 274.25Q279.25 275.31 237.67000000000002 311Z" fill="#5b9cf0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M215.0 307Q249.55 244 343.5 274.25" fill="none" stroke="#5b9cf0" stroke-width="2.4" opacity="1"/>
<g transform="translate(289.645 294.92) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="204.0" y="334" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Blue Trail</text>
<text x="204.0" y="349" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 150</text>
<rect x="371.5" y="251" width="168.5" height="116" fill="#17232d" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<rect x="378.5" y="258" width="154.5" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M391.5 307Q426.05 244 520.0 274.25Q455.75 275.31 414.17 311Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M391.5 307Q426.05 244 520.0 274.25" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M411.2 309Q455.75 265 513.0 275.31" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(466.145 294.92) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="380.5" y="334" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Trail</text>
<text x="380.5" y="349" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 400</text>
<rect x="560" y="125" width="372" height="180" fill="#0a1319" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="570" y="140" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">PREVIEW</text>
<path d="M586 294Q678.0 128 906 184.0Q746.0 187.12 650.8 298Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M586 294Q678.0 128 906 184.0" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M644.0 296Q746.0 149 899 187.12" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(769.8 244.84) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="560" y="328" font-family="Courier New, monospace" font-size="10" fill="#9abc9c" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC · ROOTBOUND COLLECTION</text>
<text x="560" y="353" font-family="Courier New, monospace" font-size="21" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">ROOTBOUND TRAIL</text>
<text x="560" y="368" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Green and gold swing trail.</text>
<rect x="560" y="381" width="372" height="34" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="746.0" y="402.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UNLOCK  ·  ⬡ 400</text>
</svg>
```

### A04 — Original Upgrades V1

Archived full-screen Armory Ledger with category rail and inspector.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<text x="28" y="57" font-family="Courier New, monospace" font-size="34" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="220" y="54" font-family="Courier New, monospace" font-size="16" fill="#e0a326" font-weight="normal" text-anchor="start" letter-spacing="0">UPGRADES     SHARDS</text>
<text x="932" y="54" font-family="Courier New, monospace" font-size="25" fill="#e0a326" font-weight="bold" text-anchor="end" letter-spacing="0">◆ 4,200</text>
<path d="M28 82H932" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="28" y="109" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">CATEGORIES</text>
<rect x="28" y="125" width="150" height="45" fill="#17232d" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="103.0" y="151.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="middle" letter-spacing="0">Vitality</text>
<rect x="28" y="180" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="206.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Blade</text>
<rect x="28" y="235" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="261.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Tempo</text>
<rect x="28" y="290" width="150" height="45" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="103.0" y="316.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Fortune</text>
<path d="M28 500H932" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="28" y="510" width="110" height="22" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="83.0" y="525.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="195" y="125" width="345" height="43" fill="#17232d" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="207" y="145" font-family="Courier New, monospace" font-size="14" fill="#e0a326" font-weight="normal" text-anchor="start" letter-spacing="0">♥</text>
<text x="229" y="145" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Toughness</text>
<rect x="385" y="135" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="135" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="409" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="415" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="421" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="427" y="135" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="145" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">2/8</text>
<text x="530" y="145" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 625</text>
<rect x="195" y="172" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="192" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">▣</text>
<text x="229" y="192" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Thick Skin</text>
<rect x="385" y="182" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="182" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="182" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="182" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="409" y="182" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="415" y="182" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="192" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">1/6</text>
<text x="530" y="192" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 650</text>
<rect x="195" y="219" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="239" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">✚</text>
<text x="229" y="239" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Lifeline</text>
<rect x="385" y="229" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="229" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="229" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="229" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="239" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">1/4</text>
<text x="530" y="239" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 750</text>
<rect x="195" y="266" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="286" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">✦</text>
<text x="229" y="286" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Second Wind</text>
<rect x="385" y="276" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="286" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">0/1</text>
<text x="530" y="286" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 6,000</text>
<rect x="195" y="313" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="333" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">△</text>
<text x="229" y="333" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Aerial Bracing</text>
<rect x="385" y="323" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="323" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="323" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="323" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="409" y="323" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="333" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">0/5</text>
<text x="530" y="333" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 500</text>
<rect x="195" y="360" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="380" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">▱</text>
<text x="229" y="380" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Hazard Boots</text>
<rect x="385" y="370" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="370" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="370" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="370" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="409" y="370" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="380" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">0/5</text>
<text x="530" y="380" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 450</text>
<rect x="195" y="407" width="345" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="207" y="427" font-family="Courier New, monospace" font-size="14" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">♨</text>
<text x="229" y="427" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Second Breath</text>
<rect x="385" y="417" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="417" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="417" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="417" width="4" height="8" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="454" y="427" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">0/4</text>
<text x="530" y="427" font-family="Courier New, monospace" font-size="11" fill="#d7b46e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 750</text>
<text x="560" y="137" font-family="Courier New, monospace" font-size="10" fill="#c6a669" font-weight="normal" text-anchor="start" letter-spacing="0">VITALITY</text>
<text x="560" y="165" font-family="Courier New, monospace" font-size="24" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">TOUGHNESS</text>
<text x="560" y="184" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">+12 starting max HP per level.</text>
<text x="560" y="206" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">RANK 2 / 8</text>
<rect x="560.0" y="213" width="43.875" height="7" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="606.875" y="213" width="43.875" height="7" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="653.75" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="700.625" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="747.5" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="794.375" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="841.25" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="888.125" y="213" width="43.875" height="7" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<text x="560" y="250" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">CURRENT</text>
<text x="768.32" y="250" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">NEXT RANK</text>
<text x="560" y="277" font-family="Courier New, monospace" font-size="25" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">+24 HP</text>
<text x="768.32" y="277" font-family="Courier New, monospace" font-size="25" fill="#e0a326" font-weight="bold" text-anchor="start" letter-spacing="0">+36 HP</text>
<path d="M560 292H932" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="560" y="312" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">AFTER PURCHASE</text>
<text x="932" y="312" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 3,575</text>
<rect x="560" y="323" width="372" height="34" fill="#e0a326" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="746.0" y="344.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UPGRADE  ·  ◆ 625</text>
</svg>
```

### A05 — Upgrades V2

Preferred two-area centered paper sheet; example costs and player state from section 2.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="280" y="92" font-family="Courier New, monospace" font-size="12" fill="#e0a326" font-weight="bold" text-anchor="middle" letter-spacing="0">UPGRADES</text>
<path d="M240 101H320" fill="none" stroke="#e0a326" stroke-width="2" opacity="1"/>
<text x="392" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">SHARDS</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#e0a326" font-weight="bold" text-anchor="end" letter-spacing="0">◆ 4,200</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="136" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">PERMANENT UPGRADES</text>
<text x="852" y="136" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">12 / 92 RANKS OWNED</text>
<rect x="108" y="148" width="96" height="26" fill="#ebeee7" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="156.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">VITALITY</text>
<rect x="212" y="148" width="96" height="26" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="260.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BLADE</text>
<rect x="316" y="148" width="96" height="26" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="364.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">TEMPO</text>
<rect x="420" y="148" width="96" height="26" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="468.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">FORTUNE</text>
<path d="M533 148V415" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="108" y="184" width="408" height="29" fill="#ebeee7" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="120" y="204" font-family="Courier New, monospace" font-size="14" fill="#e0a326" font-weight="normal" text-anchor="start" letter-spacing="0">♥</text>
<text x="142" y="204" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Toughness</text>
<rect x="361" y="194" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="194" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="385" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="397" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="403" y="194" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="204" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">2/8</text>
<text x="506" y="204" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 625</text>
<rect x="108" y="217" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="237" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">▣</text>
<text x="142" y="237" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Thick Skin</text>
<rect x="361" y="227" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="227" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="227" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="227" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="385" y="227" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="391" y="227" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="237" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">1/6</text>
<text x="506" y="237" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 650</text>
<rect x="108" y="250" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="270" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">✚</text>
<text x="142" y="270" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Lifeline</text>
<rect x="361" y="260" width="4" height="8" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="260" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="260" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="260" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="270" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">1/4</text>
<text x="506" y="270" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 750</text>
<rect x="108" y="283" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="303" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">✦</text>
<text x="142" y="303" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Second Wind</text>
<rect x="361" y="293" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="303" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">0/1</text>
<text x="506" y="303" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 6,000</text>
<rect x="108" y="316" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="336" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">△</text>
<text x="142" y="336" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Aerial Bracing</text>
<rect x="361" y="326" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="326" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="326" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="326" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="385" y="326" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="336" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">0/5</text>
<text x="506" y="336" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 500</text>
<rect x="108" y="349" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="369" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">▱</text>
<text x="142" y="369" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Hazard Boots</text>
<rect x="361" y="359" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="359" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="359" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="359" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="385" y="359" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="369" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">0/5</text>
<text x="506" y="369" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 450</text>
<rect x="108" y="382" width="408" height="29" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="402" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">♨</text>
<text x="142" y="402" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Second Breath</text>
<rect x="361" y="392" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="367" y="392" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="373" y="392" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="379" y="392" width="4" height="8" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="430" y="402" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">0/4</text>
<text x="506" y="402" font-family="Courier New, monospace" font-size="11" fill="#8a641b" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 750</text>
<text x="552" y="196" font-family="Courier New, monospace" font-size="10" fill="#926b25" font-weight="normal" text-anchor="start" letter-spacing="0">VITALITY</text>
<text x="552" y="224" font-family="Courier New, monospace" font-size="24" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">TOUGHNESS</text>
<text x="552" y="243" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">+12 starting max HP per level.</text>
<text x="552" y="265" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">RANK 2 / 8</text>
<rect x="552.0" y="272" width="34.875" height="7" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="589.875" y="272" width="34.875" height="7" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<rect x="627.75" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="665.625" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="703.5" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="741.375" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="779.25" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="817.125" y="272" width="34.875" height="7" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<text x="552" y="309" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">CURRENT</text>
<text x="720.0" y="309" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">NEXT RANK</text>
<text x="552" y="336" font-family="Courier New, monospace" font-size="25" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">+24 HP</text>
<text x="720.0" y="336" font-family="Courier New, monospace" font-size="25" fill="#956817" font-weight="bold" text-anchor="start" letter-spacing="0">+36 HP</text>
<path d="M552 351H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="552" y="371" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">AFTER PURCHASE</text>
<text x="852" y="371" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 3,575</text>
<rect x="552" y="382" width="300" height="34" fill="#e0a326" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="702.0" y="403.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UPGRADE  ·  ◆ 625</text>
</svg>
```

### A06 — Shards V2

Preferred two-area centered sheet on a darker living biome. Light and dark are illustrative, not separate tab-mandated themes.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#24354b" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#d8e5e8" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#384e64" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#25394d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#172a3a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#101c28" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#29404a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#c1d7de" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#c1d7de" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="280" y="92" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">UPGRADES</text>
<text x="392" y="92" font-family="Courier New, monospace" font-size="12" fill="#13c4d6" font-weight="bold" text-anchor="middle" letter-spacing="0">SHARDS</text>
<path d="M352 101H432" fill="none" stroke="#13c4d6" stroke-width="2" opacity="1"/>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#13c4d6" font-weight="bold" text-anchor="end" letter-spacing="0">⬡ 1,240</text>
<path d="M108 114H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="136" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">COSMETICS ONLY</text>
<text x="852" y="136" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">LOADOUT: DEFAULT  ⌄</text>
<rect x="108" y="148" width="70" height="26" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="143.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BLADE</text>
<rect x="184" y="148" width="70" height="26" fill="#17232d" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="219.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#e4edf0" font-weight="bold" text-anchor="middle" letter-spacing="0">TRAILS</text>
<rect x="260" y="148" width="70" height="26" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="295.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">SPARKS</text>
<rect x="336" y="148" width="70" height="26" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="371.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">TITLES</text>
<rect x="412" y="148" width="70" height="26" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="447.0" y="164.4" font-family="Courier New, monospace" font-size="10" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BANNERS</text>
<text x="852" y="165" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">COLLECTIONS  ›</text>
<path d="M533 148V415" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="108.0" y="184" width="200.0" height="104" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="115.0" y="191" width="186.0" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M128.0 240Q172.0 177 288.0 207.25Q208.0 208.31 157.6 244Z" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M128.0 240Q172.0 177 288.0 207.25" fill="none" stroke="#13c4d6" stroke-width="2.4" opacity="1"/>
<g transform="translate(220.6 227.92000000000002) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="117.0" y="267" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Default</text>
<text x="117.0" y="282" font-family="Courier New, monospace" font-size="10" fill="#13c4d6" font-weight="normal" text-anchor="start" letter-spacing="0">EQUIPPED</text>
<rect x="316.0" y="184" width="200.0" height="104" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="323.0" y="191" width="186.0" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M336.0 240Q380.0 177 496.0 207.25Q416.0 208.31 365.6 244Z" fill="#7a4ff0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M336.0 240Q380.0 177 496.0 207.25" fill="none" stroke="#7a4ff0" stroke-width="2.4" opacity="1"/>
<g transform="translate(428.6 227.92000000000002) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="325.0" y="267" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Violet Trail</text>
<text x="325.0" y="282" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 25</text>
<rect x="108.0" y="296" width="200.0" height="104" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="115.0" y="303" width="186.0" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M128.0 352Q172.0 289 288.0 319.25Q208.0 320.31 157.6 356Z" fill="#5b9cf0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M128.0 352Q172.0 289 288.0 319.25" fill="none" stroke="#5b9cf0" stroke-width="2.4" opacity="1"/>
<g transform="translate(220.6 339.92) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="117.0" y="379" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Blue Trail</text>
<text x="117.0" y="394" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 150</text>
<rect x="316.0" y="296" width="200.0" height="104" fill="#17232d" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<rect x="323.0" y="303" width="186.0" height="60" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M336.0 352Q380.0 289 496.0 319.25Q416.0 320.31 365.6 356Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M336.0 352Q380.0 289 496.0 319.25" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M362.0 354Q416.0 310 489.0 320.31" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(428.6 339.92) rotate(38) scale(0.6235294117647059)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="325.0" y="379" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Trail</text>
<text x="325.0" y="394" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 400</text>
<rect x="552" y="184" width="300" height="112" fill="#0a1319" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="562" y="199" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">PREVIEW</text>
<path d="M578 285Q648.4 187 826 226.0Q702.0 227.76 626.96 289Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M578 285Q648.4 187 826 226.0" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M621.6 287Q702.0 208 819 227.76" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(720.76 260.32) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="552" y="319" font-family="Courier New, monospace" font-size="10" fill="#9abc9c" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC · ROOTBOUND COLLECTION</text>
<text x="552" y="344" font-family="Courier New, monospace" font-size="21" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">ROOTBOUND TRAIL</text>
<text x="552" y="359" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Green and gold swing trail.</text>
<rect x="552" y="372" width="300" height="34" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="702.0" y="393.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UNLOCK  ·  ⬡ 400</text>
</svg>
```

### A07 — Collection inspection

Secondary view inside the sheet; independent illustrative state, reward is not purchasable.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#24354b" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#d8e5e8" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#384e64" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#25394d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#172a3a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#101c28" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#29404a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#c1d7de" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#c1d7de" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">ROOTBOUND COLLECTION</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#13c4d6" font-weight="bold" text-anchor="end" letter-spacing="0">⬡ 1,240</text>
<path d="M108 114H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="140" font-family="Courier New, monospace" font-size="12" fill="#9abc9c" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC COLLECTION  ·  DEFEAT ROOTBOUND</text>
<text x="852" y="140" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">1 / 2 COLLECTED</text>
<rect x="108" y="157" width="364" height="180" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="118" y="167" width="344" height="112" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M138 260Q225.2 160 442 199.5Q290.0 201.3 199.28 264Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M138 260Q225.2 160 442 199.5" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M192.8 262Q290.0 181 435 201.3" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(312.67999999999995 234.6) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="120" y="302" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Trail</text>
<text x="120" y="324" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">✓ OWNED</text>
<rect x="488" y="157" width="364" height="180" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="498" y="167" width="344" height="112" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<rect x="512" y="194" width="316" height="55" fill="#1f4a34" stroke="none" stroke-width="1" opacity="1"/>
<path d="M678 194H828V249H708Z" fill="#a8a032" stroke="none" stroke-width="1" opacity="1"/>
<text x="526" y="227" font-family="Courier New, monospace" font-size="16" fill="#e9efde" font-weight="bold" text-anchor="start" letter-spacing="0">PLAYER</text>
<text x="500" y="302" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Banner</text>
<text x="500" y="324" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">⬡ 400</text>
<text x="108" y="373" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">COMPLETION REWARD</text>
<text x="108" y="398" font-family="Courier New, monospace" font-size="20" fill="#9abc9c" font-weight="bold" text-anchor="start" letter-spacing="0">ROOT COLLECTOR  ·  TITLE</text>
</svg>
```

### A08 — Loadout management

Combined cosmetic look, edit individual slots, named preset controls; existing delete confirmation retained.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#24354b" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#d8e5e8" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#384e64" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#25394d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#172a3a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#101c28" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#29404a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#c1d7de" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#c1d7de" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">LOADOUTS</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#13c4d6" font-weight="bold" text-anchor="end" letter-spacing="0">DEFAULT  ⌄</text>
<path d="M108 114H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="108" y="145" width="320" height="250" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M135 328Q210.8 168 401 222.5Q268.0 225.5 187.92000000000002 332Z" fill="#7a4ff0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M135 328Q210.8 168 401 222.5" fill="none" stroke="#7a4ff0" stroke-width="2.4" opacity="1"/>
<g transform="translate(288.02 281.0) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="122" y="375" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">CURRENT COMBINED LOOK</text>
<rect x="446" y="145" width="406" height="34" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="458" y="167" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Blade</text>
<text x="840" y="167" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">Silver Blade  ›</text>
<rect x="446" y="185" width="406" height="34" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="458" y="207" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Swing trail</text>
<text x="840" y="207" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">Violet Trail  ›</text>
<rect x="446" y="225" width="406" height="34" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="458" y="247" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Hit sparks</text>
<text x="840" y="247" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">Blue Sparks  ›</text>
<rect x="446" y="265" width="406" height="34" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="458" y="287" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Title</text>
<text x="840" y="287" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">Wanderer  ›</text>
<rect x="446" y="305" width="406" height="34" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="458" y="327" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Banner</text>
<text x="840" y="327" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">Violet Banner  ›</text>
<rect x="446" y="359" width="126" height="36" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="509.0" y="381.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">+ NEW</text>
<rect x="582" y="359" width="126" height="36" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="645.0" y="381.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">RENAME</text>
<rect x="718" y="359" width="126" height="36" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="781.0" y="381.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">DELETE</text>
</svg>
```

### A09 — Cosmetic preview card families

Static card previews appropriate to type. Selected item may animate; illustration not actual runtime draw routines.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<rect x="28" y="22" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="38" y="32" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<g transform="translate(172 106) rotate(38) scale(1.5)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="40" y="207" font-family="Courier New, monospace" font-size="11" fill="#b4c4dc" font-weight="normal" text-anchor="start" letter-spacing="0">RARE</text>
<text x="40" y="229" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Silver Blade</text>
<text x="304" y="247" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 150</text>
<rect x="336" y="22" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="346" y="32" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M366 161Q430.4 35 594 81.0Q480.0 83.32 410.56 165Z" fill="#7a4ff0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M366 161Q430.4 35 594 81.0" fill="none" stroke="#7a4ff0" stroke-width="2.4" opacity="1"/>
<g transform="translate(497.36 126.24) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="348" y="207" font-family="Courier New, monospace" font-size="11" fill="#7a4ff0" font-weight="normal" text-anchor="start" letter-spacing="0">COMMON</text>
<text x="348" y="229" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Violet Trail</text>
<text x="612" y="247" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 25</text>
<rect x="644" y="22" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="654" y="32" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M800.0 106.0L836.0 106.0" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M779.2 114.1L747.4 143.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M789.0 94.0L793.4 44.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M795.3 115.5L817.2 144.1" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M776.2 103.9L733.8 96.4" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M798.1 99.6L840.3 72.7" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M784.9 117.6L775.5 152.4" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M782.5 95.3L762.7 57.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M799.3 110.1L846.2 127.3" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M776.9 110.6L743.6 124.3" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M793.1 95.1L811.3 56.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M791.6 117.5L806.5 165.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M777.6 100.0L746.5 81.9" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<path d="M799.7 103.4L841.7 94.2" fill="none" stroke="#5b9cf0" stroke-width="2.5" opacity="1"/>
<text x="656" y="207" font-family="Courier New, monospace" font-size="11" fill="#5b9cf0" font-weight="normal" text-anchor="start" letter-spacing="0">RARE</text>
<text x="656" y="229" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Blue Sparks</text>
<text x="920" y="247" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 150</text>
<rect x="28" y="276" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="38" y="286" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<rect x="52" y="334" width="240" height="50" fill="#1f4a34" stroke="none" stroke-width="1" opacity="1"/>
<path d="M184 334H292V384H210Z" fill="#a8a032" stroke="none" stroke-width="1" opacity="1"/>
<text x="64" y="364" font-family="Courier New, monospace" font-size="15" fill="#eaf4df" font-weight="bold" text-anchor="start" letter-spacing="0">PLAYER</text>
<text x="40" y="461" font-family="Courier New, monospace" font-size="11" fill="#a8a032" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC</text>
<text x="40" y="483" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Banner</text>
<text x="304" y="501" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 400</text>
<rect x="336" y="276" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="346" y="286" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<text x="480" y="346" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">PLAYER TITLE</text>
<text x="480" y="375" font-family="Courier New, monospace" font-size="20" fill="#bbc4ce" font-weight="bold" text-anchor="middle" letter-spacing="0">WANDERER</text>
<text x="348" y="461" font-family="Courier New, monospace" font-size="11" fill="#bbc4ce" font-weight="normal" text-anchor="start" letter-spacing="0">COMMON</text>
<text x="348" y="483" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Wanderer</text>
<text x="612" y="501" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 25</text>
<rect x="644" y="276" width="288" height="234" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="654" y="286" width="268" height="154" fill="#0a1319" stroke="none" stroke-width="1" opacity="1"/>
<path d="M674 415Q738.4 289 902 335.0Q788.0 337.32 718.56 419Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M674 415Q738.4 289 902 335.0" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M713.6 417Q788.0 310 895 337.32" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(805.36 380.24) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="656" y="461" font-family="Courier New, monospace" font-size="11" fill="#2f9e6b" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC</text>
<text x="656" y="483" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Trail</text>
<text x="920" y="501" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 400</text>
</svg>
```

### A10 — Upgrade categories and states

Earlier category emblem idea reduced to small identifiers; incremental vs mechanic unlock and disabled/max states remain distinct.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<text x="28" y="46" font-family="Courier New, monospace" font-size="24" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">UPGRADE STATE AND CATEGORY LANGUAGE</text>
<rect x="28" y="65" width="215" height="110" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="135" y="109" font-family="Courier New, monospace" font-size="32" fill="#c97474" font-weight="bold" text-anchor="middle" letter-spacing="0">♥</text>
<text x="135" y="135" font-family="Courier New, monospace" font-size="15" fill="#c97474" font-weight="bold" text-anchor="middle" letter-spacing="0">VITALITY</text>
<text x="135" y="155" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">Survival &amp; resilience</text>
<rect x="257" y="65" width="215" height="110" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="364" y="109" font-family="Courier New, monospace" font-size="32" fill="#829bbf" font-weight="bold" text-anchor="middle" letter-spacing="0">⚔</text>
<text x="364" y="135" font-family="Courier New, monospace" font-size="15" fill="#829bbf" font-weight="bold" text-anchor="middle" letter-spacing="0">BLADE</text>
<text x="364" y="155" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">Damage &amp; weapon control</text>
<rect x="486" y="65" width="215" height="110" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="593" y="109" font-family="Courier New, monospace" font-size="32" fill="#68b6b1" font-weight="bold" text-anchor="middle" letter-spacing="0">≫</text>
<text x="593" y="135" font-family="Courier New, monospace" font-size="15" fill="#68b6b1" font-weight="bold" text-anchor="middle" letter-spacing="0">TEMPO</text>
<text x="593" y="155" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">Movement &amp; momentum</text>
<rect x="715" y="65" width="215" height="110" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="822" y="109" font-family="Courier New, monospace" font-size="32" fill="#e0a326" font-weight="bold" text-anchor="middle" letter-spacing="0">◆</text>
<text x="822" y="135" font-family="Courier New, monospace" font-size="15" fill="#e0a326" font-weight="bold" text-anchor="middle" letter-spacing="0">FORTUNE</text>
<text x="822" y="155" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">Economy &amp; drafts</text>
<rect x="28" y="200" width="904" height="59" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="42" y="224" font-family="Courier New, monospace" font-size="17" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Toughness</text>
<text x="42" y="244" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Rank 2 / 8</text>
<rect x="702" y="209" width="216" height="41" fill="#e0a326" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="810.0" y="233.58" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UPGRADE · ◆ 625</text>
<rect x="28" y="273" width="904" height="59" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="42" y="297" font-family="Courier New, monospace" font-size="17" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Second Wind</text>
<text x="42" y="317" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Need 1,800 more coins</text>
<rect x="702" y="282" width="216" height="41" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="810.0" y="306.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">◆ 6,000</text>
<rect x="28" y="346" width="904" height="59" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="42" y="370" font-family="Courier New, monospace" font-size="17" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Aether Step</text>
<text x="42" y="390" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Extra dash unlocked</text>
<rect x="702" y="355" width="216" height="41" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="810.0" y="379.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">UNLOCKED</text>
<rect x="28" y="419" width="904" height="59" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="42" y="443" font-family="Courier New, monospace" font-size="17" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Sharpness</text>
<text x="42" y="463" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">Rank 8 / 8</text>
<rect x="702" y="428" width="216" height="41" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="810.0" y="452.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">MAX RANK</text>
</svg>
```

### A11 — Select Run: Endless

Same grid and footer anchors regardless of selected content; disabled difficulty rows or neutral mode-controlled message, optional action slot does not move others. Weapon shape is illustrative.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SELECT RUN</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="852" y="94" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">PREPARE FOR BATTLE</text>
<text x="108" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">MODE</text>
<rect x="108" y="144" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ADVENTURE</text>
<rect x="108" y="178" width="240" height="28" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<text x="228.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">ENDLESS</text>
<rect x="108" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">GAUNTLET</text>
<rect x="108" y="246" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">PLAYGROUND</text>
<rect x="108" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">TUTORIAL</text>
<path d="M108 320H348" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="108" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">ENDLESS</text>
<text x="108" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Survive waves; biomes cycle.</text>
<text x="360" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">DIFFICULTY</text>
<rect x="360" y="144" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">EASY</text>
<rect x="360" y="178" width="240" height="28" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<text x="480.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">NORMAL</text>
<rect x="360" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">HARD</text>
<rect x="360" y="246" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">EXTREME</text>
<rect x="360" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ONE-HIT</text>
<path d="M360 320H600" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="360" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">NORMAL</text>
<text x="360" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Balanced risk and rewards.</text>
<text x="612" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">WEAPON</text>
<rect x="612" y="144" width="240" height="28" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<text x="732.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">SWORD</text>
<rect x="612" y="178" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">HAMMER</text>
<rect x="612" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">GREATSWORD</text>
<rect x="612" y="246" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">CHAINBLADE</text>
<rect x="612" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">RIFTLOCK</text>
<path d="M612 320H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="612" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SWORD</text>
<text x="612" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Versatile momentum combat.</text>
<g transform="translate(822 353) rotate(38) scale(0.45)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<path d="M108 388H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="108" y="405" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">PERSONAL BEST</text>
<text x="480" y="414" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ENDLESS · NORMAL · SWORD</text>
<text x="852" y="405" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">BOUNTIES 0 / 3</text>
<rect x="108" y="435" width="744" height="36" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="108" y="435" width="112" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="164.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="232" y="435" width="116" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="290.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">DRILLS</text>
<rect x="360" y="435" width="240" height="32" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="480.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">START RUN</text>
<rect x="612" y="435" width="240" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">CO-OP +</text>
</svg>
```

### A12 — Select Run: training state

Same grid and footer anchors regardless of selected content; disabled difficulty rows or neutral mode-controlled message, optional action slot does not move others. Weapon shape is illustrative.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SELECT RUN</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="852" y="94" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">PREPARE FOR BATTLE</text>
<text x="108" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">MODE</text>
<rect x="108" y="144" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ADVENTURE</text>
<rect x="108" y="178" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ENDLESS</text>
<rect x="108" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">GAUNTLET</text>
<rect x="108" y="246" width="240" height="28" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<text x="228.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">PLAYGROUND</text>
<rect x="108" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="228.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">TUTORIAL</text>
<path d="M108 320H348" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="108" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">PLAYGROUND</text>
<text x="108" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Open arena for testing.</text>
<text x="360" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">DIFFICULTY</text>
<rect x="360" y="144" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">EASY</text>
<rect x="360" y="178" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">NORMAL</text>
<rect x="360" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">HARD</text>
<rect x="360" y="246" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">EXTREME</text>
<rect x="360" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">ONE-HIT</text>
<path d="M360 320H600" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="360" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">MODE CONTROLLED</text>
<text x="360" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Training uses its own rules.</text>
<text x="612" y="136" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">WEAPON</text>
<rect x="612" y="144" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="162.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">SWORD</text>
<rect x="612" y="178" width="240" height="28" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<text x="732.0" y="196.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">HAMMER</text>
<rect x="612" y="212" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="230.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">GREATSWORD</text>
<rect x="612" y="246" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="264.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">CHAINBLADE</text>
<rect x="612" y="280" width="240" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="298.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">RIFTLOCK</text>
<path d="M612 320H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="612" y="340" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">HAMMER</text>
<text x="612" y="358" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Heavy impact weapon.</text>
<g transform="translate(822 353) rotate(38) scale(0.45)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<path d="M108 388H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="108" y="405" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">TRAINING</text>
<text x="480" y="414" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">PLAYGROUND · HAMMER</text>
<text x="852" y="405" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">NO REWARDS</text>
<rect x="108" y="435" width="744" height="36" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="108" y="435" width="112" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="164.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="232" y="435" width="116" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="290.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">DRILLS</text>
<rect x="360" y="435" width="240" height="32" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="480.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">START RUN</text>
<rect x="612" y="435" width="240" height="32" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="732.0" y="455.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">SOLO</text>
</svg>
```

### A13 — Main menu

Preserve open rail and world; actual rail uses a soft gradient, not the schematic dark rectangle.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#24354b" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#d8e5e8" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#384e64" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#25394d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#172a3a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#101c28" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#29404a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#c1d7de" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#c1d7de" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="0" y="0" width="390" height="540" fill="#08121a" stroke="none" stroke-width="1" opacity="0.86"/>
<text x="60" y="83" font-family="Courier New, monospace" font-size="48" fill="#eff5f7" font-weight="bold" text-anchor="start" letter-spacing="6">T E A R</text>
<text x="60" y="107" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">a momentum-blade survival game</text>
<text x="60" y="131" font-family="Courier New, monospace" font-size="10" fill="#13c4d6" font-weight="normal" text-anchor="start" letter-spacing="0">NOW SHOWING — THE PALE TRAVERSE</text>
<rect x="60" y="150" width="250" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="74" y="168" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">PLAYER  ●</text>
<text x="74" y="183" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">◆ 4,200   ⬡ 1,240   ★ 18</text>
<rect x="60" y="206" width="250" height="52" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="185.0" y="238.8" font-family="Courier New, monospace" font-size="20" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">▶ PLAY</text>
<text x="185" y="248" font-family="Courier New, monospace" font-size="10" fill="#13454c" font-weight="normal" text-anchor="middle" letter-spacing="0">ENDLESS · NORMAL</text>
<rect x="60" y="271" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="289.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">SHOP</text>
<rect x="60" y="305" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="323.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">ACHIEVEMENTS</text>
<rect x="60" y="339" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="357.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">LEADERBOARDS</text>
<rect x="60" y="373" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="391.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">CODEX</text>
<rect x="60" y="407" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="425.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">SETTINGS</text>
<rect x="60" y="441" width="250" height="29" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="185.0" y="459.58" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">MUSIC</text>
<path d="M485 370Q580 183 786 272Q663 251 534 390Z" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.15"/>
<path d="M485 370Q580 183 786 272" fill="none" stroke="#13c4d6" stroke-width="3" opacity="1"/>
<g transform="translate(673 296) rotate(38) scale(1.25)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
</svg>
```

### A14 — Codex browse and inspect

Illustrative entries; inspect actual abilities/bestiary, no new catalog facts asserted.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">CODEX</text>
<text x="280" y="92" font-family="Courier New, monospace" font-size="12" fill="#13c4d6" font-weight="bold" text-anchor="middle" letter-spacing="0">ABILITIES</text>
<path d="M240 101H320" fill="none" stroke="#13c4d6" stroke-width="2" opacity="1"/>
<text x="392" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">BESTIARY</text>
<text x="504" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">GUIDE</text>
<text x="616" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">STORY</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="108" y="128" width="290" height="28" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="120" y="146" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">FIND AN ABILITY</text>
<text x="852" y="146" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">FILTER: ALL  ⌄</text>
<rect x="108" y="170" width="194" height="66" fill="#ebeee7" stroke="#13a7b4" stroke-width="1" opacity="1"/>
<rect x="116" y="180" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M138 183L126 202H139L132 219L149 196H137Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="165" y="197" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Stormbank</text>
<text x="165" y="217" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<rect x="310" y="170" width="194" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="318" y="180" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M340 183L328 202H341L334 219L351 196H339Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="367" y="197" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Overrun</text>
<text x="367" y="217" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<rect x="108" y="246" width="194" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="116" y="256" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M138 259L126 278H139L132 295L149 272H137Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="165" y="273" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Sever</text>
<text x="165" y="293" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<rect x="310" y="246" width="194" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="318" y="256" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M340 259L328 278H341L334 295L351 272H339Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="367" y="273" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Ability slot</text>
<text x="367" y="293" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<rect x="108" y="322" width="194" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="116" y="332" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M138 335L126 354H139L132 371L149 348H137Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="165" y="349" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Ability slot</text>
<text x="165" y="369" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<rect x="310" y="322" width="194" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="318" y="332" width="40" height="40" fill="#d5e4dd" stroke="none" stroke-width="1" opacity="1"/>
<path d="M340 335L328 354H341L334 371L351 348H339Z" fill="#70b3ab" stroke="none" stroke-width="1" opacity="1"/>
<text x="367" y="349" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Ability slot</text>
<text x="367" y="369" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">INSPECT  ›</text>
<path d="M520 170V408" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="542" y="189" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">ABILITY DETAILS</text>
<text x="542" y="221" font-family="Courier New, monospace" font-size="24" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">STORMBANK</text>
<rect x="542" y="234" width="310" height="76" fill="#e0eae3" stroke="none" stroke-width="1" opacity="1"/>
<path d="M696 241L667 272H690L681 301L719 265H696Z" fill="#5aa6a0" stroke="none" stroke-width="1" opacity="1"/>
<text x="542" y="337" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Full effect and mechanics.</text>
<text x="542" y="358" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Relevant conditions and scaling.</text>
<text x="542" y="391" font-family="Courier New, monospace" font-size="11" fill="#277e7d" font-weight="normal" text-anchor="start" letter-spacing="0">TIER / STACK INFORMATION</text>
</svg>
```

### A15 — Profile passport and records

Sample record values, worn title/banner and currency; secondary replay management view described in section 4.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#a281c5" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">PROFILE</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#a281c5" font-weight="bold" text-anchor="end" letter-spacing="0">● SIGNED IN</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="108" y="128" width="744" height="76" fill="#1f4a34" stroke="none" stroke-width="1" opacity="1"/>
<path d="M530 128H852V204H650Z" fill="#a8a032" stroke="none" stroke-width="1" opacity="0.65"/>
<text x="130" y="157" font-family="Courier New, monospace" font-size="23" fill="#e8efde" font-weight="bold" text-anchor="start" letter-spacing="0">PLAYER</text>
<text x="130" y="179" font-family="Courier New, monospace" font-size="12" fill="#d9e4ce" font-weight="normal" text-anchor="start" letter-spacing="0">ROOT COLLECTOR</text>
<text x="835" y="157" font-family="Courier New, monospace" font-size="13" fill="#e8efde" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 4,200   ⬡ 1,240</text>
<text x="835" y="181" font-family="Courier New, monospace" font-size="11" fill="#e8efde" font-weight="normal" text-anchor="end" letter-spacing="0">EDIT IDENTITY  ›</text>
<rect x="108" y="215" width="95" height="26" fill="#ebeee7" stroke="#a281c5" stroke-width="1" opacity="1"/>
<text x="155.5" y="231.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">BESTS</text>
<rect x="213" y="215" width="95" height="26" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="260.5" y="231.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">STATS</text>
<rect x="318" y="215" width="95" height="26" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="365.5" y="231.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">REPLAYS</text>
<text x="108" y="268" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">PERSONAL RECORDS</text>
<text x="108" y="291" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">MODE</text>
<text x="290" y="291" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">DIFFICULTY</text>
<text x="535" y="291" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">WAVE</text>
<text x="680" y="291" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">TIME</text>
<text x="852" y="291" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">SCORE</text>
<rect x="108" y="301" width="744" height="29" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="320" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Adventure</text>
<text x="290" y="320" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Normal</text>
<text x="535" y="320" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">30</text>
<text x="680" y="320" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">28:12</text>
<text x="852" y="320" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">84,200</text>
<rect x="108" y="334" width="744" height="29" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="353" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Endless</text>
<text x="290" y="353" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Hard</text>
<text x="535" y="353" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">42</text>
<text x="680" y="353" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">35:09</text>
<text x="852" y="353" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">126,800</text>
<rect x="108" y="367" width="744" height="29" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="386" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Gauntlet</text>
<text x="290" y="386" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Normal</text>
<text x="535" y="386" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">—</text>
<text x="680" y="386" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">18:24</text>
<text x="852" y="386" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">52,400</text>
</svg>
```

### A16 — Achievements

Illustrative challenge labels, completion and totals. Compact daily strip and mastery list.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">ACHIEVEMENTS</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#e0a326" font-weight="bold" text-anchor="end" letter-spacing="0">18 / 60</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="137" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">DAILY CHALLENGES</text>
<text x="852" y="137" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">RESETS IN 08:24</text>
<rect x="108" y="148" width="240" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="118" y="169" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Daily challenge A</text>
<rect x="118" y="178" width="220" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="118" y="178" width="132.0" height="5" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="118" y="201" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">6 / 10</text>
<rect x="360" y="148" width="240" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="370" y="169" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Daily challenge B</text>
<rect x="370" y="178" width="220" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="370" y="178" width="220" height="5" fill="#4e9667" stroke="none" stroke-width="1" opacity="1"/>
<text x="370" y="201" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Complete</text>
<rect x="612" y="148" width="240" height="66" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="622" y="169" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Daily challenge C</text>
<rect x="622" y="178" width="220" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="622" y="178" width="44.0" height="5" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="622" y="201" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">2 / 10</text>
<text x="108" y="240" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">PERMANENT MASTERY</text>
<text x="852" y="240" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">ALL / IN PROGRESS / UNLOCKED</text>
<rect x="108" y="250" width="744" height="46" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="123" y="269" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Giant Slayer</text>
<text x="123" y="286" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Defeat your first boss</text>
<text x="840" y="269" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">UNLOCKED</text>
<rect x="708" y="278" width="132" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="708" y="278" width="132" height="5" fill="#c19a47" stroke="none" stroke-width="1" opacity="1"/>
<rect x="108" y="302" width="744" height="46" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="123" y="321" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Achievement in progress</text>
<text x="123" y="338" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Progress toward requirement</text>
<text x="840" y="321" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">64%</text>
<rect x="708" y="330" width="132" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="708" y="330" width="84.48" height="5" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<rect x="108" y="354" width="744" height="46" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="123" y="373" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Locked achievement</text>
<text x="123" y="390" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Complete its requirement</text>
<text x="840" y="373" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">0%</text>
<rect x="708" y="382" width="132" height="5" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="708" y="382" width="0" height="5" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
</svg>
```

### A17 — Leaderboards

Sample ranking data, compact podium and pinned own rank. WATCH column and feed must remain accessible in implementation.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#e0a326" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">LEADERBOARDS</text>
<text x="852" y="92" font-family="Courier New, monospace" font-size="16" fill="#e0a326" font-weight="bold" text-anchor="end" letter-spacing="0">ENDLESS · NORMAL</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="138" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">MODE: ENDLESS  ⌄</text>
<text x="852" y="138" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">DIFFICULTY: NORMAL  ⌄</text>
<rect x="108" y="150" width="240" height="70" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="124" y="180" font-family="Courier New, monospace" font-size="25" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">02</text>
<text x="174" y="177" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Runner B</text>
<text x="174" y="198" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">142,600</text>
<rect x="360" y="150" width="240" height="70" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="376" y="180" font-family="Courier New, monospace" font-size="25" fill="#b28d42" font-weight="bold" text-anchor="start" letter-spacing="0">01</text>
<text x="426" y="177" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Runner A</text>
<text x="426" y="198" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">186,420</text>
<rect x="612" y="150" width="240" height="70" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="628" y="180" font-family="Courier New, monospace" font-size="25" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">03</text>
<text x="678" y="177" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Runner C</text>
<text x="678" y="198" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">129,800</text>
<text x="120" y="241" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">RANK</text>
<text x="202" y="241" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">PLAYER</text>
<text x="545" y="241" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">WAVE</text>
<text x="683" y="241" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">TIME</text>
<text x="852" y="241" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">SCORE</text>
<rect x="108" y="250" width="744" height="23" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="120" y="266" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">4</text>
<text x="202" y="266" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Runner D</text>
<text x="545" y="266" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">42</text>
<text x="683" y="266" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">35:19</text>
<text x="852" y="266" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">126,100</text>
<rect x="108" y="277" width="744" height="23" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="120" y="293" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">5</text>
<text x="202" y="293" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Runner E</text>
<text x="545" y="293" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">41</text>
<text x="683" y="293" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">32:08</text>
<text x="852" y="293" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">118,440</text>
<rect x="108" y="304" width="744" height="23" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="120" y="320" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">6</text>
<text x="202" y="320" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Runner F</text>
<text x="545" y="320" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">39</text>
<text x="683" y="320" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">31:20</text>
<text x="852" y="320" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">110,260</text>
<rect x="108" y="331" width="744" height="23" fill="#ebeee7" stroke="none" stroke-width="1" opacity="1"/>
<text x="120" y="347" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">7</text>
<text x="202" y="347" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Runner G</text>
<text x="545" y="347" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">37</text>
<text x="683" y="347" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">28:55</text>
<text x="852" y="347" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">104,800</text>
<rect x="108" y="367" width="744" height="37" fill="#dcece8" stroke="none" stroke-width="1" opacity="1"/>
<text x="120" y="390" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">#24 · YOU</text>
<text x="840" y="390" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">64,220</text>
</svg>
```

### A18 — Settings

Illustrative sliders as a visual alternative, not mandated; existing steppers may be retained. Reduced motion shown as a cross-tab example only.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SETTINGS</text>
<text x="280" y="92" font-family="Courier New, monospace" font-size="12" fill="#13c4d6" font-weight="bold" text-anchor="middle" letter-spacing="0">AUDIO</text>
<path d="M240 101H320" fill="none" stroke="#13c4d6" stroke-width="2" opacity="1"/>
<text x="392" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">DISPLAY</text>
<text x="504" y="92" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">CONTROLS</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<text x="108" y="144" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="bold" text-anchor="start" letter-spacing="0">VOLUME</text>
<text x="122" y="184" font-family="Courier New, monospace" font-size="14" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Master volume</text>
<rect x="560" y="178" width="220" height="6" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="560" y="178" width="176.0" height="6" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="840" y="185" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">80%</text>
<path d="M108 201H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="122" y="235" font-family="Courier New, monospace" font-size="14" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Music</text>
<rect x="560" y="229" width="220" height="6" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="560" y="229" width="143.0" height="6" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="840" y="236" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">65%</text>
<path d="M108 252H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="122" y="286" font-family="Courier New, monospace" font-size="14" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Sound effects</text>
<rect x="560" y="280" width="220" height="6" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="560" y="280" width="198.0" height="6" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="840" y="287" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">90%</text>
<path d="M108 303H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="122" y="337" font-family="Courier New, monospace" font-size="14" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Interface</text>
<rect x="560" y="331" width="220" height="6" fill="#cfd5cc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="560" y="331" width="165.0" height="6" fill="#13a7b4" stroke="none" stroke-width="1" opacity="1"/>
<text x="840" y="338" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="normal" text-anchor="end" letter-spacing="0">75%</text>
<path d="M108 354H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="122" y="386" font-family="Courier New, monospace" font-size="12" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">Reduced motion (display setting example)</text>
<rect x="752" y="365" width="88" height="30" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="796.0" y="384.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">OFF</text>
</svg>
```

### A19 — Music library (retain existing composition)

No structural redesign recommended; schematic illustration of rail, library and persistent transport.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#b8c8c2" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#f5e9c1" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#839e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#64867a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#46685a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#253e35" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#355348" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#233f35" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#233f35" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="90" y="64" width="792" height="426" fill="#08121a" stroke="none" stroke-width="1" opacity="0.2"/>
<rect x="84" y="57" width="792" height="426" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="84" y="57" width="792" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="108" y="96" font-family="Courier New, monospace" font-size="27" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">MUSIC</text>
<path d="M108 114H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<path d="M108 427H852" fill="none" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="425" y="440" width="110" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="480.0" y="458.08" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">BACK</text>
<rect x="108" y="130" width="160" height="28" fill="#ebeee7" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="188.0" y="147.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">Home</text>
<rect x="108" y="162" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="179.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Radio</text>
<rect x="108" y="194" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="211.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Songs</text>
<rect x="108" y="226" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="243.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Settings</text>
<rect x="108" y="258" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="275.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">STAGES</text>
<rect x="108" y="290" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="307.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Verdant</text>
<rect x="108" y="322" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="339.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Pale</text>
<rect x="108" y="354" width="160" height="28" fill="#f5f4ef" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="188.0" y="371.74" font-family="Courier New, monospace" font-size="11" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">Stage collection</text>
<text x="290" y="148" font-family="Courier New, monospace" font-size="16" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">LIBRARY</text>
<rect x="290" y="162" width="175" height="168" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="302" y="174" width="151" height="108" fill="#57755d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M302 265L357 205L399 250L453 193V282H302Z" fill="#c1d4ca" stroke="none" stroke-width="1" opacity="0.35"/>
<text x="302" y="306" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Stage collection</text>
<rect x="477" y="162" width="175" height="168" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="489" y="174" width="151" height="108" fill="#526e86" stroke="none" stroke-width="1" opacity="1"/>
<path d="M489 265L544 205L586 250L640 193V282H489Z" fill="#c1d4ca" stroke="none" stroke-width="1" opacity="0.35"/>
<text x="489" y="306" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Radio channel</text>
<rect x="664" y="162" width="175" height="168" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<rect x="676" y="174" width="151" height="108" fill="#76698d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M676 265L731 205L773 250L827 193V282H676Z" fill="#c1d4ca" stroke="none" stroke-width="1" opacity="0.35"/>
<text x="676" y="306" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">Songs</text>
<rect x="290" y="354" width="562" height="49" fill="#ebeee7" stroke="#cfd5cc" stroke-width="1" opacity="1"/>
<text x="302" y="375" font-family="Courier New, monospace" font-size="10" fill="#68756e" font-weight="normal" text-anchor="start" letter-spacing="0">NOW PLAYING</text>
<text x="302" y="391" font-family="Courier New, monospace" font-size="12" fill="#293633" font-weight="normal" text-anchor="start" letter-spacing="0">Track title</text>
<text x="570" y="383" font-family="Courier New, monospace" font-size="14" fill="#293633" font-weight="normal" text-anchor="middle" letter-spacing="0">|◀      ▶      ▶|</text>
<text x="840" y="383" font-family="Courier New, monospace" font-size="11" fill="#68756e" font-weight="normal" text-anchor="end" letter-spacing="0">01:23 / 03:10</text>
</svg>
```

### A20 — Replay transport

Keep gameplay visible. Practice and Race conditional on actual replay state; time and score fictitious.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#24354b" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="793" cy="85" r="58" fill="#d8e5e8" opacity="0.7"/>
<path d="M0 292L100 130L190 237L300 94L420 263L530 145L650 260L782 109L960 241V540H0Z" fill="#384e64" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 387L100 250L245 340L370 230L500 350L659 242L808 337L960 259V540H0Z" fill="#25394d" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 460L135 355L290 430L466 335L625 440L791 365L960 410V540H0Z" fill="#172a3a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="0" y="478" width="960" height="62" fill="#101c28" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 478H960" fill="none" stroke="#849a9e" stroke-width="2" opacity="1"/>
<path d="M0 283H135L119 295H0ZM824 358H960V370H840Z" fill="#29404a" stroke="none" stroke-width="1" opacity="1"/>
<path d="M0 283H135M824 358H960" fill="none" stroke="#809c98" stroke-width="2" opacity="1"/>
<circle cx="39" cy="418" r="6" fill="#c1d7de" opacity="1"/>
<path d="M39 425L43 445L25 468M43 445L61 464M39 429L56 437L70 410" fill="none" stroke="#c1d7de" stroke-width="5" opacity="1"/>
<path d="M70 410L82 377" fill="none" stroke="#13c4d6" stroke-width="4" opacity="1"/>
<path d="M14 412Q44 365 82 400" fill="none" stroke="#13c4d6" stroke-width="2" opacity="0.8"/>
<circle cx="920" cy="427" r="8" fill="#a65d60" opacity="1"/>
<path d="M920 437L915 452L902 469M915 452L933 470M919 439L898 446" fill="none" stroke="#a65d60" stroke-width="5" opacity="1"/>
<rect x="0" y="0" width="960" height="44" fill="#0b131d" stroke="none" stroke-width="1" opacity="1"/>
<text x="20" y="28" font-family="Courier New, monospace" font-size="15" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">▶ REPLAY</text>
<text x="480" y="28" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="middle" letter-spacing="0">ENDLESS · NORMAL · SWORD</text>
<text x="940" y="28" font-family="Courier New, monospace" font-size="14" fill="#13c4d6" font-weight="bold" text-anchor="end" letter-spacing="0">84,200 PTS</text>
<g transform="translate(540 272) rotate(38) scale(1.4)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<path d="M330 348Q428.0 173 670 231.25Q500.0 234.55 399.2 352Z" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M330 348Q428.0 173 670 231.25" fill="none" stroke="#13c4d6" stroke-width="2.4" opacity="1"/>
<g transform="translate(525.2 295.6) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<rect x="0" y="471" width="960" height="69" fill="#0b131d" stroke="none" stroke-width="1" opacity="1"/>
<rect x="20" y="483" width="920" height="4" fill="#33424b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="20" y="483" width="377" height="4" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<circle cx="397" cy="485" r="5" fill="#ccecea" opacity="1"/>
<rect x="220" y="479" width="2" height="12" fill="#b96565" stroke="none" stroke-width="1" opacity="1"/>
<rect x="430" y="479" width="2" height="12" fill="#b96565" stroke="none" stroke-width="1" opacity="1"/>
<rect x="650" y="479" width="2" height="12" fill="#b96565" stroke="none" stroke-width="1" opacity="1"/>
<rect x="850" y="479" width="2" height="12" fill="#b96565" stroke="none" stroke-width="1" opacity="1"/>
<text x="20" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">‹ BACK</text>
<text x="220" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">|◀</text>
<text x="280" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">❚❚</text>
<text x="340" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">▶|</text>
<text x="400" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">1×</text>
<text x="530" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">12:24 / 30:16</text>
<text x="710" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">PRACTICE</text>
<text x="900" y="521" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">RACE</text>
</svg>
```

### A21 — Compact landscape Shop (exploration only)

Prior concept; actual touch requires ≥44 CSS px targets and ≥11 CSS px readable text. Mobile work is currently paused; do not implement unasked. Original portrait Shards sketch was superseded by the landscape orientation contract.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 740 360" width="740" height="360" role="img">
<rect x="0" y="0" width="740" height="360" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<text x="18" y="30" font-family="Courier New, monospace" font-size="22" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="146" y="28" font-family="Courier New, monospace" font-size="12" fill="#e0a326" font-weight="normal" text-anchor="start" letter-spacing="0">UPGRADES   SHARDS</text>
<text x="722" y="28" font-family="Courier New, monospace" font-size="20" fill="#e0a326" font-weight="bold" text-anchor="end" letter-spacing="0">◆ 4,200</text>
<path d="M18 42H722" fill="none" stroke="#33424b" stroke-width="1" opacity="1"/>
<rect x="18" y="52" width="169" height="32" fill="#17232d" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="102.5" y="72.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="bold" text-anchor="middle" letter-spacing="0">VITALITY</text>
<rect x="195" y="52" width="169" height="32" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="279.5" y="72.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">BLADE</text>
<rect x="372" y="52" width="169" height="32" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="456.5" y="72.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">TEMPO</text>
<rect x="549" y="52" width="169" height="32" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="633.5" y="72.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">FORTUNE</text>
<rect x="18" y="96" width="320" height="43" fill="#17232d" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="30" y="122" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Toughness</text>
<text x="327" y="122" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 625</text>
<rect x="18" y="144" width="320" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="30" y="170" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Thick Skin</text>
<text x="327" y="170" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 650</text>
<rect x="18" y="192" width="320" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="30" y="218" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Lifeline</text>
<text x="327" y="218" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 750</text>
<rect x="18" y="240" width="320" height="43" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="30" y="266" font-family="Courier New, monospace" font-size="13" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">Second Wind</text>
<text x="327" y="266" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="end" letter-spacing="0">◆ 6,000</text>
<rect x="352" y="96" width="370" height="215" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="367" y="120" font-family="Courier New, monospace" font-size="11" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">VITALITY · RANK 2 / 8</text>
<text x="367" y="149" font-family="Courier New, monospace" font-size="23" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">TOUGHNESS</text>
<text x="367" y="185" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">CURRENT</text>
<text x="540" y="185" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">NEXT RANK</text>
<text x="367" y="215" font-family="Courier New, monospace" font-size="23" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">+24 HP</text>
<text x="540" y="215" font-family="Courier New, monospace" font-size="23" fill="#e0a326" font-weight="bold" text-anchor="start" letter-spacing="0">+36 HP</text>
<rect x="367" y="250" width="340" height="44" fill="#e0a326" stroke="#e0a326" stroke-width="1" opacity="1"/>
<text x="537.0" y="276.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UPGRADE · ◆ 625</text>
<text x="18" y="347" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">‹ BACK</text>
</svg>
```

### A22 — Archived portrait Shards sketch

Historical conversation reference only: NOT the proposed implementation because Tear gates portrait and current mobile work is paused.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 490" width="270" height="490" role="img">
<rect x="0" y="0" width="270" height="490" fill="#10171f" stroke="none" stroke-width="1" opacity="1"/>
<text x="12" y="29" font-family="Courier New, monospace" font-size="25" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">SHOP</text>
<text x="258" y="26" font-family="Courier New, monospace" font-size="15" fill="#13c4d6" font-weight="normal" text-anchor="end" letter-spacing="0">⬡ 1,240</text>
<text x="12" y="58" font-family="Courier New, monospace" font-size="12" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">UPGRADES</text>
<text x="146" y="58" font-family="Courier New, monospace" font-size="12" fill="#13c4d6" font-weight="normal" text-anchor="start" letter-spacing="0">SHARDS</text>
<rect x="12" y="100" width="246" height="175" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M32 213Q89.8 113 238 152.5Q135.0 154.3 71.72 217Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M32 213Q89.8 113 238 152.5" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<path d="M67.2 215Q135.0 134 231 154.3" fill="none" stroke="#a8a032" stroke-width="1.6" opacity="1"/>
<g transform="translate(150.82 187.6) rotate(38) scale(0.85)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="22" y="246" font-family="Courier New, monospace" font-size="16" fill="#e4edf0" font-weight="bold" text-anchor="start" letter-spacing="0">Rootbound Trail</text>
<text x="22" y="264" font-family="Courier New, monospace" font-size="10" fill="#9baab5" font-weight="normal" text-anchor="start" letter-spacing="0">EPIC / ROOTBOUND</text>
<rect x="12" y="294" width="246" height="28" fill="#10171f" stroke="#33424b" stroke-width="1" opacity="1"/>
<text x="135.0" y="312.08" font-family="Courier New, monospace" font-size="12" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">SWING TRAILS  ⌄</text>
<rect x="12" y="333" width="57" height="66" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M26 373Q30.7 321 55 348.5Q40.5 349.34 26.78 377Z" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M26 373Q30.7 321 55 348.5" fill="none" stroke="#13c4d6" stroke-width="2.4" opacity="1"/>
<g transform="translate(43.92999999999999 364.88) rotate(38) scale(0.49411764705882355)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="40" y="391" font-family="Courier New, monospace" font-size="8" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Default</text>
<rect x="75" y="333" width="57" height="66" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M89 373Q93.7 321 118 348.5Q103.5 349.34 89.78 377Z" fill="#7a4ff0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M89 373Q93.7 321 118 348.5" fill="none" stroke="#7a4ff0" stroke-width="2.4" opacity="1"/>
<g transform="translate(106.92999999999999 364.88) rotate(38) scale(0.49411764705882355)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="103" y="391" font-family="Courier New, monospace" font-size="8" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Violet</text>
<rect x="138" y="333" width="57" height="66" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M152 373Q156.7 321 181 348.5Q166.5 349.34 152.78 377Z" fill="#5b9cf0" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M152 373Q156.7 321 181 348.5" fill="none" stroke="#5b9cf0" stroke-width="2.4" opacity="1"/>
<g transform="translate(169.93 364.88) rotate(38) scale(0.49411764705882355)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="166" y="391" font-family="Courier New, monospace" font-size="8" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Blue</text>
<rect x="201" y="333" width="57" height="66" fill="#17232d" stroke="#33424b" stroke-width="1" opacity="1"/>
<path d="M215 373Q219.7 321 244 348.5Q229.5 349.34 215.78 377Z" fill="#2f9e6b" stroke="none" stroke-width="1" opacity="0.32"/>
<path d="M215 373Q219.7 321 244 348.5" fill="none" stroke="#2f9e6b" stroke-width="2.4" opacity="1"/>
<g transform="translate(232.93 364.88) rotate(38) scale(0.49411764705882355)">
<path d="M-7 22V-40L0-51L7-40V22Z" fill="#52656e" stroke="#b4c4dc" stroke-width="1.5" opacity="1"/>
<path d="M0-46V22" fill="none" stroke="#b4c4dc" stroke-width="2" opacity="1"/>
<rect x="-15" y="22" width="30" height="5" fill="#b4c4dc" stroke="none" stroke-width="1" opacity="1"/>
<rect x="-3" y="27" width="6" height="18" fill="#75848a" stroke="none" stroke-width="1" opacity="1"/>
</g>
<text x="229" y="391" font-family="Courier New, monospace" font-size="8" fill="#e4edf0" font-weight="normal" text-anchor="middle" letter-spacing="0">Rootbound</text>
<rect x="12" y="414" width="246" height="36" fill="#13c4d6" stroke="#13c4d6" stroke-width="1" opacity="1"/>
<text x="135.0" y="436.08" font-family="Courier New, monospace" font-size="12" fill="#122a2d" font-weight="bold" text-anchor="middle" letter-spacing="0">UNLOCK · ⬡ 400</text>
<text x="12" y="476" font-family="Courier New, monospace" font-size="11" fill="#e4edf0" font-weight="normal" text-anchor="start" letter-spacing="0">‹ BACK</text>
</svg>
```

### A23 — Shared composition families

A small set of reusable patterns; no blanket conversion of all screens to Shop layout.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<text x="28" y="35" font-family="Courier New, monospace" font-size="24" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">SHARED COMPOSITIONS</text>
<rect x="28" y="53" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M28 183L83 97L143 153L214 81L314 171V229H28Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="40" y="63" width="80" height="156" fill="#15242b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="83" width="64" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="101" width="64" height="12" fill="#506b76" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="119" width="64" height="12" fill="#506b76" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="137" width="64" height="12" fill="#506b76" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="155" width="64" height="12" fill="#506b76" stroke="none" stroke-width="1" opacity="1"/>
<rect x="48" y="173" width="64" height="12" fill="#506b76" stroke="none" stroke-width="1" opacity="1"/>
<text x="171" y="248" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">OPEN RAIL</text>
<rect x="338" y="53" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M338 183L393 97L453 153L524 81L624 171V229H338Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="362" y="71" width="238" height="140" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="362" y="71" width="238" height="2" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="82" width="65" height="9" fill="#74867d" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="102" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="117" width="66" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="132" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="147" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="162" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="446" y="102" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="446" y="117" width="66" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="446" y="132" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="446" y="147" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="446" y="162" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="520" y="102" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="520" y="117" width="66" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="520" y="132" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="520" y="147" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="520" y="162" width="66" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="455" y="192" width="55" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<text x="481" y="248" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">SELECTION SHEET</text>
<rect x="648" y="53" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M648 183L703 97L763 153L834 81L934 171V229H648Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="672" y="71" width="238" height="140" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="672" y="71" width="238" height="2" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="82" width="65" height="9" fill="#74867d" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="102" width="115" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="117" width="115" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="132" width="115" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="147" width="115" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="682" y="162" width="115" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="807" y="102" width="90" height="61" fill="#cbd9d3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="807" y="170" width="90" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="765" y="192" width="55" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<text x="791" y="248" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">BROWSE + INSPECT</text>
<rect x="28" y="283" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M28 413L83 327L143 383L214 311L314 401V459H28Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="52" y="301" width="238" height="140" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="52" y="301" width="238" height="2" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="312" width="65" height="9" fill="#74867d" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="332" width="215" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="347" width="215" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="362" width="215" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="377" width="215" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="62" y="392" width="215" height="10" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="145" y="422" width="55" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<text x="171" y="478" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">CONTENT SHEET</text>
<rect x="338" y="283" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M338 413L393 327L453 383L524 311L624 401V459H338Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="362" y="301" width="238" height="140" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<rect x="362" y="301" width="238" height="2" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="312" width="65" height="9" fill="#74867d" stroke="none" stroke-width="1" opacity="1"/>
<rect x="372" y="332" width="47" height="80" fill="#d3dcd3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="427" y="332" width="160" height="58" fill="#cbd9d3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="427" y="398" width="160" height="12" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<rect x="455" y="422" width="55" height="10" fill="#a9c8c3" stroke="none" stroke-width="1" opacity="1"/>
<text x="481" y="478" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">MUSIC LIBRARY</text>
<rect x="648" y="283" width="286" height="176" fill="#6e8e95" stroke="none" stroke-width="1" opacity="1"/>
<path d="M648 413L703 327L763 383L834 311L934 401V459H648Z" fill="#405f69" stroke="none" stroke-width="1" opacity="1"/>
<rect x="648" y="283" width="286" height="15" fill="#15242b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="648" y="433" width="286" height="26" fill="#15242b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="658" y="439" width="125" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="791" y="478" font-family="Courier New, monospace" font-size="13" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">REPLAY TRANSPORT</text>
</svg>
```

### A24 — Future theme exploration

No feature authorization. Example palettes and living scenes demonstrate separable styling.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540" role="img">
<rect x="0" y="0" width="960" height="540" fill="#f5f4ef" stroke="none" stroke-width="1" opacity="1"/>
<text x="28" y="38" font-family="Courier New, monospace" font-size="24" fill="#293633" font-weight="bold" text-anchor="start" letter-spacing="0">FUTURE UI THEMES / LIVING BACKGROUNDS</text>
<rect x="28" y="100" width="288" height="210" fill="#8aa298" stroke="none" stroke-width="1" opacity="1"/>
<path d="M28 250L81 137L153 224L223 123L316 232V310H28Z" fill="#46665a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="53" y="122" width="238" height="166" fill="#f3f3eb" stroke="none" stroke-width="1" opacity="1"/>
<rect x="53" y="122" width="238" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="64" y="147" font-family="Courier New, monospace" font-size="14" fill="#34443d" font-weight="bold" text-anchor="start" letter-spacing="0">SELECT RUN</text>
<rect x="64" y="163" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="64" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="64" y="197" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="64" y="214" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="64" y="231" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="138" y="163" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="138" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="138" y="197" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="138" y="214" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="138" y="231" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="212" y="163" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="212" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="212" y="197" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="212" y="214" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="212" y="231" width="66" height="12" fill="#34443d" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="136" y="263" width="72" height="13" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="172" y="338" font-family="Courier New, monospace" font-size="18" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">Original</text>
<rect x="336" y="100" width="288" height="210" fill="#3d5069" stroke="none" stroke-width="1" opacity="1"/>
<path d="M336 250L389 137L461 224L531 123L624 232V310H336Z" fill="#22334a" stroke="none" stroke-width="1" opacity="1"/>
<rect x="361" y="122" width="238" height="166" fill="#121b26" stroke="none" stroke-width="1" opacity="1"/>
<rect x="361" y="122" width="238" height="3" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="372" y="147" font-family="Courier New, monospace" font-size="14" fill="#cbdfe4" font-weight="bold" text-anchor="start" letter-spacing="0">SELECT RUN</text>
<rect x="372" y="163" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="372" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="372" y="197" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="372" y="214" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="372" y="231" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="446" y="163" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="446" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="446" y="197" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="446" y="214" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="446" y="231" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="520" y="163" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="520" y="180" width="66" height="12" fill="#13c4d6" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="520" y="197" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="520" y="214" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="520" y="231" width="66" height="12" fill="#cbdfe4" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="444" y="263" width="72" height="13" fill="#13c4d6" stroke="none" stroke-width="1" opacity="1"/>
<text x="480" y="338" font-family="Courier New, monospace" font-size="18" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">Obsidian</text>
<rect x="644" y="100" width="288" height="210" fill="#ae8571" stroke="none" stroke-width="1" opacity="1"/>
<path d="M644 250L697 137L769 224L839 123L932 232V310H644Z" fill="#6b413b" stroke="none" stroke-width="1" opacity="1"/>
<rect x="669" y="122" width="238" height="166" fill="#2b2324" stroke="none" stroke-width="1" opacity="1"/>
<rect x="669" y="122" width="238" height="3" fill="#e5a455" stroke="none" stroke-width="1" opacity="1"/>
<text x="680" y="147" font-family="Courier New, monospace" font-size="14" fill="#e7cfc3" font-weight="bold" text-anchor="start" letter-spacing="0">SELECT RUN</text>
<rect x="680" y="163" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="680" y="180" width="66" height="12" fill="#e5a455" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="680" y="197" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="680" y="214" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="680" y="231" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="754" y="163" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="754" y="180" width="66" height="12" fill="#e5a455" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="754" y="197" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="754" y="214" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="754" y="231" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="828" y="163" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="828" y="180" width="66" height="12" fill="#e5a455" stroke="none" stroke-width="1" opacity="0.45"/>
<rect x="828" y="197" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="828" y="214" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="828" y="231" width="66" height="12" fill="#e7cfc3" stroke="none" stroke-width="1" opacity="0.15"/>
<rect x="752" y="263" width="72" height="13" fill="#e5a455" stroke="none" stroke-width="1" opacity="1"/>
<text x="788" y="338" font-family="Courier New, monospace" font-size="18" fill="#293633" font-weight="bold" text-anchor="middle" letter-spacing="0">Ember</text>
<text x="480" y="425" font-family="Courier New, monospace" font-size="14" fill="#68756e" font-weight="normal" text-anchor="middle" letter-spacing="0">Illustrative only — independent layout, theme and background choices.</text>
</svg>
```

## 7. Interaction examples and acceptance evidence

**Shop upgrade inspector behavior:** start with 4,200 coins, Toughness rank 2; select Sharpness, Conditioning, Coin Magnet, Reroll, Second Wind or Expanded Draft; compare current and next effects; selecting does not spend. Purchase one affordable rank through existing semantic action; display new rank and actual balance, maintain focus/selection, refresh next cost, flash purchase and animate balance under existing reduced-motion rules. At max, show maximum; if unaffordable, state exact shortfall. One-off unlocks say unlocked/not unlocked. `META` remains authoritative. The previous interactive concept allowed selecting these examples and resetting demo state; no live game connection existed.

**Shop cosmetics:** choose category, choose item, preview using existing look data; handle default/equipped, owned, available, cannot afford, locked and collection grant; explicit unlock and equip, no preview mutations. Test selected item persistence across catalog changes, loadout switching and collection inspection. Preserve grants/seen badges, delete-confirm state and collection rewards. Use the existing data contract; don't author new cosmetics to fill mockups.

**Play:** compare geometry of START, BACK, DRILLS, CO-OP and columns before/after selections; stable rectangles, no collisions/clipping, correct focus and hit targets; test mode-controlled difficulty, long weapon summary, large/localized-like strings, co-op transitions, first-run and developer-only modes. The previous interactive chat demo only changed Mode/Difficulty/Weapon locally; START and BACK were illustrations, not live navigation. Do not implement dead controls.

**Other screens:** verify full content and scroll, loading/offline/empty states, long names/large values, selected tabs, back routes, replay action visibility, input focus and keyboard/controller parity. Theme transitions between attract biomes must not create unreadable text. Check 1600×900, narrower browser and ultrawide; examine 4:3 embeds where supported. Preserve compact code; record any phone issues rather than starting paused mobile work unasked. Compare production/preview screenshots for visual approval, no debug overlays or test hooks visible. No claims of performance improvement without desktop measurements; mobile metrics paused under existing governance.

## 8. Repository integration and proposed scope

| Area | Source seams |
|---|---|
| Shared layout and sheet | `src/presentation/ui-ledger.ts`, `ui-tokens.ts`, `screens/page-frame.ts`, `screens/screen-primitives.ts`, `screens/compact-page.ts`, `src/domain/screen-catalog.ts` |
| Play | `src/presentation/screens/menu-setup.ts`, `src/presentation/menu-setup-snapshots.ts`, `src/gameplay/run/mode-catalog.ts`, `difficulty-catalog.ts` |
| Shop | `src/presentation/screens/codex-shop.ts`, `codex-shop-metrics.ts`, `shard-shelves.ts`, `src/presentation/shop-snapshot.ts`, `shard-shelves-snapshot.ts`, `src/app/run/setup-shop-renderers.ts`, `src/gameplay/progression/meta.ts`, `cosmetics/{items,slots,tiers,collections}.json` |
| Profile/Achievements | `src/presentation/screens/profile-achievements.ts`, `compact-profile.ts`, `profile-replay-list.ts` |
| Codex | `src/presentation/screens/codex-shop.ts`, `codex-shop-metrics.ts` and existing codex snapshots |
| Leaderboard/Replay | `src/presentation/screens/leaderboards.ts`, `leaderboards-replays.ts` |
| Settings/Music | `src/presentation/screens/settings-rename.ts`, `music/index.ts` and existing music pages/transport |

Do not create a second UI framework or copy prices/data into presentation. Use immutable snapshots, renderer-only draw/enqueue, semantic actions, controllers/adapters for mutation. Shared geometry must agree with scroll bounds, clipping, focus, footer, toast placement, background keep-out and hitboxes. The current UI skill says fix layout problems in shared frames, not ad hoc per-screen patches. Introduce only a justified shared sizing policy; do not resize every screen without testing. Do not change the ruleset or game balance for a presentation-only change.

Suggested initial scope for owner discussion: one cohesive UI initiative; start with Play alignment and shared frame, then Shop tabs; Codex/Profile next where meaningful; remaining menus refine only evidenced issues. A possible branch name is `codex/unified-ui-refinement` and possible PR title is “Unified UI refinement — Shop, Run Selection and Menu Screens”. No decision to use that branch, no PR opened, no instruction to start. Lead determines actual change boundaries based on worktree conflicts, current plans and governance; avoid both oversized risky changes and gratuitous decomposition. Current release-readiness plan includes UI system and screen passes; coordinate against it rather than silently starting overlapping work.

### Verification and delivery expectations (repository-derived)

Read repository README, AGENTS, ENGINEERING_STANDARD, DESIGN_SYSTEM, VISUAL_DESIGN_DIRECTION, relevant plans and position files, `tear-ui-regression`, `tear-pull-request`, and `tear-change-gate` before execution; local parent AGENTS and governance skill are authoritative too. Use `pnpm who` and `pnpm check:hooks` before work; use own worktree from `origin/main`, `codex/<scope>` branch, configured owner identity. Run nearest renderer/controller tests and add the smallest regression that fails before the fix. `pnpm format`, `pnpm check:quick`, relevant `pnpm test:related` and gate routing. Browser evidence requires matching built source: `pnpm queue -- pnpm build:test:standalone`, then relevant journeys/input/responsive browser tests according to the gate skill. Heavy commands share `pnpm queue -- ...`; no bypass, retries, arbitrary sleeps or gate weakening. Do not assert any commands have run here. Preserve active replay work, current mobile pause, and deployment boundaries.

PR template requires all six design-check labels: general case, one owner, the next one, cause, measured, removed (n/a needs a reason). Record checks run/not run, risks, screenshots inspected, remaining owner approval, and position state changes (edit actual `config/position/<area>.json` and generate corresponding docs only when state changes). Draft PR does not run the required check until ready. Keep current using merge from origin/main, no force push/rebase; `pnpm merge:ready <pr>` must confirm fresh current-head check and green main (documented exceptions only). A gate-file change needs independent lead/owner review and `gate-reviewed` label; never self-clear. Visual approval is the owner's, not a CI result. Deployment is separate and protected; no preview/production action authorized by this discussion.

## 9. Lead session, Ledger Desk and Merge Desk — what is known

### Lead session — confirmed

[DECISIONS.md, D-011](https://github.com/shaku1z/tear/blob/main/docs/DECISIONS.md#d-011) records the owner decision on 2026-11-13: a lead session starts task-specific side sessions, each with its own worktree and `codex/<scope>` branch, PR and report to the lead. The lead coordinates scope and review under D-006, and parallel writers avoid overlapping files. The owner's stated aim was to avoid acting as a relay between sessions. The current PR skill clarifies that the lead reviewing and a separate merge desk merging is a working arrangement, not a universal rule of the skill. Do not assume the lead itself must perform every merge. The source does not establish who is currently the lead or whether a lead session is active today.

### Ledger Desk — partially evidenced, exact role unverified

The repository explicitly says the ledger folder is never committed (`AGENTS.md`, hard rules). The active Cinematics plan refers to a preview card on the ledger (`visuals/cinematics-aldric-preview`) containing a preview link and route to the boss, and later records lead approval. That supports the existence of off-repository coordination/visual evidence records. It does NOT prove the exact responsibilities, format, location or active session identity of a role named Ledger Desk. Exact GitHub code search for “ledger desk” returned no matches in the game repo. The canonical local parent agent guide and `tear-program-governance` skill are explicitly authoritative but not accessible in this session. Do not invent ledger entries, write a public repo substitute, or claim direct access to that desk. Possible interpretation for discussion only: a separate desk could maintain task status, decisions, preview cards and evidence/hand-offs; confirm against the actual local governance before relying on it. Generated in-repository position pages are a separate confirmed mechanism; they are not automatically the private ledger.

### Merge Desk — confirmed working arrangement

[tear-pull-request skill](https://github.com/shaku1z/tear/blob/main/.agents/skills/tear-pull-request/SKILL.md) explicitly says that when a lead reviews and a merge desk merges, the implementation session hands over the PR link and exact head instead of merging its own. `scripts/merge-ready.mjs` and `config/gate-files.json` confirm the merge desk applies `gate-reviewed` only when the lead names the PR and exact head. [RELEASE_AUTHORITY.md](https://github.com/shaku1z/tear/blob/main/docs/RELEASE_AUTHORITY.md#merging) defines current-head/fresh-main check, batch rules, design check and readiness. The protected helper `scripts/governance/owner-safe-pr-merge.mjs` requires `--authorize-owner-merge`, exact reviewed head, owner identity, canonical main checkout and verified green readiness; never merge directly or via admin/auto bypass. This does not establish the identity or current availability of the Merge Desk.

### What this means for the UI initiative

The design document is an owner discussion artifact, not a lead-approved task card. Once scope and visual direction are agreed, the lead can coordinate an implementation session and any existing owners; verify local ledger/desk routing; avoid overlap with active work. Hand off the actual branch, PR link, exact head, affected files, design-check answers, test results, screenshots and blockers through the established channel. The lead/owner reviews design and authorizes any gate changes; Merge Desk handles approved merges through the canonical procedure if that arrangement is active. Do not bypass local commit guards using GitHub API writes: API capability is not authorization and cannot demonstrate local hook/owner identity compliance. No direct merge, label, deploy, local worktree action or ledger write is authorized here.

### Source and verification limits

- Repo [`AGENTS.md`](https://github.com/shaku1z/tear/blob/main/AGENTS.md), [`docs/DECISIONS.md`](https://github.com/shaku1z/tear/blob/main/docs/DECISIONS.md), [`docs/ENGINEERING_STANDARD.md`](https://github.com/shaku1z/tear/blob/main/docs/ENGINEERING_STANDARD.md), [`docs/RELEASE_AUTHORITY.md`](https://github.com/shaku1z/tear/blob/main/docs/RELEASE_AUTHORITY.md), [`scripts/governance/README.md`](https://github.com/shaku1z/tear/blob/main/scripts/governance/README.md), [`config/gate-files.json`](https://github.com/shaku1z/tear/blob/main/config/gate-files.json), [`plans/active/CINEMATICS_OVERHAUL.md`](https://github.com/shaku1z/tear/blob/main/plans/active/CINEMATICS_OVERHAUL.md), [`docs/PITFALLS.md`](https://github.com/shaku1z/tear/blob/main/docs/PITFALLS.md), [`tear-pull-request`](https://github.com/shaku1z/tear/blob/main/.agents/skills/tear-pull-request/SKILL.md) and [`tear-ui-regression`](https://github.com/shaku1z/tear/blob/main/.agents/skills/tear-ui-regression/SKILL.md) support the governance summary. The UI skill explicitly says mobile layouts are paused; `plans/MOBILE_LATER.md` is referenced by that skill. Verify the active policy before any work.
- [`docs/VISUAL_DESIGN_DIRECTION.md`](https://github.com/shaku1z/tear/blob/main/docs/VISUAL_DESIGN_DIRECTION.md), [`docs/DESIGN_SYSTEM.md`](https://github.com/shaku1z/tear/blob/main/docs/DESIGN_SYSTEM.md), source files listed in section 8 and the cosmetic JSON catalog support the screen audit. No live game capture or actual browser test run was performed. The previous chat diagrams and this reconstructed SVG appendix are illustrative; visual choices are not yet approved.
- Local parent governance, worktree state, current session roster, the private ledger and desk protocol were not accessible. Neither source access nor GitHub permissions establishes the authority to start work or merge. This file makes no claim that a lead, ledger desk or merge desk has been contacted.

## 10. Owner discussion decisions (before implementation)

- Confirm centered wider/shorter sheet geometry after real screenshots, and whether sizing is a shared default or screen-dependent policy.
- Confirm Play footer convention (stable centered BACK vs aligned left BACK), description/detail slots, and co-op visibility; choose treatment of bounties and weapon detail without creating unnecessary navigation.
- Confirm whether category filtering + inspector is preferable for both shops, and whether Codex needs search now or later.
- Confirm secondary loadout/collection and replay action treatments; keep actual behavior intact.
- Decide which changes are required now vs optional polish; no future customization implementation without separate approval.
- Identify lead, ledger and merge desk protocol in the actual local governance; decide worktree/PR scope only after owner discussion.

**End state of this document:** proposed direction and complete handoff context for discussion, no implementation, no approval implied.
