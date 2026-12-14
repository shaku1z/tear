import { SCREEN_CATALOG } from "../domain/screen-catalog";

/** Each upgrade category's colour: the chips, the cards' spines and the page's wash. */
export const SHOP_CATEGORY_COLORS: ReadonlyMap<string, string> = new Map([
  ["vit", "#527f60"],
  ["blade", "#4d789a"],
  ["tempo", "#876ca5"],
  ["fortune", "#a88435"],
]);

/** Desktop Shop geometry shared by the live backdrop, snapshot scroll extent and renderer. */
export const SHOP_BROWSER = Object.freeze({
  inset: 38,
  /** Upgrade tiles: three to a row on a wide sheet, tall enough for a clear icon, name and rank. */
  slotPitch: 112,
  slotGap: 12,
  slotMinWidth: 200,
  slotMaxColumns: 3,
  cardPitch: 152,
  cardColumns: 2,
  gap: 20,
  filterHeight: 40,
  footerInset: 12,
  footerGap: 14,
  /** Collections' summary of the looks owned: one card per shelf, three to a row. */
  summaryColumns: 3,
  summaryPitch: 78,
});

/**
 * A floating sheet (`ScreenFacts.floatingSheet`): its size, centred, kept 40 px inside the window on every side.
 */
export function floatingSheetRect(size: Readonly<{ width: number; height: number }>, width: number, height: number) {
  const w = Math.min(size.width, width - 80);
  const h = Math.min(size.height, height - 80);
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

const SHOP_SHEET = SCREEN_CATALOG.shop.floatingSheet ?? { width: 1260, height: 680 };

export function shopSheetRect(width: number, height: number) {
  return floatingSheetRect(SHOP_SHEET, width, height);
}

export function shopBrowserLayout(width: number, height: number, buttonHeight: number, tab = "upgrades") {
  const sheet = shopSheetRect(width, height);
  const left = sheet.x + SHOP_BROWSER.inset;
  const contentWidth = sheet.w - SHOP_BROWSER.inset * 2;
  const footerY = sheet.y + sheet.h - SHOP_BROWSER.footerInset - buttonHeight;
  const shards = tab === "shards";
  const browseWidth = Math.floor((contentWidth - SHOP_BROWSER.gap) * (shards ? 0.46 : 0.68));
  const inspectorX = left + browseWidth + SHOP_BROWSER.gap;
  const bodyTop = sheet.y + 94;
  const listTop = bodyTop + SHOP_BROWSER.filterHeight + 12;
  const columns = Math.min(
    SHOP_BROWSER.slotMaxColumns,
    Math.max(1, Math.floor((browseWidth + SHOP_BROWSER.slotGap) / (SHOP_BROWSER.slotMinWidth + SHOP_BROWSER.slotGap))),
  );
  return {
    sheet,
    left,
    right: left + contentWidth,
    contentWidth,
    bodyTop,
    listTop,
    listBottom: footerY - SHOP_BROWSER.footerGap,
    footerY,
    browseWidth,
    inspectorX,
    inspectorWidth: left + contentWidth - inspectorX,
    columns,
  };
}

export function shopUpgradeGridHeight(count: number, columns: number): number {
  return Math.max(0, Math.ceil(count / columns) * SHOP_BROWSER.slotPitch - SHOP_BROWSER.slotGap);
}
