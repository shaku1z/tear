import { createSceneCanvas } from "../scenes/scene-bitmap";
import type { SceneBitmap, SceneCanvas } from "../scenes/scene-renderer";

/** How strongly the raced run's figure shows over the live world (replay PR 9). */
export const RACE_GHOST_ALPHA = 0.42;

/**
 * Draws a raced run's figure translucent over the live world. The figure's renderers are the game's own and
 * set their own opacity as they draw, so the figure is painted at full strength into a layer of the canvas's
 * size, under the canvas's current transform, and the layer is laid over the world at RACE_GHOST_ALPHA.
 */
export function createRaceGhostLayer(
  create: (width: number, height: number) => SceneCanvas & SceneBitmap = createSceneCanvas,
) {
  let layer: (SceneCanvas & SceneBitmap) | undefined;
  return Object.freeze({
    draw(canvas: CanvasRenderingContext2D, paint: (layer: CanvasRenderingContext2D) => void): void {
      const { width, height } = canvas.canvas;
      if (layer?.width !== width || layer.height !== height) layer = create(width, height);
      const context = layer.getContext("2d") as CanvasRenderingContext2D | null;
      if (context === null) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.setTransform(canvas.getTransform());
      paint(context);
      canvas.save();
      canvas.setTransform(1, 0, 0, 1, 0, 0);
      canvas.globalAlpha = RACE_GHOST_ALPHA;
      canvas.drawImage(layer, 0, 0);
      canvas.restore();
    },
  });
}
