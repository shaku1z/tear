/**
 * `GameMath` (src/domain/geometry.ts) gives Node's results bit for bit. Node's V8 uses fdlibm for these
 * functions (measured 2026-12-03: 0 differences in millions of inputs), and so does Firefox; Chrome's V8
 * build does not. If this fails after a Node upgrade, Node stopped being the fdlibm reference: compare the
 * port with fdlibm itself before changing anything.
 */
import { describe, expect, it } from "vitest";

import { GameMath } from "../../src/domain/geometry";

let seed = 20261203;
function random(): number {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return seed / 4294967296;
}
const signed = (scale: number) => (random() * 2 - 1) * scale;
const spread = () => signed(10 ** (random() * 10 - 5));

const SPECIAL = [
  0,
  -0,
  Infinity,
  -Infinity,
  NaN,
  Number.MIN_VALUE,
  -Number.MIN_VALUE,
  1,
  -1,
  1e-300,
  2 ** -28,
  Math.PI / 4,
  Math.PI / 2,
  -Math.PI / 2,
  Math.PI,
  (3 * Math.PI) / 4,
  2 * Math.PI,
  3 * Math.PI,
  31 * (Math.PI / 2),
  32 * (Math.PI / 2),
  1e5,
  -1e5,
  709.78,
  709.79,
  -745.13,
  -745.14,
  0.34657,
  1.0397,
  2 ** -30,
];

function sameBits(
  name: string,
  actual: (value: number) => number,
  expected: (value: number) => number,
  inputs: number[],
) {
  const differing = inputs.filter((value) => !Object.is(actual(value), expected(value)));
  expect(differing.slice(0, 5), `${name}: ${String(differing.length)} of ${String(inputs.length)} differ`).toEqual([]);
}

describe("GameMath", () => {
  const angles = [
    ...SPECIAL,
    ...Array.from({ length: 60_000 }, () => signed(7)),
    ...Array.from({ length: 30_000 }, () => signed(1e4)),
    ...Array.from({ length: 10_000 }, spread),
  ];

  it("sin and cos match fdlibm below 2^19·π/2", () => {
    sameBits("sin", GameMath.sin, Math.sin, angles);
    sameBits("cos", GameMath.cos, Math.cos, angles);
  });

  it("sin and cos stay finite and bounded past 2^19·π/2, where the port keeps the medium reduction", () => {
    // 2^20·π lands close to a multiple of the double 2·Math.PI, so its remainder takes the small path.
    for (const value of [1e6, -3e9, 1e300, Number.MAX_VALUE, 2 ** 20 * Math.PI, -(2 ** 21) * Math.PI])
      for (const result of [GameMath.sin(value), GameMath.cos(value)]) expect(Math.abs(result)).toBeLessThanOrEqual(1);
    const near = 2 ** 20 * Math.PI;
    expect(GameMath.sin(near)).toBe(GameMath.sin(near % (2 * Math.PI)));
    expect(GameMath.cos(near)).toBe(GameMath.cos(near % (2 * Math.PI)));
  });

  it("atan2 matches fdlibm, including zeros, infinities and the quadrants", () => {
    const pairs: [number, number][] = [];
    for (const y of SPECIAL) for (const x of SPECIAL) pairs.push([y, x]);
    for (let index = 0; index < 100_000; index += 1) pairs.push([spread(), spread()]);
    const differing = pairs.filter(([y, x]) => !Object.is(GameMath.atan2(y, x), Math.atan2(y, x)));
    expect(differing.slice(0, 5), `${String(differing.length)} of ${String(pairs.length)} differ`).toEqual([]);
  });

  it("exp matches fdlibm up to overflow and underflow", () => {
    sameBits("exp", GameMath.exp, Math.exp, [
      ...SPECIAL,
      Number.MAX_VALUE,
      -Number.MAX_VALUE,
      ...Array.from({ length: 100_000 }, () => signed(750)),
      ...Array.from({ length: 20_000 }, spread),
    ]);
  });

  it("hypot matches V8 for two and three values", () => {
    const pairs = Array.from({ length: 100_000 }, () => [spread(), spread()] as const);
    expect(pairs.filter(([a, b]) => !Object.is(GameMath.hypot(a, b), Math.hypot(a, b)))).toEqual([]);
    const triples = Array.from({ length: 20_000 }, () => [signed(1e3), signed(1e3), signed(10)] as const);
    expect(triples.filter(([a, b, c]) => !Object.is(GameMath.hypot(a, b, c), Math.hypot(a, b, c)))).toEqual([]);
    expect([GameMath.hypot(), GameMath.hypot(NaN, Infinity), GameMath.hypot(NaN, 1), GameMath.hypot(0, -0)]).toEqual([
      0,
      Infinity,
      NaN,
      0,
    ]);
  });

  it("powInt multiplies by squaring and refuses a fractional exponent", () => {
    expect(GameMath.powInt(1.06, 0)).toBe(1);
    expect(GameMath.powInt(1.06, 1)).toBe(1.06);
    expect(GameMath.powInt(1.06, 3)).toBe(1.06 * 1.06 * 1.06);
    expect(GameMath.powInt(2, -2)).toBe(0.25);
    // Squaring order, not left to right: for 1.05^4 the two orders round differently.
    expect(GameMath.powInt(1.05, 4)).toBe(1.05 * 1.05 * (1.05 * 1.05));
    expect(GameMath.powInt(1.05, 4)).not.toBe(1.05 * 1.05 * 1.05 * 1.05);
    expect(() => GameMath.powInt(2, 0.5)).toThrow(RangeError);
  });
});
