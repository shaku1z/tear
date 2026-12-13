import { MUSIC_BEHAVIORS, withPlaceChoice, type Soundtrack } from "../../audio/music/soundtrack";
import type { MusicMode } from "../../audio/music-mode";
import type { ScreenAction } from "../../domain/screen-actions";
import { DEFAULT_PLACE, SOUNDTRACK_PLACES } from "../../presentation/music-soundtrack-view";

type SoundtrackSet = Extract<ScreenAction, { type: "music.soundtrackSet" }>;
export type MusicSoundtrackSettings = Readonly<{ menuMusic: string; soundtrack: Soundtrack }>;
export type MusicSoundtrackChange = Partial<{ menuMusic: string; musicMode: MusicMode; soundtrack: Soundtrack }>;

export interface MusicSoundtrackStore {
  read(): MusicSoundtrackSettings;
  /** Applies and saves the changed music settings together. */
  write(change: MusicSoundtrackChange): void;
}

const PLACES: readonly string[] = SOUNDTRACK_PLACES.map((entry) => entry.place);
const isBehavior = (value: string | undefined): value is MusicMode => MUSIC_BEHAVIORS.some((mode) => mode === value);

/**
 * What plays in each place, set a tap at a time and saved at once: the place and source pages set a
 * source or a behavior, ↺ returns a place to the default, and Reset all asks once before it returns
 * every place. The default is a target like a place: its source is `menuMusic`, its behavior `musicMode`.
 */
export function createMusicSoundtrackController(store: MusicSoundtrackStore) {
  let armed = false;

  const set = ({ place, source, behavior }: SoundtrackSet): void => {
    armed = false;
    if (place === DEFAULT_PLACE) {
      const change: MusicSoundtrackChange = {};
      if (source !== undefined) change.menuMusic = source === "inherit" ? "default" : source;
      if (isBehavior(behavior)) change.musicMode = behavior;
      store.write(change);
      return;
    }
    if (!PLACES.includes(place)) return;
    store.write({
      soundtrack: withPlaceChoice(store.read().soundtrack, place, {
        ...(source === undefined ? {} : { source: source === "inherit" ? null : source }),
        ...(behavior === undefined ? {} : { behavior: isBehavior(behavior) ? behavior : null }),
      }),
    });
  };

  /** One place back to the default (its source and behavior); every place on Reset all's second press. */
  const reset = (place: string | null): void => {
    const { soundtrack } = store.read();
    if (place !== null) {
      armed = false;
      store.write({ soundtrack: withPlaceChoice(soundtrack, place, { source: null, behavior: null }) });
    } else if (!armed) armed = Object.keys(soundtrack).length > 0;
    else {
      armed = false;
      store.write({ soundtrack: {} });
    }
  };

  /** A source that no longer exists (a deleted playlist): every place that chose it returns to the default. */
  const forget = (value: string): void => {
    const settings = store.read();
    let { soundtrack } = settings;
    for (const place of Object.keys(soundtrack))
      if (soundtrack[place]?.source === value) soundtrack = withPlaceChoice(soundtrack, place, { source: null });
    store.write({ soundtrack, ...(settings.menuMusic === value ? { menuMusic: "default" } : {}) });
  };

  return {
    set,
    reset,
    forget,
    /** Reset all was pressed once and waits for the second press. */
    armed: (): boolean => armed,
    /** Leaving the page lets go of a Reset all that was asked. */
    disarm: (): void => void (armed = false),
  };
}
