# Tear — UI refinement follow-up: upgrade inventory and screen consistency

**Owner direction:** Follow up on the already implemented UI redesign. This supersedes the unsent compact-Shop prompt and the earlier list-style mockups where they conflict. It is not a rewrite of the original UI specification.

**Companion:** `TEAR_SHOP_GRID_REFERENCE.html` — self-contained interactive reference with all 22 upgrades, category filters, item inspection and simulated purchasing. Open in a browser at 1600×900 logical scale. This is a visual reference, not code to ship. Its static vector scenery stands in for the live game. The owner approved the aligned composition and requested the slot grid, ALL filter and slight category coding. Palette, exact metrics and layout details remain adjustable against actual captures.

## Owner intent and priorities

- The first implementation was a step forward, but elongated rows, oversized whitespace, heavy black outlines, and a disconnected title/tabs/currency header made the screen feel inefficient. Restore at-a-glance descriptions and keep the inspector useful without making it dominate.
- The inspector must **start at the same Y as the category filters**, not the item grid below them. Its bottom aligns with the usable browse area's bottom; the purchase button remains anchored in the inspector. Global progress (`2 / 92 RANKS OWNED` in the example) belongs under SHOP, not above or inside the inspector. Content or selection must not move unrelated controls.
- Use inventory-style slots: four columns on the reference desktop, with ALL as the default. Keep category tabs (ALL, VITALITY, BLADE, TEMPO, FORTUNE). Show category counts. Every slot retains its footprint when filtering; reflow from top left, do not stretch or add placeholder cards. Keep the actual upgrade name, glyph, short meaningful effect, ranks/pips and next price visible. Clicking only inspects; purchase is explicit in the right column.
- Preserve the living, cycling gameplay scene outside the centered solid field sheet. Do not use full-screen blur, a new shop environment, or dashboard styling. Keep the Courier-led Tear identity, existing theme/high-contrast behavior, safe area and keyboard/controller/touch access.

## Visual reference geometry

The approved direction is the previous compact aligned concept, evolved into a denser four-column catalog. The earlier 1160×600 sheet was a list-layout experiment; fitting ALL 22 with comfortable readability may justify the existing 1320×710 sheet. Do not shrink text or cram the grid merely to fit everything; use the smallest sensible sheet for the chosen content. The HTML uses the following concrete reference on a 1600×900 authored frame:

| Element | Reference |
|---|---|
| Outer sheet | x=140, y=95, 1320×710; centered, solid paper, gold top edge |
| Interior | about 40 px horizontal inset |
| Header | SHOP and global rank count left, tabs center, actual currency display right; one shared divider |
| Browse / inspector | 810 px browse, 21 px gutter, 395 px inspector; roughly 2:1 |
| Body | common top just under header, approx. 532 px tall; filter row 43 px |
| Slots | 4 columns, approx. 195×72 px; 10 px column gap, 8 px row gap; 6 rows for ALL |
| Inspector | fixed top/bottom, padded neutral surface; icon/category/name, full effect, rank bar, current → next, resulting balance or shortage, explicit purchase |
| Footer | fixed back control, optional quiet count; no oversized empty band |

These are **desktop visual targets**, not cross-platform absolute positions. Keep both tabs' outer frame/header/footer consistent while permitting different inner layouts. At smaller widths/densities, reduce columns or scroll by complete rows; preserve readable text and input targets. On landscape touch, retain or sensibly adapt the existing compact composition rather than force four desktop columns. Keep portrait orientation policy. No resizing of unrelated screens solely because Shop changes.

### Category color coding

| Category | Count | Rank capacity | Accent | Subtle fill |
|---|---:|---:|---|---|
| Vitality | 7 | 33 | `#527f60` | `#edf1e8` |
| Blade | 5 | 28 | `#4d789a` | `#eaf0f4` |
| Tempo | 4 | 18 | `#876ca5` | `#f0ebf4` |
| Fortune | 6 | 13 | `#a88435` | `#f3eee0` |

Use restrained icon/accent/spine/tint treatment, not saturated color blocks. Gold remains currency/action color, not a category indicator of affordability or rarity. Keep text/pips/selected border legible across light/dark/high contrast using current UI tokens; the HTML's literal colors are swatches for review, not new global tokens to hardcode. Do not depend on color alone. Use real catalog glyphs and labels; no custom icons are required.

### Behavior

- ALL groups entries in stable catalog-category order: Vitality, Blade, Tempo, Fortune; no alphabetical shuffle after buying, no section headers wasting grid rows. Category identity is shown by glyph/color and inspector text.
- Keep the selected item on filter change if still visible; otherwise restore last selected item for that filter if valid, or first visible. Restore or clamp scroll appropriately, keeping the selected item reachable. This memory is UI session state only (no new persisted preference unless already supported). The reference prefers remembered selection for revisited filters. Keep control geometry independent of selected effects.
- Read actual ranks, prices and eligibility from existing META/snapshot; never use the HTML's illustrative values or duplicate formulas in game code. Show maxed items as MAX, one-rank items as owned/unowned, unaffordable items as inspectable with disabled purchase and shortage. After purchase update rank/price/affordability immediately from real balance (not animated currency). No economy/progression changes. Full item name and accurate complete effect in inspector even when a grid summary is abbreviated. `now(0)` for single-rank unlocks must not imply ownership. Sharpness also affects damage cap; Long Arm also affects blade length; don't imply the current/next summary is the entire effect.
- Inspector long text must fit/wrap within reserved space, not overlap the rank bar or move purchase controls. No unnecessary nested panels. Avoid tiny font sizes or excessively long uppercase titles.
- The sample uses 4,200 coins and Toughness rank 2; these are illustrative. Do not infer lifetime totals from them. The previous owner screenshot concept contained incorrect examples of some effects (Thick Skin, Lifeline, Second Wind, Aerial Bracing, Hazard Boots, Second Breath). Actual source is authoritative: Thick Skin 4% multiplicative reduction/rank; Lifeline heals 5 HP per wave clear/rank; Second Wind revives once at 35% HP; Aerial Bracing 3%, Hazard Boots 6%; Second Breath regenerates 1.25% max HP/s for 4s per rank below 30% HP once per stage. Read `meta.ts`, not screenshot copy.

## Existing code — reuse it

Repo checked: `shaku1z/tear`, main, 2026-12-10. [PR #458](https://github.com/shaku1z/tear/pull/458) already merged the first Play/Shop redesign and both original design references. Work from the current governed worktree, not the old candidate patch or obsolete branch. No repository modifications made by this handoff.

- `src/presentation/shop-layout.ts`: existing desktop geometry shared by backdrop, scroll extent and renderer. Introduce shared body top independent of grid top and upgrade grid metrics; do not alter global sheet behavior. Calculate list height by `ceil(visibleItems / columns) * rowPitch` (use exact existing gap convention); renderer and snapshot must agree, including zero/partial rows and narrow widths. Current `shopBrowserVisibleHeight` only takes height/buttonHeight, so if columns vary with width, pass/use the same layout inputs for scroll measurement rather than silently assuming four columns everywhere.
- `src/presentation/shop-snapshot.ts`: current `buildShopBrowser` categories are one per section and entries match exactly one category. Add ALL default for upgrades and flatten section items in stable order for ALL. Reuse a single visible-entry derivation in snapshot and renderer; carry category for slots (use the existing section ID, no duplicate category registry). Real `now`, cost, ranks and enablement already present in desktop view.
- `src/presentation/screens/shop-browser.ts`: replace `upgradeRows` with compact grid; use `browseCard`, current `shop.inspect`, `shop.buy` and existing button/clip helpers. Current inspector uses `layout.listTop` — move to the body/category top. Divider spans the whole body; keep footer fixed. Shards preview/management paths already exist; don't rebuild them.
- `src/app/run/setup-shop-renderers.ts`: existing tab/category/item actions reset selection and scroll; `renderShop` writes resolved snapshot selection back to state. Extend only as needed for filter recall/ALL behavior. Preserve validation, SFX, save and achievements.
- `src/gameplay/progression/meta.ts`: authoritative upgrade catalog, prices and effects. No gameplay changes. `src/presentation/screens/codex-shop.ts` retains compact fallback. `docs/VISUAL_DESIGN_DIRECTION.md` and `docs/DESIGN_SYSTEM.md` govern identity, layout and density. Read local AGENTS/lead/ledger/merge guidance before writing.

## Other screens — use the same principles, not the same grid everywhere

Review actual screenshots and the current implementations before changing anything. The goal is cohesive refinement, not a generic dashboard or a mandatory second implementation PR for every screen. Prior original design documents remain available in `docs/product/`. Prioritize visibly beneficial improvements.

| Screen | Evaluate and improve if justified |
|---|---|
| Shards | Keep unified header and aligned browse/inspector. Use appearance-driven tiles with richer selected preview, actual ownership, separate purchase/equip. Collections/loadouts remain secondary views; don't stretch sparse categories or pad with fake tiles. Consider ALL only if cross-slot browsing and state are clear; not required now. Future Music category can fit without a new storefront. |
| Play | Preserve merged fixed columns and footer actions. Check selections with long names, disabled modes, co-op/Drills, description boundaries, actual controls and landscape sizing. Fix residual shifts rather than rebuilding. |
| Codex | Natural fit for compact ability/enemy card browsing and an aligned inspector, if it improves density; preserve full details, filters, unlocks, bestiary art. Guide/Story remain readable text layouts. No mandatory new search engine. |
| Profile / Replays library | Prioritize identity/passport, readable records, compact repeated rows, predictable actions. Preserve replay ownership/store and watch/race/share access. Don't expand this into replay playback architecture changes. |
| Achievements | Compact daily section and permanent achievements with clear status/progress; retain existing filters and reward semantics. Avoid repeating totals and giant empty cards. |
| Leaderboards | Fixed filter/header/columns, compact podium only if needed, more list area, consistent own-rank/scroll behavior. Preserve all existing replay and ranking functionality. |
| Settings | Keep aligned row/control widths and readable descriptions; don't force grid cards. |
| Main menu | Preserve left rail, primary PLAY, actual animated attract world. Only address obvious hierarchy/alignment issues; no promo panels or oversized overlays. |
| Music | Retain library-specific navigation, artwork, transport and playback. Independent menu/stage assignment and Shards song purchasing are a separate coordinated music integration; not authorized as an incidental UI change by this handoff. Leave room in the visual system; coordinate with music lead if requested. |
| Replay theatre / in-game UI | Preserve gameplay visibility and purpose-built controls; no blanket treatment. |

## Completion and evidence

1. Implement Shop grid + alignment/header/density refinements first, then run the game and capture ALL and filtered categories, a long description, one-rank unlock, unavailable/max rank, Shards, and key responsive variants using existing capture tooling. Compare to reference visually. Confirm both tabs have consistent outer bounds and living background.
2. Review other screens in current game, make changes where genuinely beneficial and within lead-authorized scope. Document screens intentionally left alone and why; avoid unnecessary breadth, separate systems or speculative abstractions. Use shared existing components and tokens.
3. Reuse existing tests and browser journeys. Extend existing geometry, selection and purchase-access coverage only where behavior changed. Do not duplicate underlying economy, cosmetic, persistence or input tests. No new test harness. Run required repository checks and current visual/responsive matrix; report real failures and unverified areas. Actual rendered evidence is essential; the HTML is not a game test.
4. Follow current lead/ledger/merge desk workflow and guarded worktree. Keep progress ledger outside Git. Do not overwrite another session's work, merge or deploy without authorization. Include reference in PR or link approved design reference according to lead's documentation convention. Preserve existing original documents. This handoff is guidance and a visual target; writing session decides exact production implementation.
