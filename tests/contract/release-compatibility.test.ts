// Release compatibility: every build must still read what an earlier release wrote to a player's
// browser. Each folder under tests/fixtures/releases/ holds one release's storage, exported from that
// release's own build (how: docs/RELEASE_COMPATIBILITY.md), plus the facts this test checks.
// What is promised is written in docs/RELEASE_COMPATIBILITY.md; this file tests exactly that.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createProfileStore } from "../../src/persistence/profile-store";
import { migrateAudioSettings } from "../../src/persistence/audio-settings";
import { migrateMetaData } from "../../src/gameplay/progression/meta";
import { BestScoreRepository } from "../../src/gameplay/scoring/best-scores";
import {
  EARLIER_REPLAYS_FORMAT,
  clearEarlierReplays,
  earlierReplayKeys,
  earlierReplaysFile,
} from "../../src/app/replay/earlier-replays";
import { EARLIER_DATABASE, earlierRecordingDatabase } from "../../src/app/replay/earlier-recording-database";
import { fakeIndexedDb, type FakeStores } from "../support/fake-indexed-db";

const RELEASES = join(import.meta.dirname, "..", "fixtures", "releases");

interface ReleaseExpectations {
  readonly release: string;
  readonly commit: string;
  readonly profile: Readonly<{ shards: number; runs: number; coinsEarned: number; modes: readonly string[] }>;
  readonly settings: Readonly<Record<string, number | boolean>>;
  readonly meta: Readonly<{ lifetimeEarned: number; lifetimeSpent: number }>;
  readonly best: Readonly<{ mode: string; difficulty: string; wave: number; score: number }>;
  readonly localReplays: readonly Readonly<{ id: string; authoritativeTick: number; authoritativeStateHash: string }>[];
  readonly ghostCapsules: readonly Readonly<{ id: string; chunks: number; maxTick: number; buildRevision: string }>[];
}

interface ExportedStorage {
  readonly localStorage: Readonly<Record<string, string>>;
  readonly indexedDB: Readonly<
    Record<string, { readonly stores: Readonly<Record<string, readonly { key: string; value: string }[]>> }>
  >;
}

function memoryStore(initial: Readonly<Record<string, string>>) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: (key: string): string | null => values.get(key) ?? null,
    set: (key: string, value: string): void => {
      values.set(key, value);
    },
  };
}

/** A kept value as the earlier-replays file writes it: JSON text parsed, anything else as it was. */
function asJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value));
  } catch {
    return JSON.stringify(value);
  }
}

const releases = readdirSync(RELEASES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe("release compatibility fixtures", { timeout: 60_000 }, () => {
  it("has the previous and the current production release", () => {
    expect(releases).toContain("2026-08-30-9e7d6a70");
    expect(releases).toContain("2026-11-13-84761549");
  });

  for (const release of releases) {
    const folder = join(RELEASES, release);
    const expected = JSON.parse(readFileSync(join(folder, "expected.json"), "utf8")) as ReleaseExpectations;
    const storage = JSON.parse(readFileSync(join(folder, "storage.json"), "utf8")) as ExportedStorage;

    describe(release, () => {
      it("loads the profile, keeping its progress", () => {
        const store = memoryStore(storage.localStorage);
        const profile = createProfileStore({
          store,
          getAchievements: () => undefined,
          getMeta: () => undefined,
          writerId: () => "release-compatibility",
        });
        const data = profile.load();
        expect(data.shards).toBe(expected.profile.shards);
        expect((data.stats as Record<string, unknown>).runs).toBe(expected.profile.runs);
        expect((data.stats as Record<string, unknown>).coinsEarned).toBe(expected.profile.coinsEarned);
        expect(Object.keys(data.modes).sort()).toEqual([...expected.profile.modes].sort());
      });

      it("keeps the audio settings", () => {
        const settings = migrateAudioSettings(JSON.parse(storage.localStorage.tear_settings ?? "{}"));
        for (const [key, value] of Object.entries(expected.settings))
          expect((settings as unknown as Record<string, unknown>)[key], key).toBe(value);
      });

      it("keeps coins earned and spent", () => {
        const meta = migrateMetaData(JSON.parse(storage.localStorage.tear_meta ?? "{}"));
        expect(meta.lifetimeEarned).toBe(expected.meta.lifetimeEarned);
        expect(meta.lifetimeSpent).toBe(expected.meta.lifetimeSpent);
      });

      it("keeps the best score", () => {
        const best = new BestScoreRepository(memoryStore(storage.localStorage)).read(
          expected.best.mode,
          expected.best.difficulty,
        );
        expect(best.wave).toBe(expected.best.wave);
        expect(best.score).toBe(expected.best.score);
      });

      it("offers every saved local replay to save to a file, then removes only them", () => {
        const store = memoryStore(storage.localStorage);
        const keys = earlierReplayKeys(store);
        for (const replay of expected.localReplays) expect(keys, replay.id).toContain(`tear_vault_${replay.id}`);
        const file = JSON.parse(new TextDecoder().decode(earlierReplaysFile(store, keys))) as {
          format: string;
          recordings: Record<string, Record<string, unknown>>;
        };
        expect(file.format).toBe(EARLIER_REPLAYS_FORMAT);
        for (const replay of expected.localReplays) {
          const recording = file.recordings[`tear_vault_${replay.id}`];
          expect(recording?.authoritativeTick, replay.id).toBe(replay.authoritativeTick);
          expect(recording?.authoritativeStateHash, replay.id).toBe(replay.authoritativeStateHash);
        }
        const before = new Map(store.values);
        expect(clearEarlierReplays(store, keys)).toBe(true);
        expect(earlierReplayKeys(store)).toEqual([]);
        for (const [key, value] of before)
          if (!key.startsWith("tear_vault_") && !key.startsWith("tear_ghost_"))
            expect(store.values.get(key), key).toBe(value);
      });
      it("offers every recording in the earlier database to save to a file intact, then deletes the database", async () => {
        const exported = storage.indexedDB[EARLIER_DATABASE]?.stores ?? {};
        const stores: FakeStores = Object.fromEntries(
          Object.entries(exported).map(([name, rows]) => [name, new Map(rows.map((row) => [row.key, row.value]))]),
        );
        const databases = new Map([[EARLIER_DATABASE, stores]]);
        const earlier = earlierRecordingDatabase(fakeIndexedDb(databases).factory);
        expect(await earlier.count()).toBe(expected.ghostCapsules.length);
        const contents = await earlier.contents();
        const file = JSON.parse(new TextDecoder().decode(earlierReplaysFile(memoryStore({}), [], contents))) as {
          database: { name: string; stores: Record<string, Record<string, unknown>> };
        };
        expect(file.database.name).toBe(EARLIER_DATABASE);
        // Every row of every store, as kept: JSON text parsed, everything else (chunk bytes) unchanged.
        for (const [name, rows] of Object.entries(exported))
          for (const row of rows)
            expect(JSON.stringify(file.database.stores[name]?.[row.key]), row.key).toBe(asJson(row.value));
        for (const capsule of expected.ghostCapsules) {
          const manifest = file.database.stores.manifests?.[capsule.id] as {
            chunks: readonly { id: string; toTick: number }[];
            provenance: { build: { revision: string } };
          };
          expect(manifest.chunks).toHaveLength(capsule.chunks);
          expect(Math.max(...manifest.chunks.map((chunk) => chunk.toTick))).toBe(capsule.maxTick);
          expect(manifest.provenance.build.revision).toBe(capsule.buildRevision);
          for (const chunk of manifest.chunks)
            expect(file.database.stores.chunks?.[chunk.id], chunk.id).toBeTypeOf("string");
        }
        expect(await earlier.remove()).toBe(true);
        expect(databases.has(EARLIER_DATABASE)).toBe(false);
        expect(await earlier.count()).toBe(0);
      });
    });
  }
});
