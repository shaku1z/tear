import type { CosmeticCatalog } from "../../domain/cosmetic-types";
import { drawProfileFrame, drawProfileName } from "../cosmetic-banner";
import { resolveCosmeticStyles, type CosmeticStyles } from "../cosmetic-styles";
import type { Rect } from "../ui-contracts";
import type { ScreenRenderContext } from "./contracts";
import type { ShardCardView, ShardPreviewView } from "./shard-contracts";
import { drawCover } from "./music/draw";

const PLATE = "#f0eee6";
const SONG_PLATE = "#1c2326";
const stylesByCatalog = new WeakMap<CosmeticCatalog, Map<string, CosmeticStyles>>();

function identityStyles(card: ShardCardView, preview: ShardPreviewView): CosmeticStyles {
  const loadout: Record<string, string> = card.id === null ? {} : { [card.slot]: card.id };
  if (card.slot === "title" && preview.equipped.banner) loadout.banner = preview.equipped.banner;
  if (card.slot === "banner" && preview.equipped.title) loadout.title = preview.equipped.title;
  const key = JSON.stringify(loadout);
  let styles = stylesByCatalog.get(preview.catalog);
  if (!styles) {
    styles = new Map();
    stylesByCatalog.set(preview.catalog, styles);
  }
  const cached = styles.get(key);
  if (cached) return cached;
  const resolved = resolveCosmeticStyles(preview.catalog, loadout, false);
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

/** The app prepares its isolated fight. The Shop draws its current frame or the shared profile header. */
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
  if (card.song) {
    // A song shows its own art, a square on one dark plate for every song.
    canvas.fillStyle = SONG_PLATE;
    canvas.fillRect(x, y, w, h);
    const side = Math.min(w, h) - 12;
    drawCover(context, card.song.cover, x + (w - side) / 2, y + (h - side) / 2, side, side);
  } else if (preview) {
    if (card.slot === "title" || card.slot === "banner")
      paintIdentity(context, bounds, preview, identityStyles(card, preview));
    else preview.combat?.(canvas, card, bounds, animated);
  }
  canvas.restore();
}
