import type { MusicCoverView, ScreenRenderContext } from "../contracts";
import { coverPainting, noteCoverDrawn } from "../../music-cover-art";
import type { SceneBitmap } from "../../scenes/scene-renderer";
import { createLayerCache, type LayerContext } from "../../layer-cache";
import { roundRect } from "../sheet/style";

/** Covers scaled once to the size they show at; a frame copies them (a full page holds about 40). */
/** Covers at the sizes they show: about 40 on a page, and a few sizes each while one lifts under the pointer. */
const covers = createLayerCache(128);

/** Paper grey for locked covers (used from the lock PR on). */
const LOCKED = "#c9c6cf";

/** The paintings a cover can show now: every one it names, loaded, or none. */
function loadedPaintings(cover: MusicCoverView, devicePixels: number): SceneBitmap[] | null {
  if (!cover?.art || cover.art.length === 0 || cover.locked) return null;
  const paintings: SceneBitmap[] = [];
  for (const stageId of cover.art) {
    const painting = coverPainting(stageId, devicePixels);
    if (painting === null) return null;
    paintings.push(painting);
  }
  return paintings;
}

/** Draws `image` to fill the box, cropped at its centre. */
function fillWith(canvas: LayerContext, image: SceneBitmap, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale,
    sh = h / scale;
  canvas.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * The one way a song or collection is pictured, at every size. A cover whose stages have
 * paintings shows them (one painting, or a 2x2 grid for a mixed collection) once they have all
 * loaded. Until then, and for the Pale Traverse and locked songs: solid bands of stage hue (one
 * band for a stage, up to four for a mixed collection), the chapter glyph large and off-centre
 * bottom-right, cropped by the block, in a darker shade of the hue. Both get a hairline frame.
 * The title is never drawn on the cover.
 */
export function drawCover(
  context: ScreenRenderContext,
  cover: MusicCoverView,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { canvas, ui } = context;
  const paintings = loadedPaintings(cover, w * context.pixelScale);
  if (paintings) {
    // One key per set of paintings and the painting size picked for this box: a stand-in painting
    // that is replaced by the sharper one when it loads gets a layer of its own.
    const key = `cover:${paintings.map((painting, index) => `${cover?.art?.[index] ?? ""}@${String(painting.width)}`).join("+")}`;
    covers.draw(canvas, key, { x, y, w, h }, context.pixelScale, (layer, lw, lh) => {
      layer.imageSmoothingEnabled = true;
      layer.imageSmoothingQuality = "high";
      const [only] = paintings;
      if (paintings.length === 1 && only) fillWith(layer, only, 0, 0, lw, lh);
      else {
        // A 2x2 grid; two or three paintings repeat to fill it.
        const cw = lw / 2,
          ch = lh / 2;
        for (let cell = 0; cell < 4; cell += 1) {
          const painting = paintings[cell % paintings.length];
          if (painting)
            fillWith(layer, painting, (cell % 2) * cw, Math.floor(cell / 2) * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }
      frame(layer, 0, 0, lw, lh);
    });
    noteCoverDrawn(context.time, "paintings");
    return;
  }
  noteCoverDrawn(context.time, cover?.art?.length && !cover.locked ? "waiting" : "bands");
  const hues = cover && cover.hues.length > 0 ? cover.hues : [ui.t.color.accent];
  const glyph = cover?.locked ? "⚿" : (cover?.glyph ?? "♪"),
    band = w / hues.length;
  canvas.save();
  canvas.beginPath();
  canvas.rect(x, y, w, h);
  canvas.clip();
  hues.forEach((hue, index) => {
    canvas.fillStyle = cover?.locked ? LOCKED : hue;
    canvas.fillRect(x + band * index, y, Math.ceil(band) + 1, h);
  });
  const size = Math.round(Math.min(w, h) * 0.95);
  canvas.globalAlpha = 0.32;
  canvas.fillStyle = "#000";
  canvas.font = ui.font(size, true);
  canvas.textAlign = "center";
  canvas.textBaseline = "middle";
  canvas.fillText(glyph, x + w * 0.74, y + h * 0.7);
  canvas.restore();
  frame(canvas, x, y, w, h);
}

function frame(canvas: LayerContext, x: number, y: number, w: number, h: number): void {
  canvas.save();
  canvas.strokeStyle = "rgba(0, 0, 0, 0.28)";
  canvas.lineWidth = 1;
  canvas.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  canvas.restore();
}

/**
 * `drawCover` with rounded corners and, with `zoom` above 1, the art scaled about its centre inside
 * the same box (a card's slow drift and its lift under the pointer); the box itself never grows.
 */
export function drawRoundCover(
  context: ScreenRenderContext,
  cover: MusicCoverView,
  box: Readonly<{ x: number; y: number; w: number; h: number }>,
  radius: number,
  zoom = 1,
  driftX = 0,
): void {
  const { canvas } = context,
    { x, y, w, h } = box;
  canvas.save();
  roundRect(canvas, x, y, w, h, radius);
  canvas.clip();
  // The cover is drawn at the size it shows, so a zoomed cover is as sharp as one at rest.
  const zw = w * zoom,
    zh = h * zoom;
  drawCover(context, cover, x - (zw - w) / 2 + driftX * w, y - (zh - h) / 2, zw, zh);
  canvas.restore();
}
