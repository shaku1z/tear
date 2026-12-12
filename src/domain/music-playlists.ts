import { nameProblem } from "./display-names";
import { isMusicId } from "./identifiers";
import { asRecord } from "./records";

export interface MusicPlaylist {
  readonly id: string;
  readonly name: string;
  readonly songIds: readonly string[];
  readonly coverId: string | null;
}

export interface MusicPlaylistEdit {
  readonly id: string;
  readonly at: number;
  readonly playlist: MusicPlaylist | null;
}

function readPlaylist(value: unknown, id: string): MusicPlaylist | null {
  const data = asRecord(value);
  if (data?.id !== id || typeof data.name !== "string" || !Array.isArray(data.songIds)) return null;
  const name = data.name.trim();
  if (nameProblem(name, 1, 24) !== null) return null;
  const songIds = [...new Set(data.songIds.filter(isMusicId))].slice(0, 256);
  return { id, name, songIds, coverId: isMusicId(data.coverId) ? data.coverId : null };
}

function newer(candidate: MusicPlaylistEdit, prior: MusicPlaylistEdit): boolean {
  if (candidate.at !== prior.at) return candidate.at > prior.at;
  if (candidate.playlist === null) return prior.playlist !== null;
  if (prior.playlist === null) return false;
  return JSON.stringify(candidate.playlist) > JSON.stringify(prior.playlist);
}

export function mergeMusicPlaylistEdits(...sources: unknown[]): MusicPlaylistEdit[] {
  const edits = new Map<string, MusicPlaylistEdit>();
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const candidate of source) {
      const row = asRecord(candidate);
      if (!row || !isMusicId(row.id) || typeof row.at !== "number" || !Number.isSafeInteger(row.at) || row.at < 0)
        continue;
      const playlist = readPlaylist(row.playlist, row.id);
      if (playlist === null && (row.playlist !== null || row.id === "my-mix")) continue;
      const edit = { id: row.id, at: row.at, playlist };
      const prior = edits.get(row.id);
      if (!prior || newer(edit, prior)) edits.set(row.id, edit);
    }
  }
  return [...edits.values()].sort((a, b) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1));
}
