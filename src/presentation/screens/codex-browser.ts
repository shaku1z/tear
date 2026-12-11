import { CODEX_BROWSER_GRID } from "../codex-snapshots";
import type { Rect } from "../ui-contracts";
import type { CardView, CodexScreenView, ScreenRenderContext } from "./contracts";
import type { createPageFrame, PageFrame } from "./page-frame";

export function codexEntryTitle(
  context: ScreenRenderContext,
  label: string,
  x: number,
  y: number,
  width: number,
  size: number,
): void {
  const { ui, canvas } = context;
  const fitted = ui.fitText(canvas, label, width, { size, floor: ui.t.type.label, bold: true });
  ui.displayText(canvas, fitted.lines[0] ?? label, x, y, fitted.size, "left");
}

export function renderDesktopCodexBrowser(
  context: ScreenRenderContext,
  frames: ReturnType<typeof createPageFrame>,
  frame: PageFrame,
  view: CodexScreenView,
  top: number,
  selectedId: string | undefined,
  drawCard: (card: CardView, rect: Rect, selected: boolean) => void,
  drawInspector: (rect: Rect) => void,
): void {
  const { columns, rows, cardHeight, rowGap } = CODEX_BROWSER_GRID;
  const gap = context.ui.t.space.lg;
  const browseWidth = Math.round((frame.width - gap) * 0.53);
  const state = frames.body(frame, {
    list: frames.grid(
      { left: frame.left, width: browseWidth },
      view.cards,
      columns,
      () => cardHeight,
      (card, x, y, w, h, scroll) => {
        const rect = { x, y, w, h };
        const selected = card.id === selectedId;
        drawCard(card, rect, selected);
        scroll.enqueue({
          ...rect,
          label: card.label,
          selected,
          hiddenBox: true,
          action: { type: "codex.inspect", id: card.id },
        });
      },
      rowGap,
    ),
    gap: rowGap,
    desktop: {
      top,
      cull: { above: 0, below: 0 },
      scrolls: false,
      snap: rows,
      canScrollUp: view.canScrollUp,
      canScrollDown: view.canScrollDown,
    },
  });
  drawInspector({
    x: frame.left + browseWidth + gap,
    y: top,
    w: frame.width - browseWidth - gap,
    h: rows * (cardHeight + rowGap) - rowGap,
  });
  frames.close(frame, state);
}
