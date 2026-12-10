import type { CosmeticCatalog } from "../../domain/cosmetic-types";
import type { BladeRenderSnapshot } from "../../gameplay/entities/blade-contracts";
import { drawProfileFrame, drawProfileName } from "../cosmetic-banner";
import { resolveCosmeticStyles, type CosmeticStyles } from "../cosmetic-styles";
import { createBladeRenderer } from "../entities/blade-renderer";
import { createParticleSystem } from "../particles";
import type { Rect } from "../ui-contracts";
import type { ScreenRenderContext } from "./contracts";
import type { ShardCardView, ShardPreviewView } from "./shard-contracts";

const PLATE = "#f0eee6";
const INK = "#171c1b";
const SCENE_WIDTH = 304;
const SCENE_HEIGHT = 144;
const SAMPLE_HIT = 0.37;
const SAMPLE_SWING = 0.38;
const SWING_SAMPLES = 14;
const HAND = { x: 99, y: 107 };

const stylesByCatalog = new WeakMap<CosmeticCatalog, Map<string, CosmeticStyles>>();

function previewStyles(card: ShardCardView, preview: ShardPreviewView, calm: boolean): CosmeticStyles {
  const loadout: Record<string, string> = card.id === null ? {} : { [card.slot]: card.id };
  if (card.slot === "title" && preview.equipped.banner) loadout.banner = preview.equipped.banner;
  if (card.slot === "banner" && preview.equipped.title) loadout.title = preview.equipped.title;
  const key = JSON.stringify([loadout, calm]);
  let styles = stylesByCatalog.get(preview.catalog);
  if (!styles) {
    styles = new Map();
    stylesByCatalog.set(preview.catalog, styles);
  }
  const cached = styles.get(key);
  if (cached) return cached;
  const resolved = resolveCosmeticStyles(preview.catalog, loadout, calm);
  styles.set(key, resolved);
  return resolved;
}

function paintIdentity(context: ScreenRenderContext, bounds: Rect, preview: ShardPreviewView, style: CosmeticStyles) {
  const { canvas } = context;
  const scale = Math.min((bounds.w - 20) / 290, (bounds.h - 10) / 100, 1.55);
  const width = Math.min(430, (bounds.w - 20) / scale);
  const banner = style.banner.worn ? style.banner : undefined;
  const title = style.title.worn ? style.title.text : undefined;
  canvas.translate(bounds.x + (bounds.w - width * scale) / 2, bounds.y + (bounds.h - 100 * scale) / 2);
  canvas.scale(scale, scale);
  drawProfileFrame(context, { x: 0, y: 0, w: width, h: 100 }, preview.signedIn, banner);
  drawProfileName(context, 106, 0, width - 122, preview.name, title);
}

function swingAngle(seconds: number, impact: boolean): number {
  const phase = Math.max(0, Math.min(1, seconds / (impact ? SAMPLE_HIT : SAMPLE_SWING)));
  return impact ? 0.88 - phase * 1.06 : -1.56 + phase * 1.7;
}

function swordPose(angle: number, isolated: boolean) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const hx = isolated ? 106 : HAND.x + dx * 24;
  const hy = isolated ? 88 : HAND.y + dy * 24;
  return { hx, hy, tx: hx + dx * 87, ty: hy + dy * 87 };
}

function previewBlade(slot: string, time: number): BladeRenderSnapshot {
  const isolated = slot === "blade";
  const impact = slot === "spark";
  const angle = isolated ? -0.39 : swingAngle(time, impact);
  const { hx, hy, tx, ty } = swordPose(angle, isolated);
  return {
    x: hx,
    y: hy,
    tipX: tx,
    tipY: ty,
    angle,
    state: "held",
    model: "sword",
    glowV: isolated ? 0.77 : 0,
    trail:
      slot === "trail"
        ? Array.from({ length: SWING_SAMPLES }, (_, index) =>
            swordPose(swingAngle(time - (SWING_SAMPLES - index) / 72, false), false),
          )
        : [],
    handPos: () => HAND,
    lastHand: () => HAND,
    finalFree: isolated,
    actionPoint: () => ({ x: tx, y: ty }),
    actionRange: () => Infinity,
    throwSizeMult: 1,
    tension: 0,
    chainPoints: [],
    reversals: [],
    riftChambers: 0,
    riftChamberCooldown: 0,
    hostile: false,
    stolenBy: null,
  };
}

function paintActors(canvas: CanvasRenderingContext2D, bounds: Rect, slot: string, scale: number, centerX: number) {
  if (slot === "blade") return;
  const width = bounds.w / scale;
  const left = centerX - width / 2;
  canvas.fillStyle = "#e1e1d4";
  canvas.fillRect(left, 131, width, 32);
  canvas.fillStyle = "#a8aa9a";
  canvas.fillRect(left, 131, width, 1);
  canvas.fillStyle = INK;
  canvas.fillRect(79, 97, 20, 34);
  canvas.fillStyle = "#6ca89e";
  canvas.fillRect(92, 104, 4, 3);
  if (slot === "spark") {
    const point = swordPose(swingAngle(SAMPLE_HIT, true), false);
    canvas.fillStyle = "#56504b";
    canvas.fillRect(point.tx, point.ty - 9, 18, 131 - point.ty + 9);
    canvas.fillStyle = "#e6d4b3";
    canvas.fillRect(point.tx + 3, point.ty - 2, 4, 3);
  }
}

function paintImpact(
  canvas: CanvasRenderingContext2D,
  preview: ShardPreviewView,
  style: CosmeticStyles,
  blade: BladeRenderSnapshot,
  elapsed: number,
  calm: boolean,
) {
  if (elapsed < 0 || elapsed > 0.34) return;
  let seed = 23;
  const sparks = createParticleSystem({
    effects: preview.effects,
    looks: { of: () => style },
    lowGraphics: () => preview.lowGraphics,
    reducedMotion: () => calm,
    random: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    },
  });
  sparks.burst(blade.tipX, blade.tipY, 0.18, -0.98, preview.sparkCount, "#9b5645", { kind: "blade-hit", by: blade });
  const step = 1 / 120;
  for (let sinceHit = 0; sinceHit < elapsed; sinceHit += step) sparks.update(Math.min(step, elapsed - sinceHit));
  sparks.draw(canvas);
}

/** Draw the Shop camera's repeatable pose with the same renderer, style and particle rules as a run. */
function paintCombat(
  context: ScreenRenderContext,
  bounds: Rect,
  slot: string,
  preview: ShardPreviewView,
  style: CosmeticStyles,
  animated: boolean,
) {
  const { canvas } = context;
  const time =
    animated && !context.reducedMotion
      ? Math.min(context.enterSeconds, preview.elapsed) % 1.28
      : slot === "spark"
        ? SAMPLE_HIT + (context.reducedMotion ? 0.12 : 0.075)
        : 0.35;
  const inspectImpact = slot === "spark" && animated;
  const impactThumbnail = slot === "spark" && !animated;
  const viewportHeight = slot === "blade" ? 88 : impactThumbnail ? 88 : inspectImpact ? 104 : 152;
  const viewportWidth = impactThumbnail ? 135 : inspectImpact ? 231 : SCENE_WIDTH;
  const scale = Math.min(bounds.w / viewportWidth, bounds.h / viewportHeight);
  const centerX = impactThumbnail ? 198 : inspectImpact ? 171 : SCENE_WIDTH / 2;
  const centerY = slot === "spark" ? 84 : slot === "trail" ? 65 : SCENE_HEIGHT / 2;
  canvas.translate(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2);
  canvas.scale(scale, scale);
  canvas.translate(-centerX, -centerY);
  paintActors(canvas, bounds, slot, scale, centerX);
  const blade = previewBlade(slot, time);
  createBladeRenderer({
    clock: { sim: time },
    policy: preview.blade,
    graphics: { low: preview.lowGraphics },
    theme: { dark: false, ink: INK, rim: PLATE },
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    len: Math.hypot,
    lerp: (from, to, factor) => from + (to - from) * factor,
    looks: { defaults: style, of: () => style },
  }).draw(canvas, blade, { x: 89, y: 113, vx: 0, vy: 0, facing: 1 });
  if (slot === "spark") paintImpact(canvas, preview, style, blade, time - SAMPLE_HIT, context.reducedMotion);
}

/** One light surface, with a gameplay sample or the actual profile header inside it. */
export function drawCosmeticPreview(
  context: ScreenRenderContext,
  card: ShardCardView,
  bounds: Rect,
  preview: ShardPreviewView | undefined,
  animated = false,
): void {
  const { canvas } = context;
  const { x, y, w, h } = bounds;
  canvas.save();
  canvas.beginPath();
  canvas.rect(x, y, w, h);
  canvas.clip();
  canvas.fillStyle = PLATE;
  canvas.fillRect(x, y, w, h);
  canvas.strokeStyle = "#d5d5c9";
  canvas.lineWidth = 1;
  canvas.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (preview) {
    const style = previewStyles(card, preview, context.reducedMotion || preview.lowGraphics);
    if (card.slot === "title" || card.slot === "banner") paintIdentity(context, bounds, preview, style);
    else if (card.slot === "blade" || card.slot === "trail" || card.slot === "spark")
      paintCombat(context, bounds, card.slot, preview, style, animated);
  }
  canvas.restore();
}
