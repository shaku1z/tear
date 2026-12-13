import { getMusicLibrary } from "../../audio/music/library";
import { musicListener, refreshMusicSource } from "../../audio/music/music-source";
import type { NameTarget } from "../../domain/display-names";
import type { MusicPlaylist } from "../../domain/music-playlists";
import type { ScreenAction } from "../../domain/screen-actions";
import { PREVIEW_STAGE_IDS } from "../../gameplay/stages";
import { musicCoverIds } from "../../presentation/music-cover-art";

type Edit = Extract<ScreenAction, { type: "music.editPlaylist" }>;
interface Store {
  musicPlaylists(): readonly MusicPlaylist[];
  setMusicPlaylist(playlist: MusicPlaylist): void;
  deleteMusicPlaylist(id: string): void;
}
const MY_MIX: MusicPlaylist = { id: "my-mix", name: "My Mix", songIds: [], coverId: null };

export function createMusicPlaylistController(
  store: Store,
  beginNaming: (target: NameTarget) => void,
  selectPage: (page: string) => void,
  /** A playlist was deleted: whatever chose it plays the default again. */
  deleted: (id: string) => void = () => undefined,
) {
  let deleting = "";
  const lists = (): readonly MusicPlaylist[] => {
    const saved = store.musicPlaylists();
    return [saved.find((list) => list.id === MY_MIX.id) ?? MY_MIX, ...saved.filter((list) => list.id !== MY_MIX.id)];
  };
  const save = (playlist: MusicPlaylist): void => {
    store.setMusicPlaylist(playlist);
    refreshMusicSource();
  };
  const edit = ({ op, id, songId }: Edit): void => {
    const list = lists().find((entry) => entry.id === id);
    if (op === "create" || (op === "rename" && list && list.id !== MY_MIX.id)) {
      const target = list ?? { id: crypto.randomUUID(), name: "", songIds: [], coverId: null };
      beginNaming({
        subject: "playlist",
        initial: target.name,
        minLength: 1,
        maxLength: 24,
        commit: (name) => {
          const current = lists().find((entry) => entry.id === target.id) ?? target;
          save({ ...current, name });
          selectPage("collection:playlist:" + target.id);
        },
      });
      return;
    }
    if (!list) return;
    if (op === "delete") {
      if (list.id === MY_MIX.id) return;
      if (deleting === id) {
        store.deleteMusicPlaylist(list.id);
        deleted(list.id);
        refreshMusicSource();
        deleting = "";
        selectPage("playlists");
      } else deleting = list.id;
      return;
    }
    deleting = "";
    if (op === "cover") {
      const covers = musicCoverIds().filter((cover) => !PREVIEW_STAGE_IDS.some((stage) => stage === cover));
      const next = covers.indexOf(list.coverId ?? "") + 1;
      save({ ...list, coverId: covers[next] ?? null });
      return;
    }
    if (!songId) return;
    const songIds = [...list.songIds];
    const index = songIds.indexOf(songId);
    if (op === "add") {
      const library = getMusicLibrary();
      if (index >= 0 || !library || !musicListener(library).found(songId)) return;
      songIds.push(songId);
    } else if (op === "remove" && index >= 0) {
      songIds.splice(index, 1);
    } else {
      const swap = op === "up" ? index - 1 : index + 1;
      const other = songIds[swap];
      if ((op !== "up" && op !== "down") || index < 0 || other === undefined) return;
      songIds[index] = other;
      songIds[swap] = songId;
    }
    save({ ...list, songIds });
  };
  return {
    lists,
    edit,
    deleting: () => deleting,
    resetDelete: () => {
      deleting = "";
    },
  };
}
