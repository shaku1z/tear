import { createSceneCanvas, releaseSceneBitmap } from "./scenes/scene-bitmap";
import type { SceneBitmap } from "./scenes/scene-renderer";

/** The context a layer is painted with: the screen's 2D context or an offscreen one. */
export type LayerContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface LayerBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LayerCache {
  /**
   * Copies the layer `key` names into `box`, painting it first if it is not held. `paint` draws in
   * CSS pixels with (0, 0) at the box's top left; `pad` is room around the box for a shadow or
   * glow. The key must name everything the paint depends on except the box size, its place within
   * a device pixel and the pixel scale, which the cache adds itself.
   *
   * By default the layer is painted already shifted by the box's place within a device pixel and
   * copied onto whole pixels, so it lands exactly as painting it straight onto the screen would.
   * `glide: true` skips that for a layer that moves on every frame and has nothing sharp in it (the
   * sheet's blurred painting): it is painted once and copied at its exact place.
   */
  draw(
    target: CanvasRenderingContext2D,
    key: string,
    box: LayerBox,
    pixelScale: number,
    paint: (layer: LayerContext, w: number, h: number) => void,
    pad?: number,
    glide?: boolean,
  ): void;
  /** Gives back every held layer's pixel memory (a screen closing). */
  clear(): void;
}

/** A layer needs an offscreen canvas or a document to make one in. */
const canMakeLayers = (): boolean => typeof OffscreenCanvas === "function" || typeof document !== "undefined";

/** Every cache made, so leaving the screens that paint them can give their memory back at once. */
const every = new Set<LayerCache>();

/** The target's transform when it only scales (evenly) and moves; null otherwise or when it cannot say. */
function plainTransform(target: CanvasRenderingContext2D): DOMMatrix | null {
  const transform = typeof target.getTransform === "function" ? target.getTransform() : undefined;
  if (transform?.b !== 0 || transform.c !== 0 || transform.a <= 0) return null;
  return Math.abs(transform.a - transform.d) < 1e-6 ? transform : null;
}

/**
 * Device pixels per drawing unit on `target` now: its transform's scale, so a layer matches the
 * pixels it lands on whatever the window size. A target that cannot say (a test's fake canvas, a
 * rotated or skewed transform) uses `fallback`.
 */
export function deviceScale(target: CanvasRenderingContext2D, fallback: number): number {
  return plainTransform(target)?.a ?? (fallback > 0 ? fallback : 1);
}

/** A layer's place within a device pixel, in sixteenths: finer than a canvas positions an image. */
const PHASE_STEPS = 16;

/**
 * Paint once, copy each frame. Canvas drawing that is cheap to issue but costly for the browser to
 * turn into pixels (a painting scaled to a box, a blurred shadow, gradients over a large sheet) is
 * painted into a bitmap the first time its key is asked for, at the resolution of the pixels it
 * will cover. Every frame after that is one copy at one to one, so the copy is as sharp as painting
 * it straight onto the screen. Holds at most `limit` layers, dropping the one used longest ago.
 */
export function createLayerCache(limit: number): LayerCache {
  const held = new Map<string, SceneBitmap>();

  function drop(key: string): void {
    const layer = held.get(key);
    if (layer === undefined) return;
    held.delete(key);
    releaseSceneBitmap(layer);
  }

  const cache: LayerCache = {
    draw(target, key, box, pixelScale, paint, pad = 0, glide = false) {
      const transform = plainTransform(target),
        scale = transform?.a ?? (pixelScale > 0 ? pixelScale : 1),
        w = box.w + pad * 2,
        h = box.h + pad * 2;
      if (w <= 0 || h <= 0) return;
      // Where the layer's top left lands, in device pixels, and its place within that pixel.
      const deviceX = transform === null ? 0 : transform.a * (box.x - pad) + transform.e,
        deviceY = transform === null ? 0 : transform.d * (box.y - pad) + transform.f,
        snapX = Math.round(deviceX * PHASE_STEPS) / PHASE_STEPS,
        snapY = Math.round(deviceY * PHASE_STEPS) / PHASE_STEPS,
        exact = transform !== null && !glide,
        phaseX = exact ? snapX - Math.floor(snapX) : 0,
        phaseY = exact ? snapY - Math.floor(snapY) : 0;
      const pw = Math.ceil(w * scale + phaseX),
        ph = Math.ceil(h * scale + phaseY),
        full = `${key}|${String(pw)}x${String(ph)}@${scale.toFixed(4)}+${String(phaseX)},${String(phaseY)}`;
      let layer = held.get(full);
      if (layer === undefined) {
        const canvas = canMakeLayers() ? createSceneCanvas(pw, ph) : null,
          context = canvas?.getContext("2d") ?? null;
        if (canvas === null || context === null) {
          // No canvas to paint a layer into (a test's fake canvas): paint straight onto the target.
          target.save();
          target.translate(box.x, box.y);
          paint(target, box.w, box.h);
          target.restore();
          return;
        }
        context.translate(phaseX, phaseY);
        context.scale(scale, scale);
        context.translate(pad, pad);
        paint(context, box.w, box.h);
        layer = canvas;
        while (held.size >= limit) {
          const oldest = held.keys().next().value;
          if (oldest === undefined) break;
          drop(oldest);
        }
      } else held.delete(full);
      held.set(full, layer);
      if (transform === null) {
        target.drawImage(layer, box.x - pad, box.y - pad, pw / scale, ph / scale);
        return;
      }
      // Device pixel for device pixel: onto whole pixels when the phase is painted in, else at its exact place.
      target.save();
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.drawImage(layer, exact ? Math.floor(snapX) : deviceX, exact ? Math.floor(snapY) : deviceY);
      target.restore();
    },
    clear() {
      for (const key of [...held.keys()]) drop(key);
    },
  };
  every.add(cache);
  return cache;
}

/** Gives back every layer cache's pixel memory: called when the player leaves the screens that paint them. */
export function releaseLayers(): void {
  for (const cache of every) cache.clear();
}

/** A rounded rectangle path (no fill or stroke). */
export function roundRect(canvas: LayerContext, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  canvas.beginPath();
  canvas.moveTo(x + radius, y);
  canvas.arcTo(x + w, y, x + w, y + h, radius);
  canvas.arcTo(x + w, y + h, x, y + h, radius);
  canvas.arcTo(x, y + h, x, y, radius);
  canvas.arcTo(x, y, x + w, y, radius);
  canvas.closePath();
}

/** A raised shape: a rounded box filled with one colour over a soft shadow, with an optional edge. */
export interface Raised {
  readonly radius: number;
  readonly fill: string;
  /** The shadow's colour as `r, g, b`, and its opacity. */
  readonly shadow: string;
  readonly alpha: number;
  readonly blur: number;
  readonly offsetY: number;
  readonly stroke?: string;
}

/** Shadows of raised shapes on a page: about 40 tiles and cards, a few blur sizes each. */
const shadowLayers = createLayerCache(160);

/** How far left a shadow's shape is drawn so that only its shadow lands in the layer. */
const OUT_OF_SIGHT = 10_000;

/**
 * A raised shape, looking exactly as a canvas shadow under the shape draws it, without the browser
 * blurring on every frame. A canvas shadow blur is a full blur each frame it is drawn, which cut
 * the Music screen's frame rate in half on a machine drawing without a GPU (CI, 2026-12-13).
 *
 * The shadow alone is painted once into a layer, in full strength; each frame copies it at the
 * shadow's opacity (a shadow's pixels scale with its colour's alpha, so this is exact) and offset,
 * and then the shape itself is filled and stroked as a path, as before. Blur and offset are in
 * device pixels, as canvas shadows are; the blur keys the layer to the nearest device pixel.
 */
export function drawRaised(target: CanvasRenderingContext2D, box: LayerBox, pixelScale: number, raised: Raised): void {
  const scale = deviceScale(target, pixelScale),
    blur = Math.max(0, Math.round(raised.blur));
  if (raised.alpha > 0) {
    target.save();
    target.globalAlpha *= Math.min(1, raised.alpha);
    shadowLayers.draw(
      target,
      ["shadow", String(raised.radius), raised.shadow, String(blur)].join("|"),
      { x: box.x, y: box.y + raised.offsetY / scale, w: box.w, h: box.h },
      pixelScale,
      (layer, w, h) => {
        layer.shadowColor = `rgb(${raised.shadow})`;
        layer.shadowBlur = blur;
        layer.shadowOffsetX = OUT_OF_SIGHT * scale;
        roundRect(layer, -OUT_OF_SIGHT, 0, w, h, raised.radius);
        layer.fillStyle = "#000";
        layer.fill();
      },
      Math.ceil(blur / scale) + 2,
    );
    target.restore();
  }
  target.save();
  roundRect(target, box.x, box.y, box.w, box.h, raised.radius);
  target.fillStyle = raised.fill;
  target.fill();
  if (raised.stroke !== undefined) {
    roundRect(target, box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, raised.radius);
    target.strokeStyle = raised.stroke;
    target.lineWidth = 1;
    target.stroke();
  }
  target.restore();
}
