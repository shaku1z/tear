import { drawBannerBand } from "../cosmetic-banner";
import type { ScreenRenderContext } from "./contracts";
import type { ShardCardView } from "./shard-contracts";

/** Isolated catalogue illustrations, never a live simulation or gameplay particle emitter. */
function blade(canvas: CanvasRenderingContext2D, glow: string, angle: number): void {
  canvas.save();
  canvas.rotate(angle);
  canvas.fillStyle = "#25323d";
  canvas.strokeStyle = glow;
  canvas.lineWidth = 2;
  canvas.beginPath();
  canvas.moveTo(-5, 14);
  canvas.lineTo(-5, -29);
  canvas.lineTo(0, -41);
  canvas.lineTo(5, -29);
  canvas.lineTo(5, 14);
  canvas.closePath();
  canvas.fill();
  canvas.stroke();
  canvas.fillStyle = "#c5cbd2";
  canvas.fillRect(-11, 14, 22, 4);
  canvas.fillRect(-3, 18, 6, 12);
  canvas.restore();
}

function ribbon(
  canvas: CanvasRenderingContext2D,
  colors: readonly string[],
  scale: number,
  hold: boolean,
  angle: number,
) {
  const radius = 41;
  const segments = 16;
  for (let i = 0; i < segments; i++) {
    const fraction = i / segments;
    const start = angle - Math.PI * 0.95 + fraction * Math.PI * 0.95;
    const end = start + (Math.PI * 0.95) / segments + 0.01;
    canvas.globalAlpha = hold ? 0.72 : 0.12 + fraction * 0.75;
    canvas.strokeStyle = colors[i % colors.length] ?? "#13c4d6";
    canvas.lineWidth = (5 + fraction * 8) * scale;
    canvas.beginPath();
    canvas.arc(0, 0, radius, start, end);
    canvas.stroke();
  }
  canvas.globalAlpha = 1;
  blade(canvas, colors[0] ?? "#13c4d6", angle + Math.PI / 2);
}

function burst(canvas: CanvasRenderingContext2D, colors: readonly string[], countScale: number, phase: number): void {
  const count = Math.round(12 * countScale);
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count;
    const inner = 7 + 13 * phase;
    const outer = inner + 10 + (i % 4) * 3;
    canvas.strokeStyle = colors[i % colors.length] ?? "#13c4d6";
    canvas.globalAlpha = 0.95 - phase * 0.4;
    canvas.lineWidth = i % 3 === 0 ? 2.2 : 1.2;
    canvas.beginPath();
    canvas.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    canvas.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    canvas.stroke();
  }
  canvas.globalAlpha = 1;
}

/** Draw only catalogue-owned parameters. Animation is opt-in for the selected preview and calm when requested. */
export function drawCosmeticPreview(
  context: ScreenRenderContext,
  card: ShardCardView,
  bounds: Readonly<{ x: number; y: number; w: number; h: number }>,
  animated = false,
): void {
  const { canvas, ui } = context;
  const { x, y, w, h } = bounds;
  const colors = card.swatch.colors;
  const look = card.look ?? {};
  const number = (key: string, fallback: number): number => {
    const value = look[key];
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  };
  const phase = animated && !context.reducedMotion ? (context.time % 1.4) / 1.4 : 0.5;
  const angle = -0.5 + phase * 1.9;
  canvas.save();
  canvas.beginPath();
  canvas.rect(x, y, w, h);
  canvas.clip();
  canvas.fillStyle = ui.t.color.rail;
  canvas.fillRect(x, y, w, h);
  if (card.family === "text") {
    ui.textBox(canvas, card.swatch.text ?? card.label, x + w / 2, y + h / 2 + 5, w - 16, {
      size: ui.t.type.lead,
      floor: ui.t.type.micro,
      align: "center",
      color: ui.t.color.railInk,
      bold: true,
      maxLines: 1,
    });
  } else if (card.family === "banner") {
    const pattern = look.pattern === "split" || look.pattern === "stripe" ? look.pattern : "flat";
    drawBannerBand(canvas, { colors, pattern }, x + 12, y + h * 0.24, w - 24, Math.max(4, h * 0.13));
    ui.tag(canvas, "PLAYER", x + w / 2, y + h * 0.73, ui.t.color.railInk, "center", ui.t.type.caption);
  } else {
    const scale = Math.min(w / 125, h / 105);
    canvas.translate(x + w / 2, y + h / 2);
    canvas.scale(scale, scale);
    if (card.family === "tint") {
      blade(canvas, typeof look.glow === "string" ? look.glow : (colors[0] ?? ui.t.color.accent), 0.65);
    } else if (card.family === "ribbon") {
      ribbon(canvas, colors, number("widthScale", 1), look.fade === "hold", angle);
    } else if (card.family === "burst") {
      burst(canvas, colors, number("countScale", 1), phase);
    } else {
      colors.forEach((color, i) => {
        canvas.fillStyle = color;
        canvas.fillRect(-48 + (i * 96) / colors.length, -12, 96 / colors.length, 24);
      });
    }
  }
  canvas.restore();
}
