import { getMusicLibrary } from "../../audio/music/library";
import { musicPickChoices } from "../../audio/music/music-source";
import { MUSIC_BEHAVIORS, withPlaceChoice, type Soundtrack } from "../../audio/music/soundtrack";
import type { MusicMode } from "../../audio/music-mode";
import type { ScreenAction } from "../../domain/screen-actions";
import { DEFAULT_PLACE, SOUNDTRACK_PLACES, type MusicAssignDraft } from "../../presentation/music-soundtrack-view";

type Assign = Extract<ScreenAction, { type: "music.assign" }>;
export type MusicSoundtrackSettings = Readonly<{ menuMusic: string; soundtrack: Soundtrack }>;
export type MusicSoundtrackChange = Partial<{ menuMusic: string; musicMode: MusicMode; soundtrack: Soundtrack }>;

export interface MusicSoundtrackStore {
  read(): MusicSoundtrackSettings;
  /** Applies and saves the changed music settings together. */
  write(change: MusicSoundtrackChange): void;
  /** The player's playlists, by id: sources Assign can step through. */
  playlistIds(): readonly string[];
}

const PLACES = SOUNDTRACK_PLACES.map((entry) => entry.place);
const isBehavior = (value: string | null): value is MusicMode => MUSIC_BEHAVIORS.some((mode) => mode === value);

/**
 * The Assign to soundtrack flow and the Soundtrack page's resets: one draft at a time, written to the
 * music settings only when the player applies it. The default source is a target like a place.
 */
export function createMusicSoundtrackController(store: MusicSoundtrackStore) {
  let draft: MusicAssignDraft | null = null;
  const own = (place: string, settings: MusicSoundtrackSettings): string | undefined =>
    place === DEFAULT_PLACE ? settings.menuMusic : settings.soundtrack[place]?.source;

  /** From a place, that place and what plays there; from a source, every place that already chose it. */
  const open = (source: string | undefined, place: string | undefined): void => {
    const settings = store.read();
    const value = source ?? (place === undefined ? settings.menuMusic : (own(place, settings) ?? settings.menuMusic));
    const ticked =
      place !== undefined ? [place] : [DEFAULT_PLACE, ...PLACES].filter((at) => own(at, settings) === value);
    const first = ticked.find((at) => at !== DEFAULT_PLACE);
    const choices = musicPickChoices(getMusicLibrary(), store.playlistIds());
    draft = {
      source: value,
      places: ticked,
      was: ticked,
      behavior: first === undefined ? null : (settings.soundtrack[first]?.behavior ?? null),
      choices: choices.includes(value) ? choices : [value, ...choices],
    };
  };

  const apply = (current: MusicAssignDraft): void => {
    const behavior = isBehavior(current.behavior) ? current.behavior : null;
    let soundtrack = store.read().soundtrack;
    for (const place of PLACES) {
      if (current.places.includes(place))
        soundtrack = withPlaceChoice(soundtrack, place, { source: current.source, behavior });
      else if (current.was.includes(place)) soundtrack = withPlaceChoice(soundtrack, place, { source: null });
    }
    const change: MusicSoundtrackChange = { soundtrack };
    if (current.places.includes(DEFAULT_PLACE)) {
      store.write({ ...change, menuMusic: current.source, ...(behavior ? { musicMode: behavior } : {}) });
    } else store.write(current.was.includes(DEFAULT_PLACE) ? { ...change, menuMusic: "default" } : change);
  };

  const act = ({ op, value, place, delta }: Assign): void => {
    if (op === "open") {
      open(value, place);
      return;
    }
    const current = draft;
    if (current === null) return;
    if (op === "close" || op === "apply") {
      if (op === "apply") apply(current);
      draft = null;
    } else if (op === "source" && delta !== undefined) {
      const at = current.choices.indexOf(current.source);
      const length = current.choices.length;
      draft = { ...current, source: current.choices[(at + delta + length) % length] ?? current.source };
    } else if (op === "place" && place !== undefined) {
      const places = current.places.includes(place)
        ? current.places.filter((at) => at !== place)
        : [...current.places, place];
      draft = { ...current, places };
    } else if (op === "behavior" && value !== undefined) {
      draft = { ...current, behavior: value === "inherit" ? null : value };
    }
  };

  /** One place back to the default (its source and behavior), or every place. */
  const reset = (place: string | null): void => {
    const { soundtrack } = store.read();
    store.write({
      soundtrack: place === null ? {} : withPlaceChoice(soundtrack, place, { source: null, behavior: null }),
    });
  };

  return { draft: (): MusicAssignDraft | null => draft, act, reset, close: (): void => void (draft = null) };
}
