export function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function easeOut(value: number): number {
  const amount = clamp(value);
  return 1 - (1 - amount) * (1 - amount);
}

export function blendHex(left: string, right: string, amount: number): string {
  const a = Number.parseInt(left.slice(1), 16),
    b = Number.parseInt(right.slice(1), 16);
  const mix = clamp(amount);
  const red = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * mix);
  const green = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * mix);
  const blue = Math.round((a & 255) + ((b & 255) - (a & 255)) * mix);
  return `#${((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1)}`;
}

/** Traces a rectangle with rounded corners as the current path (fill or stroke it after). */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
