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
   * glow. The key must name everything the paint depends on except the box size and pixel scale,
   * which the cache adds itself.
   */
  draw(
    target: CanvasRenderingContext2D,
    key: string,
    box: LayerBox,
    pixelScale: number,
    paint: (layer: LayerContext, w: number, h: number) => void,
    pad?: number,
  ): void;
  /** Gives back every held layer's pixel memory (a screen closing). */
  clear(): void;
}

/** A layer needs an offscreen canvas or a document to make one in. */
const canMakeLayers = (): boolean => typeof OffscreenCanvas === "function" || typeof document !== "undefined";

/** Every cache made, so leaving the screens that paint them can give their memory back at once. */
const every = new Set<LayerCache>();

/**
 * Paint once, copy each frame. Canvas drawing that is cheap to issue but costly for the browser to
 * turn into pixels (a painting scaled to a box, a blurred shadow, gradients over a large sheet) is
 * painted into a bitmap at device size the first time its key is asked for. After that every frame
 * is one 1:1 copy. Holds at most `limit` layers, dropping the one used longest ago.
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
    draw(target, key, box, pixelScale, paint, pad = 0) {
      const scale = Math.max(1, pixelScale),
        w = box.w + pad * 2,
        h = box.h + pad * 2;
      if (w <= 0 || h <= 0) return;
      const pw = Math.ceil(w * scale),
        ph = Math.ceil(h * scale),
        full = `${key}|${String(pw)}x${String(ph)}`;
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
        context.scale(pw / w, ph / h);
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
      target.drawImage(layer, box.x - pad, box.y - pad, w, h);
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

/** Raised shapes on a page: about 40 tiles and cards, a few hover steps each. */
const raisedLayers = createLayerCache(160);

/**
 * Draws a raised shape from a layer painted once. A canvas shadow blur costs the browser a full
 * blur on every frame it is drawn, which cut the Music screen's frame rate in half on a machine
 * drawing without a GPU (CI, 2026-12-13). The blur is rounded to an even number of pixels and the
 * opacity to fiftieths, so a hover lift reuses a handful of layers.
 */
export function drawRaised(target: CanvasRenderingContext2D, box: LayerBox, pixelScale: number, raised: Raised): void {
  const blur = Math.max(0, Math.round(raised.blur / 2) * 2),
    offsetY = Math.round(raised.offsetY),
    alpha = Math.round(raised.alpha * 50) / 50,
    pad = blur + Math.abs(offsetY),
    key = [
      "raised",
      String(raised.radius),
      raised.fill,
      raised.shadow,
      String(alpha),
      String(blur),
      String(offsetY),
      raised.stroke ?? "",
    ].join("|");
  raisedLayers.draw(
    target,
    key,
    box,
    pixelScale,
    (layer, w, h) => {
      layer.save();
      layer.shadowColor = `rgba(${raised.shadow}, ${String(alpha)})`;
      layer.shadowBlur = blur * Math.max(1, pixelScale);
      layer.shadowOffsetY = offsetY * Math.max(1, pixelScale);
      roundRect(layer, 0, 0, w, h, raised.radius);
      layer.fillStyle = raised.fill;
      layer.fill();
      layer.restore();
      if (raised.stroke !== undefined) {
        roundRect(layer, 0.5, 0.5, w - 1, h - 1, raised.radius);
        layer.strokeStyle = raised.stroke;
        layer.lineWidth = 1;
        layer.stroke();
      }
    },
    pad,
  );
}
