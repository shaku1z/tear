/**
 * `tear/exact-math`: game rules use only math that every browser engine rounds alike, so a run re-plays to the
 * same state in Chromium, Firefox and WebKit. The engines may round the `Math` functions in REFUSED their own
 * way (Chrome's V8 and Node's differ on sin, cos, atan2 and exp); `GameMath` in src/domain/geometry.ts gives
 * one answer everywhere. `**` goes through `pow`, so it is refused too: `GameMath.powInt` multiplies instead.
 *
 * The exact functions stay allowed: sqrt, abs, floor, ceil, round, trunc, sign, min, max, fround, imul,
 * clz32, the constants and Math.random (refused elsewhere for another reason).
 *
 * Caught: a call, any other reference (`const f = Math.sin`, `Math["cos"]`, `globalThis.Math.sin`),
 * destructuring from Math in a declaration or an assignment, `**` and `**=`. Not caught: an alias of Math
 * (`const M = Math`) and a key built at run time (`Math["s" + "in"]`).
 */
export const REFUSED_MATH = Object.freeze([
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

const OWNER = "/src/domain/geometry.ts";
const REFUSED = new Set(REFUSED_MATH);

const GLOBALS = new Set(["globalThis", "self", "window"]);

/** The name a key spells out when it is written in the source: `sin`, `["sin"]` or `` [`sin`] ``. */
const keyName = (key, computed) => {
  if (!computed && key.type === "Identifier") return key.name;
  if (key.type === "Literal") return String(key.value);
  if (key.type === "TemplateLiteral" && key.expressions.length === 0) return key.quasis[0]?.value.cooked;
  return undefined;
};

/** `Math`, `globalThis.Math`, `self.Math` or `window.Math`. */
const isMath = (node) =>
  (node?.type === "Identifier" && node.name === "Math") ||
  (node?.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    GLOBALS.has(node.object.name) &&
    keyName(node.property, node.computed) === "Math");

export const exactMath = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      inexact:
        "Math.{{name}} may round differently in another browser engine. Use GameMath from src/domain/geometry.ts.",
      power: "`{{operator}}` may round differently in another browser engine. Use GameMath.powInt.",
    },
  },
  create(context) {
    if (context.filename.replaceAll("\\", "/").endsWith(OWNER)) return {};
    const checkPattern = (pattern, source) => {
      if (pattern.type !== "ObjectPattern" || !isMath(source)) return;
      for (const property of pattern.properties) {
        const name = property.type === "Property" ? keyName(property.key, property.computed) : undefined;
        if (name !== undefined && REFUSED.has(name))
          context.report({ node: property, messageId: "inexact", data: { name } });
      }
    };
    return {
      MemberExpression(node) {
        if (!isMath(node.object)) return;
        const name = keyName(node.property, node.computed);
        if (name !== undefined && REFUSED.has(name)) context.report({ node, messageId: "inexact", data: { name } });
      },
      VariableDeclarator(node) {
        checkPattern(node.id, node.init);
      },
      BinaryExpression(node) {
        if (node.operator === "**") context.report({ node, messageId: "power", data: { operator: "**" } });
      },
      AssignmentExpression(node) {
        if (node.operator === "=") checkPattern(node.left, node.right);
        if (node.operator === "**=") context.report({ node, messageId: "power", data: { operator: "**=" } });
      },
    };
  },
};
