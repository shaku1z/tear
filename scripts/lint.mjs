// The one ESLint target list. `pnpm lint` and the TearBench `static.lint` task (which
// CI's check:functional runs) both execute this file, so the two cannot drift apart.
// Extra arguments (for example `--fix` or `--cache`) are passed through to ESLint. `--changed` lints
// the files this checkout changes (scripts/changed-files.mjs) and the unchanged files that import them,
// directly or through a module that re-exports them: a type-aware rule fires in the importer when a
// changed module's types change (#425: a function began returning a promise, and its unchanged caller
// left it floating). A type change that travels further, through a module's inferred types with no
// re-export, is left to the full lint, which CI runs.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { importersOf } from "./architecture/source-graph.mjs";
import { changedFiles, withinTargets } from "./changed-files.mjs";
import { batchedArguments, grepFiles } from "./test-related.mjs";

export const LINT_TARGETS = Object.freeze([
  "src",
  "scripts",
  "tests",
  "vite.config.ts",
  "vitest.config.ts",
  "vitest.endurance.config.ts",
]);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LINTED = /\.(?:[cm]?js|ts)$/u;

/**
 * What `--changed` lints: the changed files inside the targets, and the files among `files` that import
 * one of them (`importersOf` in scripts/architecture/source-graph.mjs). `textOf` reads a file; `holding`
 * names the files that may hold an import pattern (`git grep` in a real run, so few files are read).
 */
export function changedLintFiles(changed, files, textOf, holding = undefined, targets = LINT_TARGETS) {
  const lintable = (file) => LINTED.test(file) && withinTargets(file, targets);
  const own = changed.filter(lintable);
  return { changed: own, importers: importersOf(own, files.filter(lintable), textOf, holding) };
}

/** The tracked files under the targets that hold one of `patterns` (`git grep -E`, batched). */
function grepHolding(patterns) {
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return grepFiles(git, "-E", patterns, [...LINT_TARGETS]);
}

/** The tracked and untracked files under the targets that exist, repository-relative. */
function targetFiles() {
  const result = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...LINT_TARGETS], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`git ls-files failed: ${result.stderr.trim()}`);
  const files = new Set(result.stdout.split(/\r?\n/u).filter(Boolean));
  return [...files].filter((file) => existsSync(resolve(root, file)));
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const eslint = resolve(root, "node_modules", "eslint", "bin", "eslint.js");
  // Type-aware linting of the whole repository needs more than Node's default heap; without this
  // ESLint dies with "JavaScript heap out of memory" on the hosted runner, which has about 16 GB.
  const heap = "--max-old-space-size=6144";
  const options = process.argv.slice(2);
  let targets = LINT_TARGETS;
  if (options.includes("--changed")) {
    const texts = new Map();
    const textOf = (file) => {
      if (!texts.has(file)) texts.set(file, readFileSync(resolve(root, file), "utf8"));
      return texts.get(file);
    };
    const selected = changedLintFiles(changedFiles(root), targetFiles(), textOf, grepHolding);
    targets = [...selected.changed, ...selected.importers];
    if (targets.length === 0) {
      console.log("lint: no changed files to lint");
      process.exit(0);
    }
    console.log(`lint: ${selected.changed.length} changed file(s), ${selected.importers.length} unchanged importer(s)`);
    options.splice(options.indexOf("--changed"), 1, "--no-warn-ignored");
  }
  // A long list (a large change and its importers) is split into commands that fit the command line.
  let status = 0;
  for (const args of batchedArguments([heap, eslint, ...options], targets)) {
    const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
    if (result.error) throw result.error;
    status ||= result.status ?? 1;
  }
  process.exit(status);
}
