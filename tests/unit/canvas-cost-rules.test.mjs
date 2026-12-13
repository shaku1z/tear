// Canvas drawing the browser is slow to turn into pixels, refused across the game's source.
//
// The Music screen fell to a few frames a second (2026-12-13) because its text set the canvas
// `letterSpacing` property: Chrome rasterises text drawn with it far more slowly. Tear tracks
// letters by hand (`ui.trackedText`, and `say` on the Music screen), so no source sets it.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const sources = execFileSync("git", ["ls-files", "src"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((file) => /\.(ts|mjs|js)$/.test(file));

/** An assignment to `letterSpacing` on anything: `canvas.letterSpacing = ...`, `ctx["letterSpacing"] = ...`. */
const LETTER_SPACING = /(\.letterSpacing|\[\s*["']letterSpacing["']\s*\])\s*=(?!=)/;

describe("canvas cost rules", () => {
  it("reads the game's source", () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it("never sets the canvas letterSpacing property", () => {
    const offenders = sources.filter((file) =>
      readFileSync(join(root, file), "utf8")
        .split("\n")
        .some((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*") && LETTER_SPACING.test(line)),
    );
    expect(offenders).toEqual([]);
  });

  it("recognises the assignments it refuses", () => {
    expect(LETTER_SPACING.test("canvas.letterSpacing = `2px`;")).toBe(true);
    expect(LETTER_SPACING.test('ctx["letterSpacing"] = "2px";')).toBe(true);
    expect(LETTER_SPACING.test('if (canvas.letterSpacing === "0px") {}')).toBe(false);
  });
});
