// Pure deterministic math and geometry shared by simulation systems.

/*
 * The game's inexact math, the same in every browser. `Math.sin`, `cos`, `atan2` and `exp` may round
 * differently from one engine to another, and they do: Chrome's differs from Node's and Firefox's
 * on a few percent of inputs. These are ports of fdlibm 5.3 (Sun Microsystems; "Permission to use,
 * copy, modify, and distribute this software is freely granted, provided that this notice is
 * preserved"), the library Node's V8 and Firefox's SpiderMonkey use, so they give Node's results bit for
 * bit. They use only IEEE double operations, which every engine rounds alike. `hypot` is V8's
 * compensated sum and `powInt` multiplies by squaring, for the same reason. The lint rule
 * `tear/exact-math` refuses the inexact `Math` functions and `**` in game rules.
 */
const bits = new DataView(new ArrayBuffer(8));
function highWord(value: number): number {
  bits.setFloat64(0, value);
  return bits.getInt32(0);
}
function lowWord(value: number): number {
  bits.setFloat64(0, value);
  return bits.getInt32(4);
}
function withHighWord(value: number, high: number): number {
  bits.setFloat64(0, value);
  bits.setInt32(0, high);
  return bits.getFloat64(0);
}

const S1 = -1.66666666666666324348e-1;
const S2 = 8.33333333332248946124e-3;
const S3 = -1.98412698298579493134e-4;
const S4 = 2.75573137070700676789e-6;
const S5 = -2.50507602534068634195e-8;
const S6 = 1.58969099521155010221e-10;
/** sin(x + y) on [-π/4, π/4], `y` the tail of `x`; `hasTail` false when `y` is zero. */
function kernelSin(x: number, y: number, hasTail: boolean): number {
  if ((highWord(x) & 0x7fffffff) < 0x3e400000 && Math.trunc(x) === 0) return x;
  const z = x * x;
  const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return hasTail ? x - (z * (0.5 * y - v * r) - y - v * S1) : x + v * (S1 + z * r);
}

const C1 = 4.16666666666666019037e-2;
const C2 = -1.38888888888741095749e-3;
const C3 = 2.48015872894767294178e-5;
const C4 = -2.75573143513906633035e-7;
const C5 = 2.0875723212981748279e-9;
const C6 = -1.13596475577881948265e-11;
/** cos(x + y) on [-π/4, π/4]. */
function kernelCos(x: number, y: number): number {
  const ix = highWord(x) & 0x7fffffff;
  if (ix < 0x3e400000 && Math.trunc(x) === 0) return 1;
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
  const qx = ix > 0x3fe90000 ? 0.28125 : withHighWord(0, ix - 0x00200000);
  return 1 - qx - (0.5 * z - qx - (z * r - x * y));
}

/** The high words of n·π/2 for n from 1 to 32, where the first subtraction can cancel. */
const NEAR_MULTIPLE = [
  0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb, 0x402c463a,
  0x402f6a7a, 0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb, 0x403ab41b, 0x403c463a,
  0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c, 0x4043a28c, 0x40446b9c, 0x404534ac,
  0x4045fdbb, 0x4046c6cb, 0x40478fdb, 0x404858eb, 0x404921fb,
];
const INV_PIO2 = 6.36619772367581382433e-1;
const PIO2_1 = 1.57079632673412561417;
const PIO2_1T = 6.07710050650619224932e-11;
const PIO2_2 = 6.0771005063039659766e-11;
const PIO2_2T = 2.02226624879595063154e-21;
const PIO2_3 = 2.0222662487111664558e-21;
const PIO2_3T = 8.47842766036889956997e-32;
/** x − n·π/2 as head and tail; returns n. */
interface Reduced {
  head: number;
  tail: number;
}
const reduced: Reduced = { head: 0, tail: 0 };

function reduceNearQuarter(x: number, positive: boolean, exactQuarter: boolean): number {
  const sign = positive ? 1 : -1;
  let z = x - sign * PIO2_1;
  const t = exactQuarter ? PIO2_2T : PIO2_1T;
  if (exactQuarter) z -= sign * PIO2_2;
  reduced.head = z - sign * t;
  reduced.tail = z - reduced.head - sign * t;
  return sign;
}

/**
 * fdlibm's medium reduction (three-part Cody-Waite), for |x| up to 2^19·π/2 (about 823,550 radians).
 */
function reduceMedium(x: number, hx: number, ix: number): number {
  const t = Math.abs(x);
  const n = Math.trunc(t * INV_PIO2 + 0.5);
  let r = t - n * PIO2_1;
  let w = n * PIO2_1T;
  reduced.head = r - w;
  if (n >= 32 || ix === NEAR_MULTIPLE[n - 1]) {
    const exponent = ix >> 20;
    if (exponent - ((highWord(reduced.head) >> 20) & 0x7ff) > 16) {
      let before = r;
      w = n * PIO2_2;
      r = before - w;
      w = n * PIO2_2T - (before - r - w);
      reduced.head = r - w;
      if (exponent - ((highWord(reduced.head) >> 20) & 0x7ff) > 49) {
        before = r;
        w = n * PIO2_3;
        r = before - w;
        w = n * PIO2_3T - (before - r - w);
        reduced.head = r - w;
      }
    }
  }
  reduced.tail = r - reduced.head - w;
  if (hx >= 0) return n;
  reduced.head = -reduced.head;
  reduced.tail = -reduced.tail;
  return -n;
}

function reduce(x: number): number {
  const hx = highWord(x);
  const ix = hx & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    reduced.head = x;
    reduced.tail = 0;
    return 0;
  }
  if (ix < 0x4002d97c) return reduceNearQuarter(x, hx > 0, ix === 0x3ff921fb);
  if (ix <= 0x413921fb) return reduceMedium(x, hx, ix);
  // Past that, fdlibm reduces with π to over a thousand bits. This takes the exact remainder by the double
  // 2·Math.PI first (`%` is exact in every engine): deterministic and bounded, though no longer equal to
  // fdlibm. No game value comes near it.
  return reduce(x % (2 * Math.PI));
}

function sin(x: number): number {
  const ix = highWord(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kernelSin(x, 0, false);
  if (ix >= 0x7ff00000) return x - x;
  const quadrant = reduce(x) & 3;
  const { head, tail } = reduced;
  if (quadrant === 0) return kernelSin(head, tail, true);
  if (quadrant === 1) return kernelCos(head, tail);
  return quadrant === 2 ? -kernelSin(head, tail, true) : -kernelCos(head, tail);
}

function cos(x: number): number {
  const ix = highWord(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kernelCos(x, 0);
  if (ix >= 0x7ff00000) return x - x;
  const quadrant = reduce(x) & 3;
  const { head, tail } = reduced;
  if (quadrant === 0) return kernelCos(head, tail);
  if (quadrant === 1) return -kernelSin(head, tail, true);
  return quadrant === 2 ? -kernelCos(head, tail) : kernelSin(head, tail, true);
}

const ATAN_HI = [
  4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.5707963267948966,
] as const;
const ATAN_LO = [
  2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.123233995736766e-17,
] as const;
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.1111110405462356e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.6531572744216916e-2, 1.62858201153657823623e-2,
] as const;
/** atan(x) for finite |x| < 2^66 after the caller's special cases. */
function atan(input: number): number {
  const hx = highWord(input);
  const ix = hx & 0x7fffffff;
  if (ix >= 0x44100000) {
    if (Number.isNaN(input)) return input + input;
    return hx > 0 ? ATAN_HI[3] + ATAN_LO[3] : -ATAN_HI[3] - ATAN_LO[3];
  }
  let x = input;
  let id = -1;
  if (ix < 0x3fdc0000) {
    if (ix < 0x3e400000) return x;
  } else {
    x = Math.abs(x);
    if (ix < 0x3fe60000) [id, x] = [0, (2 * x - 1) / (2 + x)];
    else if (ix < 0x3ff30000) [id, x] = [1, (x - 1) / (x + 1)];
    else if (ix < 0x40038000) [id, x] = [2, (x - 1.5) / (1 + 1.5 * x)];
    else [id, x] = [3, -1 / x];
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const result = (ATAN_HI[id] ?? NaN) - (x * (s1 + s2) - (ATAN_LO[id] ?? NaN) - x);
  return hx < 0 ? -result : result;
}

const PI_O_4 = 7.85398163397448279e-1;
const PI_O_2 = 1.570796326794896558;
const PI = 3.141592653589793116;
const PI_LO = 1.2246467991473532e-16;
const TINY = 1e-300;
/** By quadrant (sign of y, then sign of x): the angle when both are infinite, and when only x is. */
const BOTH_INFINITE = [PI_O_4 + TINY, -PI_O_4 - TINY, 3 * PI_O_4 + TINY, -3 * PI_O_4 - TINY];
const X_INFINITE = [0, -0, PI + TINY, -PI - TINY];
const Y_ZERO_LEFT = [PI + TINY, -PI - TINY];

function atan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return x + y;
  const hx = highWord(x);
  const ix = hx & 0x7fffffff;
  const lx = lowWord(x);
  const hy = highWord(y);
  const iy = hy & 0x7fffffff;
  if (((hx - 0x3ff00000) | lx) === 0) return atan(y);
  let quadrant = ((hy >> 31) & 1) | ((hx >> 30) & 2);
  if ((iy | lowWord(y)) === 0) return quadrant < 2 ? y : (Y_ZERO_LEFT[quadrant - 2] ?? NaN);
  if ((ix | lx) === 0) return hy < 0 ? -PI_O_2 - TINY : PI_O_2 + TINY;
  if (ix === 0x7ff00000) return (iy === 0x7ff00000 ? BOTH_INFINITE : X_INFINITE)[quadrant] ?? NaN;
  if (iy === 0x7ff00000) return hy < 0 ? -PI_O_2 - TINY : PI_O_2 + TINY;
  const k = (iy - ix) >> 20;
  let z: number;
  if (k > 60) {
    z = PI_O_2 + 0.5 * PI_LO;
    quadrant &= 1;
  } else z = hx < 0 && k < -60 ? 0 : atan(Math.abs(y / x));
  if (quadrant === 0) return z;
  if (quadrant === 1) return -z;
  return quadrant === 2 ? PI - (z - PI_LO) : z - PI_LO - PI;
}

const LN2_HI = 6.9314718036912381649e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.442695040888963387;
const P1 = 1.66666666666666019037e-1;
const P2 = -2.77777777770155933842e-3;
const P3 = 6.61375632143793436117e-5;
const P4 = -1.6533902205465251539e-6;
const P5 = 4.13813679705723846039e-8;
const TWO_M1000 = 9.3326361850321887899e-302;

function exp(input: number): number {
  const hx = highWord(input);
  const negative = hx < 0;
  const ix = hx & 0x7fffffff;
  if (ix >= 0x40862e42) {
    if (ix >= 0x7ff00000) return Number.isNaN(input) ? input + input : negative ? 0 : input;
    if (input > 7.09782712893383973096e2) return Infinity;
    if (input < -7.4513321910194110842e2) return 0;
  }
  let x = input;
  let high = 0;
  let low = 0;
  let k = 0;
  if (ix > 0x3fd62e42) {
    if (ix < 0x3ff0a2b2) {
      // V8's one change to fdlibm here: exactly 1 gives Math.E, where the formula is off in the last bit.
      if (x === 1) return Math.E;
      k = negative ? -1 : 1;
      high = x - k * LN2_HI;
      low = k * LN2_LO;
    } else {
      k = Math.trunc(INV_LN2 * x + (negative ? -0.5 : 0.5));
      high = x - k * LN2_HI;
      low = k * LN2_LO;
    }
    x = high - low;
  } else if (ix < 0x3e300000) return 1 + x;
  const t = x * x;
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - (low - (x * c) / (2 - c) - high);
  if (k >= -1021) return withHighWord(y, highWord(y) + (k << 20));
  return withHighWord(y, highWord(y) + ((k + 1000) << 20)) * TWO_M1000;
}

/** V8's algorithm: scaled by the largest value, summed with compensation. Only exact IEEE operations. */
function hypot(...values: readonly number[]): number {
  let max = 0;
  let notANumber = false;
  for (const value of values) {
    if (Number.isNaN(value)) notANumber = true;
    else if (Math.abs(value) > max) max = Math.abs(value);
  }
  if (max === Infinity) return Infinity;
  if (notANumber) return NaN;
  if (max === 0) return 0;
  let sum = 0;
  let compensation = 0;
  for (const value of values) {
    const scaled = Math.abs(value) / max;
    const summand = scaled * scaled - compensation;
    const preliminary = sum + summand;
    compensation = preliminary - sum - summand;
    sum = preliminary;
  }
  return Math.sqrt(sum) * max;
}

/** base^exponent for a whole exponent, by squaring: multiplications only, in a fixed order. */
function powInt(base: number, exponent: number): number {
  if (!Number.isInteger(exponent)) throw new RangeError(`powInt needs a whole exponent, not ${String(exponent)}`);
  let result = 1;
  let factor = base;
  for (let remaining = Math.abs(exponent); remaining > 0; remaining = Math.floor(remaining / 2)) {
    if (remaining % 2 === 1) result *= factor;
    factor *= factor;
  }
  return exponent < 0 ? 1 / result : result;
}

/** The game's inexact math functions, identical in every engine. */
export const GameMath = Object.freeze({ sin, cos, atan2, exp, hypot, powInt });

export interface SegmentPointDistance {
  readonly dist: number;
  readonly px: number;
  readonly py: number;
}

export function clamp(value: number, minimum: number, maximum: number): number {
  return value < minimum ? minimum : value > maximum ? maximum : value;
}

export function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

export function len(x: number, y: number): number {
  return hypot(x, y);
}

export function lerpAngle(start: number, end: number, amount: number): number {
  let delta = end - start;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return start + delta * amount;
}

export function segPointDist(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): SegmentPointDistance {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const amount = clamp(lengthSquared === 0 ? 0 : ((cx - ax) * dx + (cy - ay) * dy) / lengthSquared, 0, 1);
  const px = ax + dx * amount;
  const py = ay + dy * amount;
  return Object.freeze({ dist: len(cx - px, cy - py), px, py });
}

export function segCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  return segPointDist(ax, ay, bx, by, cx, cy).dist <= radius;
}

export function segSegmentDist(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) > 1e-8) {
    const qx = cx - ax;
    const qy = cy - ay;
    const amount = (qx * sy - qy * sx) / denominator;
    const otherAmount = (qx * ry - qy * rx) / denominator;
    if (amount >= 0 && amount <= 1 && otherAmount >= 0 && otherAmount <= 1) return 0;
  }
  return Math.min(
    segPointDist(ax, ay, bx, by, cx, cy).dist,
    segPointDist(ax, ay, bx, by, dx, dy).dist,
    segPointDist(cx, cy, dx, dy, ax, ay).dist,
    segPointDist(cx, cy, dx, dy, bx, by).dist,
  );
}

/** A box by its centre and half sizes. */
export interface CentredBox {
  readonly x: number;
  readonly y: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Whether two centred boxes overlap, the first grown by `padding` on every side. The live and the
 * detached combat hosts both test contact through this one function, so a replay touches what play touched.
 */
export function boxesOverlap(a: CentredBox, b: CentredBox, padding = 0): boolean {
  return aabbOverlap(a.x, a.y, a.hw + padding, a.hh + padding, b.x, b.y, b.hw, b.hh);
}

export function aabbOverlap(
  ax: number,
  ay: number,
  halfWidthA: number,
  halfHeightA: number,
  bx: number,
  by: number,
  halfWidthB: number,
  halfHeightB: number,
): boolean {
  return Math.abs(ax - bx) < halfWidthA + halfWidthB && Math.abs(ay - by) < halfHeightA + halfHeightB;
}
