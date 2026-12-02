// `pnpm lint --changed` (scripts/lint.mjs), which check:quick runs, lints the changed files and the
// unchanged files that import them. #425 went red in CI's full lint after a green check:quick: a changed
// function began returning a promise, and no-floating-promises fired in its unchanged caller.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { importPattern, importersOf } from "../../scripts/architecture/source-graph.mjs";
import { changedLintFiles, LINT_TARGETS } from "../../scripts/lint.mjs";
import { grepFiles } from "../../scripts/test-related.mjs";

const FILES = {
  "src/app/replay/live-replay-production.ts": "export async function runEnded() {}",
  // The #425 caller: unchanged, imports the changed module for its type only.
  "src/app/engineering/replay-tap-inspector.ts":
    'import type { LiveReplayProduction } from "../replay/live-replay-production";',
  "src/app/replay/index.ts": 'export { runEnded } from "./live-replay-production.js";',
  "src/app/run/end.ts": 'import { runEnded } from "../replay";',
  "src/app/run/later.ts": 'import { end } from "./end";',
  "src/app/replay/live-replay-production-view.ts": 'import { view } from "./view";',
  "tests/unit/production.test.ts": 'import { runEnded } from "../../src/app/replay/live-replay-production";',
  "docs/notes.md": "src/app/replay/live-replay-production.ts",
};
const textOf = (file) => FILES[file];
const files = Object.keys(FILES);

describe("lint --changed", () => {
  it("lints an unchanged importer of a changed module, which only the full lint caught (#425)", () => {
    const { changed, importers } = changedLintFiles(["src/app/replay/live-replay-production.ts"], files, textOf);
    expect(changed).toEqual(["src/app/replay/live-replay-production.ts"]);
    expect(importers).toContain("src/app/engineering/replay-tap-inspector.ts");
    expect(importers).toContain("tests/unit/production.test.ts");
  });

  it("follows a module that re-exports the change to its importers, and stops at a plain import", () => {
    const importers = importersOf(["src/app/replay/live-replay-production.ts"], files, textOf);
    expect(importers).toEqual([
      "src/app/engineering/replay-tap-inspector.ts",
      "src/app/replay/index.ts",
      "src/app/run/end.ts",
      "tests/unit/production.test.ts",
    ]);
    // later.ts imports end.ts, which does not re-export the change: the full lint covers that reach.
    expect(importers).not.toContain("src/app/run/later.ts");
    // A longer name that holds the stem, and a document naming the path, import nothing.
    expect(importers).not.toContain("src/app/replay/live-replay-production-view.ts");
  });

  it("lists a changed importer once, as changed, and lints nothing outside the targets", () => {
    const { changed, importers } = changedLintFiles(
      ["src/app/replay/live-replay-production.ts", "src/app/run/end.ts", "docs/notes.md"],
      files,
      textOf,
    );
    expect(changed).toEqual(["src/app/replay/live-replay-production.ts", "src/app/run/end.ts"]);
    expect(importers).not.toContain("src/app/run/end.ts");
    expect(importers).not.toContain("docs/notes.md");
    expect(changedLintFiles([], files, textOf)).toEqual({ changed: [], importers: [] });
  });

  it("reads only the files a search names as holding an import pattern", () => {
    const read = new Set();
    const holding = (patterns) => files.filter((file) => patterns.some((p) => new RegExp(p, "u").test(FILES[file])));
    importersOf(["src/app/replay/live-replay-production.ts"], files, (file) => (read.add(file), FILES[file]), holding);
    expect(read).not.toContain("src/app/run/later.ts");
    expect(read).not.toContain("docs/notes.md");
    expect(importPattern("src/app/replay/index.ts")).toBe(`/(index|replay)(\\.[cm]?[jt]s)?["'\`]`);
  });

  it("in this repository, git grep finds the #425 caller through the same pattern", () => {
    const git = (args) => execFileSync("git", args, { encoding: "utf8" });
    const tracked = git(["ls-files", "--", ...LINT_TARGETS])
      .split(/\r?\n/u)
      .filter(Boolean);
    const { importers } = changedLintFiles(
      ["src/app/replay/live-replay-production.ts"],
      tracked,
      (file) => readFileSync(file, "utf8"),
      (patterns) => grepFiles(git, "-E", patterns, [...LINT_TARGETS]),
    );
    expect(importers).toContain("src/app/engineering/replay-tap-inspector.ts");
  });
});
