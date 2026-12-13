/**
 * A worn banner drawn as a band: one colour (flat), two halves (split) or alternating stripes (stripe).
 * Every card that shows a player's banner draws it through this routine, so a leaderboard row or a replay
 * card later looks the same as the profile card. A band is never drawn under text: banner colours are not
 * checked for readability.
 */
import type { BannerStyle } from "./cosmetic-styles";
import type { ScreenRenderContext } from "./screens/contracts";
import type { Rect } from "./ui-contracts";

/** The parts of a banner style a band needs. */
export type BannerBand = Pick<BannerStyle, "colors" | "pattern">;

export const PROFILE_HUE = "#b06cff";
export const IDENTITY_LINES = Object.freeze({
  plain: Object.freeze({ name: 42, cloud: 66, badges: 90 }),
  titled: Object.freeze({ name: 40, title: 58, cloud: 72, badges: 94 }),
});

/** How many stripes a band of the stripe pattern is cut into. */
const STRIPES = 12;

export function drawBannerBand(
  canvas: CanvasRenderingContext2D,
  band: BannerBand,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const [first, second = first] = band.colors;
  if (first === undefined || second === undefined) return;
  const parts = band.pattern === "flat" ? 1 : band.pattern === "split" ? 2 : STRIPES;
  for (let index = 0; index < parts; index += 1) {
    canvas.fillStyle = index % 2 === 0 ? first : second;
    const left = x + (index * w) / parts;
    canvas.fillRect(left, y, x + ((index + 1) * w) / parts - left, h);
  }
}

export function drawProfileFrame(
  context: ScreenRenderContext,
  { x, y, w, h }: Rect,
  signedIn: boolean,
  banner?: BannerBand,
): void {
  const { canvas, ui } = context;
  canvas.globalAlpha = 0.05;
  canvas.fillStyle = ui.ink;
  canvas.fillRect(x, y, w, h);
  canvas.globalAlpha = 1;
  if (banner) drawBannerBand(canvas, banner, x, y, w, 8);
  ui.spine(canvas, x, y, h, banner?.colors[1] ?? (signedIn ? PROFILE_HUE : ui.t.color.muted));
  ui.avatar(canvas, x + 16, y + 14, 72);
  canvas.beginPath();
  canvas.arc(x + 84, y + 22, 6, 0, Math.PI * 2);
  canvas.fillStyle = signedIn ? PROFILE_HUE : "#8a93a6";
  canvas.fill();
  canvas.strokeStyle = ui.ink;
  canvas.lineWidth = 1.5;
  canvas.stroke();
}

export function drawProfileName(
  context: ScreenRenderContext,
  x: number,
  y: number,
  width: number,
  name: string,
  title?: string,
): void {
  const { canvas, ui } = context;
  const fitted = ui.fitText(canvas, name.toUpperCase(), width, {
    size: ui.t.type.h2,
    floor: ui.t.type.lead,
    bold: true,
  });
  const baseline = title === undefined ? IDENTITY_LINES.plain.name : IDENTITY_LINES.titled.name;
  ui.displayText(canvas, fitted.lines[0] ?? name, x, y + baseline, fitted.size);
  if (title !== undefined)
    ui.textBox(canvas, title, x, y + IDENTITY_LINES.titled.title, width, {
      size: ui.t.type.micro,
      color: ui.readable(PROFILE_HUE),
      bold: true,
      maxLines: 1,
    });
}
