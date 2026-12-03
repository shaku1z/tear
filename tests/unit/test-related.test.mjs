// pnpm test:related (scripts/test-related.mjs) picks the tests a change can break, including the ones
// vitest's import graph cannot see. #418 went red on main after a green local run: it moved
// src/app/replay/browser-replay-clip-export.ts off the replay format, and tests/unit/replay-record.test.ts
// pinned that path in a list without importing it.
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  argumentBatches,
  batchedArguments,
  COMMAND_ARGUMENT_BUDGET,
  folders,
  grepFiles,
  handRunChecks,
  mentions,
  nodeTestFiles,
  relatedTests,
  selectChecks,
  selectTests,
} from "../../scripts/test-related.mjs";

/** selectTests over in-memory test files, the way relatedTests calls it over git grep's hits. */
function pick(changed, files, scanners = []) {
  return selectTests({ changed, tests: Object.keys(files), textOf: (file) => files[file], scanners });
}

describe("test:related", () => {
  it("picks a test that pins a changed file in a list and imports nothing (the #418 miss)", () => {
    const picked = pick(["src/app/replay/browser-replay-clip-export.ts"], {
      "tests/unit/replay-record.test.ts": `const REPLAY_FORMAT_FILES = [\n  "src/app/replay/browser-replay-clip-export.ts",\n];`,
      "tests/unit/unrelated.test.ts": `import { x } from "../../src/app/other";`,
    });
    expect([...picked.keys()]).toEqual(["tests/unit/replay-record.test.ts"]);
    expect(picked.get("tests/unit/replay-record.test.ts")).toEqual([
      "names src/app/replay/browser-replay-clip-export.ts",
    ]);
  });

  it("picks a test naming a deleted file without its extension, and not one naming a longer name", () => {
    const picked = pick(["src/app/replay/watch.ts"], {
      "tests/unit/a.test.ts": `expect(existsSync("src/app/replay/watch")).toBe(false);`,
      "tests/unit/b.test.ts": `const file = "src/app/replay/watch-screen.ts";`,
    });
    expect([...picked.keys()]).toEqual(["tests/unit/a.test.ts"]);
    const readme = pick(["README.md"], {
      "tests/unit/root.test.ts": `readFileSync(join(root, "README.md"))`,
      "tests/unit/docs.test.ts": `readFileSync("docs/README.md")`,
    });
    expect([...readme.keys()]).toEqual(["tests/unit/root.test.ts"]);
  });

  it("picks a test that names a folder holding the change as a whole string", () => {
    const picked = pick(["src/app/replay/watch.ts"], {
      "tests/unit/reads.test.ts": `git(["grep", "-l", "x", "--", "src/app/replay/"]);`,
      "tests/unit/sibling.test.ts": `readdirSync("src/app/replay-tools");`,
    });
    expect([...picked.keys()]).toEqual(["tests/unit/reads.test.ts"]);
    expect(folders("src/app/replay/watch.ts")).toEqual(["src/app/replay", "src/app", "src"]);
  });

  it("adds the tests that read the tree with git to any change, and picks a changed test itself", () => {
    const files = { "tests/unit/scan.test.mjs": "", "tests/unit/self.test.ts": "" };
    expect([...pick(["docs/README.md"], files, ["tests/unit/scan.test.mjs"]).keys()]).toEqual([
      "tests/unit/scan.test.mjs",
    ]);
    expect([...pick([], files, ["tests/unit/scan.test.mjs"]).keys()]).toEqual([]);
    expect(
      pick(["tests/unit/self.test.ts", "tests/unit/not-collected.test.ts"], files).get("tests/unit/self.test.ts"),
    ).toEqual(["changed"]);
  });

  it("reads the node:test files from the commands that run them", () => {
    expect(
      nodeTestFiles([
        "node --test --test-concurrency=1 tests/a.test.mjs tests/parity/b.test.mjs && node scripts/x.mjs",
        "node --test wiki/tests/wiki.test.mjs",
        "vitest run tests/unit/c.test.ts",
      ]),
    ).toEqual(["tests/a.test.mjs", "tests/parity/b.test.mjs"]);
  });

  it("splits a file list longer than one command line into runs that each fit, in order, losing none (#420)", () => {
    // Replay PR 8a changed 132 files; its list crashed the run on Windows with spawn ENAMETOOLONG.
    const files = Array.from(
      { length: 2_000 },
      (_, index) => `tests/unit/a-long-test-file-name-${String(index).padStart(4, "0")}.test.ts`,
    );
    const fixed = ["node_modules/vitest/vitest.mjs", "related", "--run"];
    expect(files.join(" ").length).toBeGreaterThan(COMMAND_ARGUMENT_BUDGET);
    const runs = batchedArguments(fixed, files);
    expect(runs.length).toBeGreaterThan(1);
    for (const args of runs) {
      expect(args.slice(0, fixed.length)).toEqual(fixed);
      expect(args.reduce((total, argument) => total + argument.length + 3, 0)).toBeLessThanOrEqual(
        COMMAND_ARGUMENT_BUDGET,
      );
    }
    expect(runs.flatMap((args) => args.slice(fixed.length))).toEqual(files);
    expect(batchedArguments(fixed, [])).toEqual([]);
    expect(argumentBatches(["a", "x".repeat(50), "b"], 20)).toEqual([["a"], ["x".repeat(50)], ["b"]]);
  });

  it("greps patterns and files longer than one command line in calls that each fit, and joins the hits", () => {
    // A fake `git grep -l -F`: a file is a hit when its name is a pattern. No call may pass the budget.
    const files = Array.from({ length: 1_500 }, (_, index) => `src/a-long-folder/file-${String(index)}.ts`);
    const patterns = Array.from({ length: 1_500 }, (_, index) => `file-${String(index * 7)}.ts`);
    const calls = [];
    const git = (args) => {
      calls.push(args);
      const dash = args.indexOf("--");
      const wanted = new Set(args.slice(0, dash).filter((_, at, list) => list[at - 1] === "-e"));
      const hits = args.slice(dash + 1).filter((file) => wanted.has(file.slice(file.lastIndexOf("/") + 1)));
      if (hits.length === 0) throw Object.assign(new Error("no match"), { status: 1 });
      return `${hits.join("\n")}\n`;
    };
    expect(files.join(" ").length + patterns.join(" ").length).toBeGreaterThan(2 * COMMAND_ARGUMENT_BUDGET);
    const hits = grepFiles(git, "-F", patterns, files);
    expect(calls.length).toBeGreaterThan(2);
    for (const args of calls) {
      expect(args.slice(0, 3)).toEqual(["grep", "-l", "-F"]);
      expect(args.reduce((total, argument) => total + argument.length + 3, 0)).toBeLessThanOrEqual(
        COMMAND_ARGUMENT_BUDGET,
      );
    }
    expect(hits).toEqual(files.filter((_, index) => index % 7 === 0).sort());
    const broken = () => {
      throw Object.assign(new Error("bad pathspec"), { status: 128 });
    };
    expect(() => grepFiles(broken, "-F", ["x"], ["y"])).toThrow("bad pathspec");
  });

  it("indexes what a test names in one pass, as the path rules read it", () => {
    const { names, quoted } = mentions(
      `readFileSync("src/app/replay/watch.ts"); import x from "../../src/app/other"; git(["grep", "src/app/"]);`,
    );
    expect(names.has("src/app/replay/watch")).toBe(true);
    expect(names.has("src/app/replay/watch.ts")).toBe(true);
    expect(names.has("src/app/replay/wat")).toBe(false);
    expect(names.has("src/app/other")).toBe(false); // written after "../../", so not this path
    expect(quoted.has("src/app")).toBe(true);
    expect(quoted.has("src/app/replay/watch.ts")).toBe(true);
    expect(quoted.has("src/app/replay")).toBe(false);
  });

  it("still matches a path written with a character no path-like word holds", () => {
    const picked = pick(["docs/notes/a b.md"], {
      "tests/unit/space.test.ts": `readFileSync("docs/notes/a b.md")`,
      "tests/unit/other.test.ts": `readFileSync("docs/notes/a")`,
    });
    expect([...picked.keys()]).toEqual(["tests/unit/space.test.ts"]);
  });

  it("in this repository, finds the tree scanners, the node:test files and the hand-run checks for a source change", () => {
    const bridge = "src/tearbench/browser/live-runtime-bridge.ts";
    const { vitest, node, picked, checks } = relatedTests(["src/app/replay/watch.ts", bridge]);
    expect(vitest).toContain("tests/unit/replay-record.test.ts");
    expect(picked.get("tests/unit/replay-record.test.ts")).toContain("reads the tree with git");
    expect(vitest).toContain("tests/unit/release-developer-code.test.mjs");
    expect(node).toContain("tests/source-architecture.test.mjs");
    for (const file of [...vitest, ...node]) expect(file).toMatch(/^tests\/.+\.test\.(?:ts|mjs)$/u);
    // The hook's source reaches the nightly State Setup checks that call it; no gate check is listed.
    const sourceVoid = [...checks].find(([check]) => check.id === "state-setup-source-void");
    expect(sourceVoid?.[1]).toContain(`${bridge} holds __TEAR_RUNTIME_ENVIRONMENT__, which it calls`);
    for (const check of checks.keys()) expect(["nightly", "weekly", "mobile"]).toContain(check.group);
  });
});

describe("test:related, checks the gate does not run", () => {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

  it("takes the checks outside the gate, each after the build steps its group runs first", () => {
    const config = {
      gate: ["static", "build", "browser"],
      groups: {
        fast: [{ id: "lint", run: "node scripts/lint.mjs --changed" }],
        static: [{ id: "lint", run: "node scripts/lint.mjs" }],
        build: [{ id: "build-test", run: "node scripts/build-target.mjs test" }],
        browser: [{ id: "smoke", run: "node tests/browser-smoke.js" }],
        nightly: [
          { id: "build-test", run: "node scripts/build-target.mjs test" },
          { id: "seek", run: "node tests/browser-seek.js --fixture=tests/parity/a.json" },
        ],
        weekly: [
          { id: "endurance", run: "node node_modules/vitest/vitest.mjs run --config vitest.endurance.config.ts" },
        ],
      },
    };
    expect(handRunChecks(config)).toEqual([
      {
        group: "nightly",
        id: "seek",
        run: "node scripts/build-target.mjs test && node tests/browser-seek.js --fixture=tests/parity/a.json",
        files: ["tests/browser-seek.js", "tests/parity/a.json"],
      },
      {
        group: "weekly",
        id: "endurance",
        run: "node node_modules/vitest/vitest.mjs run --config vitest.endurance.config.ts",
        files: [],
      },
    ]);
  });

  it("picks a check by name, by the source holding a hook it calls, or by an id it quotes through a hook", () => {
    const check = (id, text) => ({
      check: { group: "nightly", id, run: `node tests/${id}.js`, files: [`tests/${id}.js`] },
      text,
    });
    const all = [
      check("fights-source", `window.__TEAR_RUNTIME_ENVIRONMENT__.create("A").build({ boss: "source" });`),
      check("no-hook", `const boss = "source";`),
      check("names-config", `readFileSync("config/checks.json");`),
    ];
    const texts = new Map(all.map(({ check: c, text }) => [c.files[0], text]));
    const select = (changed, holders = {}) =>
      new Map(
        [
          ...selectChecks({
            changed,
            checks: all.map(({ check: c }) => c),
            textOf: (file) => texts.get(file),
            holding: (hook) => holders[hook] ?? [],
          }),
        ].map(([c, reasons]) => [c.id, reasons]),
      );
    expect(select(["src/gameplay/entities/enemy-types/source.ts"])).toEqual(
      new Map([
        [
          "fights-source",
          [
            'quotes "source", the name of src/gameplay/entities/enemy-types/source.ts, through __TEAR_RUNTIME_ENVIRONMENT__',
          ],
        ],
      ]),
    );
    const bridge = "src/tearbench/browser/live-runtime-bridge.ts";
    expect(select([bridge], { __TEAR_RUNTIME_ENVIRONMENT__: [bridge] })).toEqual(
      new Map([["fights-source", [`${bridge} holds __TEAR_RUNTIME_ENVIRONMENT__, which it calls`]]]),
    );
    expect([...select(["config/checks.json"]).keys()]).toEqual(["names-config"]);
    expect([...select(["tests/no-hook.js"]).keys()]).toEqual(["no-hook"]);
    expect(select(["src/app/replay/watch.ts"]).size).toBe(0);
  });

  it("lists the c40 Source void seek for #392's change, which made it the nightly red (#427)", () => {
    // #392 made the Unmake a move in the fight and broke tests/browser-c40-source-void-ghost-seek.js, which
    // test:related did not list. The check names no source file; it fights "source" through the runtime hook.
    const changed = git("diff", "--name-only", "--no-renames", "66877cba^", "66877cba").split(/\r?\n/u).filter(Boolean);
    const before = "7a8b1696"; // main with the check, before it was removed
    const checks = handRunChecks(JSON.parse(git("show", `${before}:config/checks.json`))).filter(
      (check) => check.id === "source-void-replay-seek",
    );
    expect(checks).toHaveLength(1);
    const picked = selectChecks({
      changed,
      checks,
      textOf: (file) => git("show", `${before}:${file}`),
      holding: () => [],
    });
    const seek = [...picked][0];
    expect(seek?.[0].run).toBe(
      "node scripts/build-target.mjs test-standalone && node tests/browser-c40-source-void-ghost-seek.js",
    );
    expect(seek?.[1]).toContain(
      'quotes "source", the name of src/gameplay/entities/enemy-types/source.ts, through __TEAR_RUNTIME_ENVIRONMENT__',
    );
  });
});
