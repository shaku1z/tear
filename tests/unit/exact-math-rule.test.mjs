// `tear/exact-math` (scripts/eslint-rules/exact-math.mjs): game rules use only math every browser engine rounds
// alike. This lists every Math function the rule refuses, and every one it allows, so a Math function added to
// the engine fails here until someone decides which list it belongs on.
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { REFUSED_MATH, exactMath } from "../../scripts/eslint-rules/exact-math.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ALLOWED_MATH = [
  "abs",
  "ceil",
  "clz32",
  "f16round",
  "floor",
  "fround",
  "imul",
  "max",
  "min",
  "random",
  "round",
  "sign",
  "sqrt",
  "trunc",
];

const tester = new RuleTester({ languageOptions: { ecmaVersion: 2024, sourceType: "module" } });
const anywhere = "C:/repo/src/gameplay/example.ts";
const owner = "C:/repo/src/domain/geometry.ts";
const inexact = (code, name) => ({ code, filename: anywhere, errors: [{ messageId: "inexact", data: { name } }] });
const power = (code) => ({ code, filename: anywhere, errors: [{ messageId: "power" }] });

describe("tear/exact-math lists", () => {
  it("sorts every Math function into refused or allowed", () => {
    // An older Node may lack a newer allowed function (f16round), so this asks only that none is unsorted.
    const sorted = new Set([...REFUSED_MATH, ...ALLOWED_MATH]);
    const functions = Object.getOwnPropertyNames(Math).filter((name) => typeof Math[name] === "function");
    expect(functions.filter((name) => !sorted.has(name))).toEqual([]);
    expect(REFUSED_MATH.filter((name) => typeof Math[name] !== "function")).toEqual([]);
  });

  it("refuses exactly these", () => {
    expect(REFUSED_MATH).toEqual([
      "acos",
      "acosh",
      "asin",
      "asinh",
      "atan",
      "atan2",
      "atanh",
      "cbrt",
      "cos",
      "cosh",
      "exp",
      "expm1",
      "hypot",
      "log",
      "log10",
      "log1p",
      "log2",
      "pow",
      "sin",
      "sinh",
      "tan",
      "tanh",
    ]);
  });
});

tester.run("tear/exact-math", exactMath, {
  valid: [
    ...ALLOWED_MATH.map((name) => ({ code: `const value = Math.${name}(1, 2);`, filename: anywhere })),
    { code: "const value = Math.PI * Math.SQRT2 + Math.E;", filename: anywhere },
    { code: "const value = GameMath.sin(angle) * GameMath.powInt(1.06, level);", filename: anywhere },
    { code: "const value = Math.sin(angle) + base ** 2;", filename: owner },
    { code: "const value = other.sin(angle);", filename: anywhere },
  ],
  invalid: [
    ...REFUSED_MATH.map((name) => inexact(`const value = Math.${name}(1, 2);`, name)),
    inexact("const turn = Math.sin;", "sin"),
    inexact('const value = Math["cos"](angle);', "cos"),
    inexact("const { atan2 } = Math;", "atan2"),
    inexact("const { exp: decay } = Math;", "exp"),
    inexact("let sin; ({ sin } = Math);", "sin"),
    inexact('const { ["tan"]: tangent } = Math;', "tan"),
    inexact("const value = Math[`log`](2);", "log"),
    inexact("const value = Math?.sin(angle);", "sin"),
    inexact("const value = globalThis.Math.sin(angle);", "sin"),
    inexact('const value = self["Math"].cos(angle);', "cos"),
    power("const value = base ** 2;"),
    power("const value = 1.06 ** level;"),
    power("value **= 2;"),
    {
      code: "const value = Math.hypot(1, 2);",
      filename: "C:\\repo\\src\\domain\\collision.ts",
      errors: [{ messageId: "inexact" }],
    },
  ],
});
