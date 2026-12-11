# Tear visual direction

## Outcome

Tear's interface is a kinetic field manual laid over a living combat diorama. Its established identity is a spare Courier-led game interface: wide, deliberate, slightly literary, and confident enough to leave the world visible. It should feel authored for the game rather than borrowed from a generic web dashboard, storefront, or esports overlay.

The interface must remain immediately usable on a 16:9 browser canvas, an ultrawide standalone window, a 4:3 embed, and a small landscape touch device. The world may bleed into unused aspect-ratio space; functional composition may not. No platform build receives a separate visual implementation.

## Visual principles

1. **The blade makes the grid.** Rules, spines, slashes, registration marks, and hard rectangular cuts establish hierarchy. Decoration must reinforce direction or grouping.
2. **The world remains alive.** Menu and library screens retain the attract scene beneath controlled ink or paper washes. Surfaces provide legibility without erasing place.
3. **One loud decision at a time.** Accent fills identify the primary action, live selection, rarity, or state. They are not general-purpose decoration.
4. **Information has rank.** Display type carries names and decisions; mono type carries descriptions, values, metadata, and telemetry. Size alone is not hierarchy.
5. **Density is composed, not shrunk.** Long catalogues flow, clip, scroll, truncate, or re-group. Text and hit targets never become microscopic to make content fit.
6. **Motion communicates state.** Entry sweeps, hover travel, purchase flashes, selection changes, and progression reveals show cause and focus. Reduced-motion mode preserves the state change without travel.
7. **Recognition outranks novelty.** The spaced TEAR lockup, Courier interface voice, open attract scene, cyan primary action, and simple left menu rail are identity assets. Architectural work may make them safer and more reusable; it may not replace them merely to look newer.
8. **Restraint is the premium treatment.** Empty world space is stagecraft, not a vacancy to fill with a dashboard. New panels must answer a real player question that is not already answered by the focused action or its subline.

## Type system

- **Courier New:** the TEAR wordmark and the complete ordinary game interface—screen titles, actions, tabs, sections, card names, values, descriptions, settings, HUD, and results. Nimbus Mono PS and Liberation Mono are metric-compatible platform fallbacks.
- **Barlow Condensed SemiBold:** explicit cinematic and chapter display moments where scale, compression, and theatrical authority are required. It is not the default menu or card font.
- **IBM Plex Mono Regular/Medium:** explicit cinematic lore, dialogue, and long-form narrative telemetry. It is not a silent replacement for core UI copy.
- The wordmark is the plain spaced `T E A R`. A single blade slash crosses it briefly once per ambient cycle, then disappears. There is no permanent slash, stacked slash, condensed substitute, or logo container.
- One-line content near controls must be measured and ellipsized. Narrative content wraps within an explicit column width.

## Responsive composition

The authored safe composition remains 1600×900. `screenRectangle` is the true physical viewport expressed in logical coordinates and includes aspect-ratio overscan.

- World layers, ambient scenery, full-screen clears, dims, washes, vignettes, transitions, and the menu's dark wash paint through `screenRectangle` or the shared overscan contract.
- Titles, buttons, cards and pointer targets remain inside the authored safe composition. HUD groups and on-screen touch controls anchor to the visible screen corners plus device safe-area insets, so they stay out of the arena on every aspect ratio.
- Wider browser shapes—including the reported 2048×1024 laptop capture—reveal more world but never reveal an unpainted strip, draw a false safe-area boundary, or shift the interaction rail.
- 4:3 windows reveal vertical bleed without cropping the safe composition.
- Touch portrait is an explicit orientation gate; touch landscape uses the same logical frame with a derived density (text ≥ 11 CSS px, targets ≥ 44 CSS px) and safe-area insets. Phone-sized screens switch to their compact composition (see DESIGN_SYSTEM.md, Density).
- DOM overlays use the bundled body family and stay subordinate to canvas UI.

## Shared surface grammar

- **Field sheet:** effectively solid paper (`alpha.sheet`) over the live attract world, signature-color top edge, hairline boundary, restrained shadow, and registration marks. Scene art never shows through body text.
- **Card:** solid readable body, hard border, optional identity edge, compact metadata line, measured description, and one clear state zone.
- **Section:** condensed uppercase label, colored identity, count where useful, and a hairline that reserves separation before content.
- **Primary action:** solid cyan or screen hue, dark label, clear action glyph, and an optional mono consequence line.
- **Secondary action:** paper/ink surface with hover wash, focus travel, and a left identity spine where the action belongs to a category.
- **Danger action:** danger hue only when the next action is destructive or run-ending.

## Screen map

### Main menu

- The left composition owns identity and navigation; its dark gradient reaches the physical edge seamlessly at every aspect ratio. No vertical rule exposes the internal safe-area boundary.
- The live attract world remains legible to the right.
- The wordmark is the original Courier `T E A R`; its cyan slash is an occasional motion accent, not permanent decoration. Reduced-motion mode keeps the plain lockup.
- Player identity and currency form one compact status card; signed-in state uses the original green status pip.
- PLAY remains the unique filled action.
- Mode and difficulty remain on PLAY's consequence line, while NOW SHOWING names the field. The open right side belongs to the living attract scene and receives no redundant run dossier.

### Main-menu composition contract

- The established logical anchors are `x=100` measured from the **true left edge of the window** (`screenRectangle.x + 100`, plus the safe-area inset), wordmark baseline `y=150`, identity `y=240`, PLAY `y=318`, and navigation beginning `y=426` with a 61 px rhythm. The music row continues that rhythm under SETTINGS. Drills are not on the menu rail; PLAY's setup screen offers them once the tutorial is done.
- On wider windows the rail stays anchored to the left edge and the extra width goes to the living scene on the right; an empty band never opens left of the rail. Touch uses the same anchor; the compact density flows the navigation into two columns.
- The rail sits on the established soft dark fade from the physical left edge into the scene (`color.rail` from `alpha.rail` through `alpha.railMid` to clear over `metric.railFadeW`), never a solid slab. Each rail control carries its own dark fill (`alpha.railControl`), so every label reads at 4.5:1 or better whatever biome is showing.
- The attract scene carries the spectacle: silhouette clarity, biome palette, and readable combat motion matter more than adding menu ornament.
- Pending-finale recovery remains the sole justified secondary content block because it exposes otherwise unavailable actions.

### Run setup

- Mode, difficulty, and weapon remain three clearly titled columns.
- Every option uses a stable description slot; weapon identity is never lost to truncation.
- Bounties or boss test form a separate stakes band above the primary BEGIN RUN action.

### Shop

- The desktop Shop uses a shorter centered sheet so more of the moving attract scene remains visible. Text sits on the solid sheet.
- The shared Shop header aligns the title and progress, tabs and current balance. The footer holds Back and scroll hints.
- Upgrades opens on All, then filters by Vitality, Blade, Tempo or Fortune. Fixed-size slots show the name, effect summary, owned ranks and next price. Four columns fit the 1600×900 reference canvas.
- The upgrade details align with the filter row. Both the slots and details show one mark per rank, with earned ranks filled. Current and next effects sit above a fixed purchase action. Affordability uses the actual balance.
- Shards groups looks by equipment slot, with collections and loadouts accessible from the same tab. The browse grid shows stills on light preview plates. The inspector plays an isolated Sword encounter with a Flyer using game aim input, movement, contact, hit-stop and effects. Reduced motion shows a still from the encounter. Blade tints show the Sword's tip glow.
- Title and banner previews use the same identity header and banner band as the passport. The other worn identity cosmetic remains visible. Cosmetic purchase and equip remain explicit actions.
- Touch keeps the shelf and upgrade row layouts and their existing actions.

### Codex and ability library

- Tabs switch whole bodies; filter chips narrow a body; these must not share identical styling.
- Desktop Abilities keeps filters and Sort above the browse cards and the aligned inspector. Cards show the ability type, tier count and a short effect summary. The inspector shows the full catalogue effect at each tier, with one additional filled mark as each tier advances.
- Desktop Bestiary shares the Codex browse grid and fixed inspector. Cards show the game portrait, role and health. The inspector gives the portrait, base stats, full counterplay, variants and rollable affixes their own space.
- Guide content stays split between controls and trick-system literacy.

### Draft, reserve, and tier-up

- These are consequential gameplay overlays, not menu pages: the world stays visible under a true-viewport dim.
- Card color communicates ability family; badge, category, title, tier path, copy, ownership, and confirmation hint form a fixed reading order.
- Expanded drafts scroll by complete card rows. Touch confirms in two stages.

### Pause and results

- Pause separates action rail, current arsenal, and run progression.
- Arsenal sorts special evolutions before category abilities and retains category color, tier/stack state, and live description.
- Defeat separates rewards/actions, run log, and progression. Victory prioritizes outcome and next action.
- Campaign completion uses the cinematic dark reward surface and paints through overscan.

### Profile, achievements, leaderboards, replays

- Profile begins with a passport identity band, then separates bests, stats, journey, and replay custody.
- Achievements distinguish daily progress from permanent mastery.
- Leaderboards distinguish filters, podium, player position, and replay action.
- Replay controls form a transport bar; optional run information is a separate dark inspector.

### Settings and rename

- Settings preserve tab, section, row label/note, and control hierarchy.
- Master, music, sound effects, and interface volume remain independent and explain their mix relationship.
- Rename remains a focused modal with clear validation, length state, and contextual return.

### Adventure chapters, boss cards, and the finale

- A chapter opens with its chapter card over the live arena, in the upper sky on the stage's composition side, clear of every platform: the chapter numeral in the accent, a large condensed title in the biome ink, a short accent rule and one mono line, on a faint panel of the sky's paper colour. The player plays from the first tick.
- The card holds 2.4 s, or ends at a player's first throw; the first wave starts when it ends, with its WAVE banner. The chapter pages, the prologue and the boss outros are read in the Codex STORY tab, not in play.
- A boss arrival is a stage beat banner under the boss bar, with the HUD kept; nothing letterboxes a live fight. The finale's epilogue is the same card as a chapter's, over the restored world: the players stand in it while it reads, and a throw ends it.
- The full contract, its tokens and its test are in DESIGN_SYSTEM.md, "Adventure chapter presentation contract".

### Playground and HUD

- Playground groups spawn, boss, arena/weapon, modifier, action, and ability-lab controls rather than presenting one control wall.
- HUD anchors to the visible screen corners and device insets while the world bleeds outward. The HUD has no plates, boxes, outlines or halos: its text is plain per-biome ink drawn directly on the scene, so the world reads right up to every number.
- Health, boss state, wave, score, multiplier, weapon state, and transient alerts each keep one visual authority.

## Motion and accessibility

- Hover/focus movement is short and directional; activation feedback is immediate.
- Purchase and reward flashes never obscure labels.
- Reduced motion removes travel, parallax, and stagger while retaining fades, focus outlines, and final state.
- High contrast must preserve semantic colors with stronger value separation, not add more colors.
- Keyboard/controller focus and pointer hover use the same visual state. Hidden or clipped controls are not focusable.

## Performance and platform rules

- Canvas primitives and bundled fonts are shared across standalone and CrazyGames outputs.
- No screen-specific image payload is required for core usability.
- Decorative work is bounded: fixed line counts, reused gradients, no per-frame DOM layout, and no new nondeterministic gameplay state.
- Font loading is awaited and asserted in the responsive browser matrix.
- The canonical browser matrix includes 16:9, the reported 2048×1041 ultrawide shape, 4:3 HiDPI, touch landscape, and touch portrait.

## Review evidence

Each substantial UI change is reviewed at minimum on:

1. main menu at 1600×900, the reported 2048×1024 laptop capture, and 2048×1041;
2. shop or another dense two-column catalogue;
3. setup or settings with many interactive rows;
4. draft/pause over live world rendering;
5. one small landscape touch viewport;
6. the portrait orientation gate;
7. keyboard/controller focus and reduced-motion behavior.

Pixel snapshots are supporting craft evidence, not brittle golden tests. Permanent tests assert geometry, true-viewport coverage contracts, font readiness, action semantics, scroll boundaries, and the absence of browser errors.
