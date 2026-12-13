/**
 * The Soundtrack's own pages as music page ids: a place's page and a source's page. Small on purpose: the
 * renderers open these pages from album, playlist and Radio pages, and the snapshot reads them back, so
 * the module ships with the code both already load rather than as a file of its own.
 */
import type { ScreenAction } from "../domain/screen-actions";

/** The default source's target: every place that sets none. */
export const DEFAULT_PLACE = "default";

const PLACE_PAGE = "soundtrack:place:",
  SOURCE_PAGE = "soundtrack:source:";

/** The page that sets one place (`default`, `menu` or a stage's), opened from anywhere. */
export const soundtrackPlace = (place: string): ScreenAction => ({
  type: "navigate",
  to: "music",
  tab: `${PLACE_PAGE}${place}`,
});

/**
 * The page that sets where one source (a saved pick value) plays, opened from anywhere. `fresh`: from
 * another screen (the Shop), so it opens at the top rather than where MUSIC was left.
 */
export const soundtrackSource = (value: string, fresh = false): ScreenAction => ({
  type: "navigate",
  to: "music",
  tab: `${SOURCE_PAGE}${value}`,
  ...(fresh ? { resetScroll: true } : {}),
});

/** Which Soundtrack page a music page id names, if any. */
export function readSoundtrackPage(page: string): Readonly<{ kind: "place" | "source"; id: string }> | null {
  if (page.startsWith(PLACE_PAGE)) return { kind: "place", id: page.slice(PLACE_PAGE.length) };
  if (page.startsWith(SOURCE_PAGE)) return { kind: "source", id: page.slice(SOURCE_PAGE.length) };
  return null;
}
