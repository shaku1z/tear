// The tests a change can break, and a run of them: `pnpm test:related [files…] [--list] [vitest flags]`.
//
// `vitest related` alone follows imports, so it misses a test that names a file as text (a pinned
// list of paths, a config file a test reads) and a test that reads the whole tree with git. Both
// broke main after a green local run (#418: a file left a pinned list in tests/unit/replay-record.test.ts,
// which imports nothing it names). This adds them, and the node:test files the checks run:
//
//   - the changed test files themselves;
//   - tests whose text names a changed or deleted file by its repository path, with or without
//     its extension;
//   - tests that name, as a whole string, a folder holding a changed file (they read that folder);
//   - tests that run `git ls-files` or `git grep` (they read the tree, so any change can reach them);
//   - and, through `vitest related`, the tests whose imports reach a changed file.
//
// The checks the gate does not run (config/checks.json's nightly, weekly and on-demand groups) are
// picked by the same text rules over their command and the test files it names. A check that calls a
// test hook (`__TEAR_…__`) is also picked by a changed file that holds that hook, and by a changed source
// file whose name it quotes as an id (a check that fights "source" reaches enemy-types/source.ts through
// the hook that builds the fight). These are listed as "<group>: run by hand: <command>", not run.
//
// With no files it takes the branch's change: the diff from origin/main, uncommitted work and new
// files. `--list` prints what it picked and why, and runs nothing.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { VITEST_TEST_GLOBS, indexedTestFiles } from "./test-files.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function realGit(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** `git grep` output, or nothing when it matches nothing (exit 1). */
function grep(git, args) {
  try {
    return git(["grep", ...args]);
  } catch (error) {
    if (error?.status === 1) return "";
    throw error;
  }
}

const lines = (text) => text.split(/\r?\n/u).filter(Boolean);

/**
 * Room for one command's arguments, in characters. Windows limits a whole command line to 32,767
 * (CreateProcess fails with ENAMETOOLONG past it), and the program and its fixed flags take some of
 * that. Other systems allow far more, but one budget everywhere splits a run the same way on every
 * machine. Every list this script hands a command (changed paths, test files) goes through
 * `argumentBatches`, so a large change makes more commands, never a longer one.
 */
export const COMMAND_ARGUMENT_BUDGET = 24_000;

/** An argument's share of a command line: its characters, a separating space and two quotes. */
const argumentCost = (argument) => argument.length + 3;

/**
 * `items` split, in order, into batches whose cost fits `budget`. `cost` gives one item's share; an item
 * that alone exceeds the budget goes in a batch by itself (it cannot be split).
 */
export function argumentBatches(items, budget = COMMAND_ARGUMENT_BUDGET, cost = argumentCost) {
  const batches = [];
  let batch = [];
  let used = 0;
  for (const item of items) {
    const share = cost(item);
    if (batch.length > 0 && used + share > budget) {
      batches.push(batch);
      batch = [];
      used = 0;
    }
    batch.push(item);
    used += share;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

/** The argument lists for running `fixed` over `items`: one per batch that fits beside `fixed`. */
export function batchedArguments(fixed, items, budget = COMMAND_ARGUMENT_BUDGET) {
  const room = budget - fixed.reduce((total, argument) => total + argumentCost(argument), 0);
  return argumentBatches(items, room).map((batch) => [...fixed, ...batch]);
}

/**
 * The files among `files` that hold any of `patterns` (`git grep -l <mode> -e …`), run in batches of
 * patterns and of files that fit the command line together, and joined. The fixed arguments
 * (`grep -l <mode> --`) take their share of the budget first, as in `batchedArguments`.
 */
export function grepFiles(git, mode, patterns, files) {
  const fixed = ["grep", "-l", mode, "--"].reduce((total, argument) => total + argumentCost(argument), 0);
  const half = Math.floor((COMMAND_ARGUMENT_BUDGET - fixed) / 2);
  const hits = new Set();
  for (const someFiles of argumentBatches(files, half))
    for (const somePatterns of argumentBatches(patterns, half, (pattern) => argumentCost(pattern) + argumentCost("-e")))
      for (const file of lines(
        grep(git, ["-l", mode, ...somePatterns.flatMap((pattern) => ["-e", pattern]), "--", ...someFiles]),
      ))
        hits.add(file);
  return [...hits].sort();
}

/** The branch's change: committed since origin/main, uncommitted, and new untracked files, deletions included. */
export function branchChange({ git = realGit } = {}) {
  const base = git(["merge-base", "origin/main", "HEAD"]).trim();
  return [
    ...new Set([
      ...lines(git(["diff", "--name-only", "--no-renames", base, "HEAD"])),
      ...lines(git(["diff", "--name-only", "--no-renames", "HEAD"])),
      ...lines(git(["ls-files", "--others", "--exclude-standard"])),
    ]),
  ].sort();
}

/** The node:test files the checks and package scripts run (`node --test … <files>`). */
export function nodeTestFiles(commands) {
  const files = new Set();
  for (const command of commands)
    for (const run of command.matchAll(/node --test\b([^&|;]*)/gu))
      for (const word of run[1].trim().split(/\s+/u)) if (/^tests\/.+\.test\.mjs$/u.test(word)) files.add(word);
  return [...files].sort();
}

const readChecks = () => JSON.parse(readFileSync(path.join(root, "config/checks.json"), "utf8"));

function checkCommands() {
  const scripts = Object.values(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts);
  const checks = [];
  const walk = (value) => {
    if (typeof value === "string") checks.push(value);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(readChecks());
  return [...scripts, ...checks];
}

/**
 * The checks the gate does not run, from config/checks.json: those in a group outside `gate` whose id
 * no gate group has. A check runs after the build steps (the gate's `build` group) its group runs
 * before it, so its command starts with them. `files` are the test files the command names.
 */
export function handRunChecks(config) {
  const gateIds = new Set(config.gate.flatMap((group) => config.groups[group].map((check) => check.id)));
  const buildIds = new Set((config.groups.build ?? []).map((check) => check.id));
  const checks = [];
  for (const [group, list] of Object.entries(config.groups)) {
    if (config.gate.includes(group)) continue;
    const before = [];
    for (const check of list) {
      if (buildIds.has(check.id)) before.push(check.run);
      else if (!gateIds.has(check.id)) {
        const files = [...new Set(check.run.match(/(?<![\w./-])tests\/[\w./-]+\.\w+/gu) ?? [])];
        checks.push({ group, id: check.id, run: [...before, check.run].join(" && "), files });
      }
    }
  }
  return checks;
}

const HOOK = /__TEAR_[A-Z0-9_]+__/gu;
const stemOf = (file) => withoutExtension(file.slice(file.lastIndexOf("/") + 1));

/**
 * Why each hand-run check goes with `changed`: a map from check to its reasons. A check's text is its
 * command and the test files it names (`textOf`), read by the same rules as a test's. A check that
 * calls a hook is also reached by a changed file `holding(hook)` lists, and by a changed source file
 * whose name it quotes whole.
 */
export function selectChecks({ changed, checks, textOf, holding }) {
  const texts = new Map(checks.map((check) => [check, [check.run, ...check.files.map(textOf)].join("\n")]));
  const keys = new Map(checks.map((check) => [`${check.group}:${check.id}`, check]));
  const byKey = selectTests({
    changed,
    tests: [...keys.keys()],
    textOf: (key) => texts.get(keys.get(key)),
    scanners: [],
  });
  const picked = new Map([...byKey].map(([key, reasons]) => [keys.get(key), reasons]));
  const add = (check, reason) => {
    if (!picked.has(check)) picked.set(check, []);
    if (!picked.get(check).includes(reason)) picked.get(check).push(reason);
  };
  const sources = changed.filter((file) => file.startsWith("src/"));
  for (const [check, text] of texts) {
    const hooks = [...new Set(text.match(HOOK) ?? [])];
    if (hooks.length === 0) continue;
    for (const hook of hooks) for (const file of holding(hook)) add(check, `${file} holds ${hook}, which it calls`);
    const { quoted } = mentions(text);
    for (const file of sources)
      if (quoted.has(stemOf(file))) add(check, `quotes "${stemOf(file)}", the name of ${file}, through ${hooks[0]}`);
  }
  return picked;
}

const withoutExtension = (file) => file.replace(/\.[^./]+$/u, "");
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Every folder above `file`, deepest first, without the repository root. */
export function folders(file) {
  const parts = file.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, parts.length - index).join("/"));
}

/** The characters a path is written with in this repository; a run of them is one path-like word. */
const PATH_RUN = /[\w./-]+/gu;
const PATH_ONLY = /^[\w./-]+$/u;
const QUOTES = new Set(['"', "'", "`"]);

/**
 * What a test's text names, read in one pass:
 * - `names`: for each path-like run, the run itself and each start of it that ends before a "." or a
 *   "/" (a path written with its extension, without it, or as the folder of a longer path). A path
 *   is named exactly when it is one of these: not a longer name that starts with it (watch is not
 *   watch-screen) and not one that ends with it (README is not docs/README).
 * - `quoted`: each run written whole between quotes, without one trailing slash (a folder it reads).
 */
export function mentions(text) {
  const names = new Set();
  const quoted = new Set();
  for (const match of text.matchAll(PATH_RUN)) {
    const run = match[0];
    for (let end = 1; end <= run.length; end += 1)
      if (end === run.length || run[end] === "." || run[end] === "/") names.add(run.slice(0, end));
    if (QUOTES.has(text[match.index - 1] ?? "") && QUOTES.has(text[match.index + run.length] ?? ""))
      quoted.add(run.endsWith("/") ? run.slice(0, -1) : run);
  }
  return { names, quoted };
}

/**
 * Why each test file goes with `changed`: a map from test file to its reasons. `textOf` reads a test's
 * text; `searched` are the tests whose text the rules read (a cheap superset, such as git grep's
 * fixed-string hits); `scanners` are the tests that read the tree with git. Each searched test's text
 * is read once into an index of what it names, so the work grows with tests plus changed files, not
 * their product. A path with a character no path-like run holds is matched by its own expression.
 */
export function selectTests({ changed, tests, textOf, scanners, searched = tests }) {
  const known = new Set(tests);
  const picked = new Map();
  const add = (file, reason) => {
    if (!known.has(file)) return;
    if (!picked.has(file)) picked.set(file, []);
    if (!picked.get(file).includes(reason)) picked.get(file).push(reason);
  };
  const byName = new Map();
  const byQuoted = new Map();
  const index = (map, key, test) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(test);
  };
  for (const test of searched) {
    const { names, quoted } = mentions(textOf(test));
    for (const name of names) index(byName, name, test);
    for (const folder of quoted) index(byQuoted, folder, test);
  }
  const naming = (stem) =>
    PATH_ONLY.test(stem)
      ? (byName.get(stem) ?? [])
      : searched.filter((test) => new RegExp(`(?<![\\w./-])${escape(stem)}(?![\\w-])`, "u").test(textOf(test)));
  const quoting = (folder) =>
    PATH_ONLY.test(folder)
      ? (byQuoted.get(folder) ?? [])
      : searched.filter((test) => new RegExp(`["'\`]${escape(folder)}/?["'\`]`, "u").test(textOf(test)));
  for (const file of changed) add(file, "changed");
  for (const file of changed) {
    for (const test of naming(withoutExtension(file))) if (test !== file) add(test, `names ${file}`);
    for (const folder of folders(file)) for (const test of quoting(folder)) add(test, `reads ${folder}/`);
  }
  if (changed.length > 0) for (const test of scanners) add(test, "reads the tree with git");
  return picked;
}
/** The selection for `changed` in this repository. */
export function relatedTests(changed, { git = realGit } = {}) {
  const vitestTests = indexedTestFiles(VITEST_TEST_GLOBS, { git });
  const nodeTests = nodeTestFiles(checkCommands()).filter((file) => existsSync(path.join(root, file)));
  const tests = [...vitestTests, ...nodeTests];
  const pathspecs = tests.map((file) => `:(literal)${file}`);
  const texts = new Map();
  const textOf = (file) => {
    if (!texts.has(file)) texts.set(file, readFileSync(path.join(root, file), "utf8"));
    return texts.get(file);
  };
  const needles = [...new Set(changed.flatMap((file) => [withoutExtension(file), ...folders(file)]))];
  // git grep finds every test holding any needle; the rules index only those.
  const hits = needles.length === 0 ? [] : grepFiles(git, "-F", needles, pathspecs);
  const scanners = grepFiles(git, "-E", [`["'](ls-files|grep)["']`], pathspecs);
  const picked = selectTests({ changed, tests, textOf, scanners, searched: hits });
  const nodeSet = new Set(nodeTests);
  // A hook is installed by source; a changed source file that holds its name reaches every check calling it.
  const sources = changed
    .filter((file) => file.startsWith("src/") && existsSync(path.join(root, file)))
    .map((file) => `:(literal)${file}`);
  const holders = new Map();
  const holding = (hook) => {
    if (!holders.has(hook)) holders.set(hook, sources.length === 0 ? [] : grepFiles(git, "-F", [hook], sources));
    return holders.get(hook);
  };
  // A check that only runs tests this script already picks and runs (check:quick's repository guards) adds nothing.
  const known = new Set(tests);
  const checks = selectChecks({
    changed,
    checks: handRunChecks(readChecks())
      .filter((check) => check.files.length === 0 || check.files.some((file) => !known.has(file)))
      .map((check) => ({ ...check, files: check.files.filter((file) => existsSync(path.join(root, file))) })),
    textOf,
    holding,
  });
  return {
    picked,
    checks,
    vitest: [...picked.keys()].filter((file) => !nodeSet.has(file)).sort(),
    node: [...picked.keys()].filter((file) => nodeSet.has(file)).sort(),
  };
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function main() {
  const args = process.argv.slice(2);
  const list = args.includes("--list");
  const flags = args.filter((arg) => arg.startsWith("-") && arg !== "--list");
  const given = args
    .filter((arg) => !arg.startsWith("-"))
    .map((arg) => arg.replaceAll("\\", "/").replace(/^\.\//u, ""));
  const changed = given.length > 0 ? given : branchChange();
  const { picked, checks, vitest, node } = relatedTests(changed);
  const sources = changed.filter((file) => existsSync(path.join(root, file)) && !picked.has(file));
  console.log(`test:related: ${changed.length} changed file(s); by text and tree: ${picked.size} test file(s).`);
  for (const [file, reasons] of [...picked].sort(([a], [b]) => a.localeCompare(b)))
    console.log(`  ${file}  (${reasons.join("; ")})`);
  if (checks.size > 0) {
    console.log(`test:related: ${checks.size} check(s) the gate does not run go with this change; run them by hand:`);
    for (const [check, reasons] of checks)
      console.log(`  ${check.group}: run by hand: ${check.run}  (${reasons.join("; ")})`);
  }
  if (list) {
    console.log("vitest related adds the tests whose imports reach a changed file; --list does not run it.");
    return 0;
  }
  // A change too large for one command line runs in several: each batch is its own run and its own
  // verdict, and every batch runs whatever an earlier one said. A test whose imports reach sources in
  // two batches runs in both.
  const vitestRuns = batchedArguments(
    [path.join(root, "node_modules/vitest/vitest.mjs"), "related", "--run", ...flags],
    [...sources, ...vitest],
  );
  const nodeRuns = batchedArguments(["--test", "--test-concurrency=1"], node);
  if (vitestRuns.length > 1 || nodeRuns.length > 1)
    console.log(
      `test:related: the files fill more than one command line: ${vitestRuns.length} vitest and ${nodeRuns.length} node:test run(s).`,
    );
  let status = 0;
  for (const args of [...vitestRuns, ...nodeRuns]) status = run(process.execPath, args) || status;
  return status;
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) process.exitCode = main();
