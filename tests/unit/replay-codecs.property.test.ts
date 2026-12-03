/** Replay actions: an action normalized once is unchanged by normalizing it again. */
import { describe, expect, it } from "vitest";

import { normalizeGameAction } from "../../src/input/game-action";
import { anyAction, anyValue } from "./property-arbitraries";
import { checkProperty, fc } from "./property-harness";

describe("game actions", () => {
  it("normalizing twice gives the first result", () => {
    checkProperty(
      fc.property(fc.oneof(anyAction, anyValue), (candidate) => {
        const first = normalizeGameAction(candidate);
        if (first.ok) expect(normalizeGameAction(first.action)).toEqual(first);
      }),
    );
  });
});
