/** Desktop Shop geometry shared by the live backdrop, snapshot scroll extent and renderer. */
export const SHOP_BROWSER = Object.freeze({
  width: 1320,
  height: 710,
  inset: 48,
  rowPitch: 54,
  cardPitch: 132,
  cardColumns: 2,
  gap: 20,
  listOffset: 190,
  footerInset: 12,
  footerGap: 14,
});

export function shopSheetRect(width: number, height: number) {
  const w = Math.min(SHOP_BROWSER.width, width - 80);
  const h = Math.min(SHOP_BROWSER.height, height - 80);
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

export function shopBrowserLayout(width: number, height: number, buttonHeight: number) {
  const sheet = shopSheetRect(width, height);
  const left = sheet.x + SHOP_BROWSER.inset;
  const contentWidth = sheet.w - SHOP_BROWSER.inset * 2;
  const footerY = sheet.y + sheet.h - SHOP_BROWSER.footerInset - buttonHeight;
  const browseWidth = Math.floor((contentWidth - SHOP_BROWSER.gap) * 0.55);
  const inspectorX = left + browseWidth + SHOP_BROWSER.gap;
  return {
    sheet,
    left,
    right: left + contentWidth,
    contentWidth,
    tabsY: sheet.y + 80,
    statusY: sheet.y + 126,
    categoryY: sheet.y + 142,
    listTop: sheet.y + SHOP_BROWSER.listOffset,
    listBottom: footerY - SHOP_BROWSER.footerGap,
    footerY,
    browseWidth,
    inspectorX,
    inspectorWidth: left + contentWidth - inspectorX,
  };
}

export function shopBrowserVisibleHeight(height: number, buttonHeight: number): number {
  const layout = shopBrowserLayout(SHOP_BROWSER.width + 80, height, buttonHeight);
  return Math.max(0, layout.listBottom - layout.listTop);
}
