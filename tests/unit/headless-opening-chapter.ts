import { expect } from "vitest";

import type { ProductionHeadlessEnvironment } from "../../src/playtest/headless/production-headless-environment";

/**
 * A natural headless Adventure opening shows the first chapter's card over the live arena, as live play does
 * (plans/active/CINEMATICS_OVERHAUL.md, PR 7). Nothing needs skipping: the player is in control from the first
 * tick. Requires that the card is showing.
 */
export function expectOpeningChapterCard(environment: ProductionHeadlessEnvironment, label = "opening chapter"): void {
  expect(environment.world().stageBeat()?.kind, label).toBe("chapter");
}
