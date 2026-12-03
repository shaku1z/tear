/**
 * The database earlier versions kept recordings in (src/app/replay/earlier-recording-database.ts), over the
 * IndexedDB fake in tests/support/fake-indexed-db.ts: it counts the recordings, reads every store's rows as
 * kept, deletes the database, never creates one that is missing, and answers a failure as "none" instead of
 * throwing.
 */
import { describe, expect, it } from "vitest";

import { EARLIER_DATABASE, earlierRecordingDatabase } from "../../src/app/replay/earlier-recording-database";
import { REPLAY_RECORD_DATABASE } from "../../src/replay/record-store";
import { fakeIndexedDb, type FakeIndexedDbOptions, type FakeStores } from "../support/fake-indexed-db";

const kept = (): FakeStores => ({
  manifests: new Map<string, unknown>([
    ["a", JSON.stringify({ id: "a", rootIntegrity: "1" })],
    ["b", { id: "b" }],
  ]),
  chunks: new Map<string, unknown>([["a/0", "not json {"]]),
});

function database(stores: FakeStores | undefined, options: FakeIndexedDbOptions = {}) {
  const databases = new Map<string, FakeStores>(stores === undefined ? [] : [[EARLIER_DATABASE, stores]]);
  const { factory, calls } = fakeIndexedDb(databases, options);
  return { earlier: earlierRecordingDatabase(factory), calls, databases };
}

describe("the earlier recordings' database", () => {
  it("counts one recording per manifest and closes the database", async () => {
    const { earlier, calls } = database(kept());
    await expect(earlier.count()).resolves.toBe(2);
    expect(calls.closed).toBe(1);
  });

  it("reads every store's rows as kept, parsing the ones kept as JSON text", async () => {
    await expect(database(kept()).earlier.contents()).resolves.toEqual({
      manifests: { a: { id: "a", rootIntegrity: "1" }, b: { id: "b" } },
      chunks: { "a/0": "not json {" },
    });
  });

  it("never creates a database that is missing, and counts it as none", async () => {
    const { earlier, calls, databases } = database(undefined);
    await expect(earlier.count()).resolves.toBe(0);
    await expect(earlier.contents()).resolves.toBeNull();
    expect(calls.created).toEqual([]);
    expect(databases.size).toBe(0);
  });

  it("answers a failed read as none instead of throwing", async () => {
    const { earlier, calls } = database(kept(), { readFails: true });
    await expect(earlier.count()).resolves.toBe(0);
    await expect(earlier.contents()).resolves.toBeNull();
    expect(calls.closed).toBe(2);
  });

  it("counts a database without a manifests store as none", async () => {
    await expect(database({ chunks: new Map() }).earlier.count()).resolves.toBe(0);
  });

  it.each([
    ["ok", true],
    ["error", false],
    ["blocked", false],
  ] as const)("deletes the database by name; a deletion that is %s says %s", async (deletion, removed) => {
    const { earlier, calls, databases } = database(kept(), { deletion });
    await expect(earlier.remove()).resolves.toBe(removed);
    expect(calls.deleted).toEqual([EARLIER_DATABASE]);
    expect(databases.has(EARLIER_DATABASE)).toBe(!removed);
  });

  it("deletes only the earlier database: the replay records survive, and deleting again changes nothing", async () => {
    // Plan decision 3: the earlier database goes on CONTINUE, after DOWNLOAD ALL; the records are kept.
    const records: FakeStores = {
      records: new Map<string, unknown>([
        ["index", "[]"],
        ["r1", "gzip"],
      ]),
    };
    const databases = new Map<string, FakeStores>([
      [EARLIER_DATABASE, kept()],
      [REPLAY_RECORD_DATABASE, records],
    ]);
    const { factory, calls } = fakeIndexedDb(databases);
    const earlier = earlierRecordingDatabase(factory);
    await expect(earlier.remove()).resolves.toBe(true);
    await expect(earlier.remove()).resolves.toBe(true);
    expect(calls.deleted).toEqual([EARLIER_DATABASE, EARLIER_DATABASE]);
    expect([...databases.keys()]).toEqual([REPLAY_RECORD_DATABASE]);
    expect(databases.get(REPLAY_RECORD_DATABASE)).toBe(records);
    expect([...records.records.keys()]).toEqual(["index", "r1"]);
    await expect(earlier.count()).resolves.toBe(0);
    expect(calls.created).toEqual([]);
  });

  it("holds nothing where the browser has no IndexedDB", async () => {
    const earlier = earlierRecordingDatabase(undefined);
    await expect(earlier.count()).resolves.toBe(0);
    await expect(earlier.contents()).resolves.toBeNull();
    await expect(earlier.remove()).resolves.toBe(true);
  });
});
