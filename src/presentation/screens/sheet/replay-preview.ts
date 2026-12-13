import type { ScreenRenderContext } from "../contracts";
import { COVER_PLATE, say } from "./style";
import { channels, halo, phaseOf } from "./juice";

export interface PreviewRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PreviewOptions {
  /** The run's id: it seeds the horizon and the blade's sweep, so each run has its own preview. */
  readonly id: string;
  /** The run's colour (its difficulty or board), washing the sky. */
  readonly color: string;
  /** 0 at rest, 1 under the pointer: the horizon speeds up, the play mark swells, the scrub bar fills. */
  readonly lift: number;
  readonly playable: boolean;
  /** "WAVE 27" chip at top left; left out in a mini preview. */
  readonly wave?: string | undefined;
  /** The run's length, shown as a video's duration badge. */
  readonly time?: string | undefined;
}

const TAU = Math.PI * 2;

/** How long each preview has played: it advances only under the pointer or focus, so at rest a preview is a still. */
const played = new Map<string, number>();
function playedFor(context: ScreenRenderContext, id: string, lift: number): number {
  const before = played.get(id) ?? 0;
  if (context.reducedMotion || lift <= 0.01) return before;
  if (played.size > 400 && !played.has(id)) played.clear();
  const now = before + context.deltaSeconds * lift;
  played.set(id, now);
  return now;
}

/** The height of a ridge at `u` (0..1 across the preview), a sum of waves seeded by the run. */
function ridge(u: number, seed: number, scale: number): number {
  return (
    Math.sin(u * TAU * 1.3 + seed) * 0.5 +
    Math.sin(u * TAU * 2.7 + seed * 1.7) * 0.3 +
    Math.sin(u * TAU * 5.1 + seed * 2.3) * 0.2 * scale
  );
}

/**
 * A replay's preview: the run as a small moving scene rather than a blank plate. A sky in the run's colour over two
 * ridges that drift past (faster under the pointer), sparks rising, a blade streak that sweeps across every few
 * seconds, a play mark in a lit circle, the wave as a chip, the run's length as a duration badge and a scrub bar
 * that fills while the pointer rests on it. Published replays carry no captured frame (`src/replay/share.ts`
 * publishes `thumb: null`), so the preview is drawn from what each run does carry: its id, colour, wave and time.
 * At rest a preview is a still frame (the blade caught mid-swing); it plays only while the pointer or focus is on it,
 * and never under reduced motion. Square-cornered, like a frame of film. A run with no replay is dimmed and says so.
 */
export function drawReplayPreview(context: ScreenRenderContext, rect: PreviewRect, o: PreviewOptions): void {
  const { canvas } = context,
    { x, y, w, h } = rect,
    mini = h < 70,
    phase = phaseOf(o.id),
    // Spread over many radians, so two runs get unlike horizons.
    seed = phase * 977,
    rgb = channels(o.color, "50, 142, 145"),
    t = playedFor(context, o.id, o.lift),
    drift = t * 0.11;
  canvas.save();
  canvas.beginPath();
  canvas.rect(x, y, w, h);
  canvas.clip();
  // Sky.
  const sky = canvas.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, COVER_PLATE);
  sky.addColorStop(1, `rgba(${rgb}, 1)`);
  canvas.fillStyle = sky;
  canvas.fillRect(x, y, w, h);
  // A low sun behind the ridges, breathing.
  halo(
    canvas,
    x + w * (0.3 + phase * 0.4),
    y + h * 0.62,
    h * 0.7,
    "255, 236, 200",
    0.18 + Math.sin(t * 0.8) * 0.03 * o.lift,
  );
  // Two ridges, the far one paler and slower.
  const step = mini ? 8 : 6;
  [
    { base: 0.6 + phase * 0.06, amp: 0.1 + phase * 0.06, speed: 0.5, fill: `rgba(${rgb}, 0.55)`, scale: 0.6 },
    { base: 0.78, amp: 0.1, speed: 1, fill: "rgba(12, 16, 22, 0.72)", scale: 1 },
  ].forEach((layer, index) => {
    canvas.beginPath();
    canvas.moveTo(x, y + h);
    for (let px = 0; px <= w + step; px += step) {
      const u = px / w + drift * layer.speed;
      canvas.lineTo(x + px, y + h * (layer.base - layer.amp * ridge(u, seed + index * 3.1, layer.scale)));
    }
    canvas.lineTo(x + w, y + h);
    canvas.closePath();
    canvas.fillStyle = layer.fill;
    canvas.fill();
  });
  if (!mini) {
    // Sparks rising off the ridge.
    canvas.fillStyle = "rgba(255, 255, 255, 0.8)";
    for (let i = 0; i < 7; i += 1) {
      const life = (t * 0.22 + i / 7 + phase) % 1,
        sx = x + w * ((i * 0.137 + phase * 0.31 + Math.sin(life * 4 + i) * 0.02) % 1),
        sy = y + h * (0.82 - life * 0.7);
      canvas.globalAlpha = Math.sin(life * Math.PI) * 0.7;
      canvas.fillRect(sx, sy, 2, 2);
    }
    canvas.globalAlpha = 1;
    // The blade: an arc that sweeps across every few seconds and fades.
    // At rest the frame holds the blade mid-swing; playing, it sweeps every few seconds.
    const cycle = o.lift > 0.02 ? (t / 2.6 + phase) % 1 : 0.14;
    if (cycle < 0.28) {
      const k = cycle / 0.28,
        cx = x + w * (0.2 + phase * 0.6),
        cy = y + h * 0.55,
        r = h * 0.42,
        start = -2.4 + k * 2.2;
      canvas.lineCap = "round";
      canvas.strokeStyle = `rgba(255, 255, 255, ${String(0.85 * Math.sin(k * Math.PI))})`;
      canvas.lineWidth = 3;
      canvas.beginPath();
      canvas.arc(cx, cy, r, start, start + 1.1);
      canvas.stroke();
      canvas.strokeStyle = `rgba(${rgb}, ${String(0.6 * Math.sin(k * Math.PI))})`;
      canvas.lineWidth = 9;
      canvas.beginPath();
      canvas.arc(cx, cy, r, start + 0.2, start + 1.0);
      canvas.stroke();
    }
  }
  // Vignette, so the marks read.
  const vignette = canvas.createLinearGradient(x, y, x, y + h);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0.28)");
  vignette.addColorStop(0.4, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.42)");
  canvas.fillStyle = vignette;
  canvas.fillRect(x, y, w, h);
  if (!o.playable) {
    canvas.fillStyle = "rgba(20, 22, 28, 0.55)";
    canvas.fillRect(x, y, w, h);
    if (!mini)
      say(context, "NO REPLAY", x + w / 2, y + h / 2 + 5, {
        size: 12,
        weight: 700,
        color: "#ffffff",
        align: "center",
        track: 2,
        alpha: 0.7,
      });
    canvas.restore();
    return;
  }
  // The play mark: a lit circle that swells under the pointer.
  const cx = x + w / 2,
    cy = y + h / 2,
    radius = (mini ? 13 : 26) * (1 + o.lift * 0.18) + Math.sin(t * 2.2 + seed) * o.lift * (mini ? 0.4 : 1);
  halo(canvas, cx, cy, radius * 2.2, "255, 255, 255", 0.16 + o.lift * 0.22);
  canvas.beginPath();
  canvas.arc(cx, cy, radius, 0, TAU);
  canvas.fillStyle = `rgba(255, 255, 255, ${String(0.82 + o.lift * 0.16)})`;
  canvas.fill();
  canvas.beginPath();
  const s = radius * 0.42;
  canvas.moveTo(cx - s * 0.7, cy - s);
  canvas.lineTo(cx + s, cy);
  canvas.lineTo(cx - s * 0.7, cy + s);
  canvas.closePath();
  canvas.fillStyle = COVER_PLATE;
  canvas.fill();
  if (!mini && o.wave)
    say(context, o.wave, x + 12, y + 22, { size: 11, weight: 700, color: "#ffffff", track: 1.5, alpha: 0.9 });
  if (o.time) {
    const size = mini ? 9 : 11,
      label = o.time,
      bw = label.length * size * 0.62 + (mini ? 8 : 14),
      bh = mini ? 14 : 20,
      bx = x + w - bw - (mini ? 4 : 8),
      by = y + h - bh - (mini ? 4 : 10);
    canvas.beginPath();
    canvas.rect(bx, by, bw, bh);
    canvas.fillStyle = "rgba(0, 0, 0, 0.62)";
    canvas.fill();
    say(context, label, bx + bw / 2, by + bh - (mini ? 4 : 6), {
      size,
      weight: 700,
      color: "#ffffff",
      align: "center",
    });
  }
  if (!mini) {
    // The scrub bar, filling while the pointer rests.
    canvas.fillStyle = "rgba(255, 255, 255, 0.22)";
    canvas.fillRect(x, y + h - 3, w, 3);
    canvas.fillStyle = o.color;
    canvas.fillRect(x, y + h - 3, w * o.lift, 3);
  }
  canvas.restore();
}
