/**
 * A small fake of the IndexedDB calls that read and delete a whole database (src/app/replay/
 * earlier-recording-database.ts makes them): `open` without a version, a read-only transaction over named
 * stores, `count`, `getAllKeys` and `getAll`, and `deleteDatabase`. Each request answers on the next microtask,
 * as IndexedDB's do. Opening a database that does not exist runs an upgrade first; when the caller aborts it,
 * the open fails and nothing is created, as in a browser.
 */
import { expect } from "vitest";

/** One database: its stores, each a map of key to the value kept. */
export type FakeStores = Record<string, Map<string, unknown>>;

export interface FakeIndexedDbOptions {
  /** How `deleteDatabase` answers. */
  readonly deletion?: "ok" | "error" | "blocked";
  /** Every read request fails. */
  readonly readFails?: boolean;
}

function answer<T>(result: () => T, fails = false) {
  const request = {
    result: undefined as T | undefined,
    error: null as unknown,
    onsuccess: null as null | (() => void),
    onerror: null as null | (() => void),
  };
  queueMicrotask(() => {
    if (fails) {
      request.error = new Error("read failed");
      request.onerror?.();
      return;
    }
    request.result = result();
    request.onsuccess?.();
  });
  return request;
}

function fakeDatabase(stores: FakeStores, options: FakeIndexedDbOptions, closed: () => void) {
  return {
    objectStoreNames: Object.assign(Object.keys(stores), { contains: (name: string) => name in stores }),
    transaction: (names: string | string[]) => {
      for (const name of typeof names === "string" ? [names] : names)
        if (stores[name] === undefined) throw new Error(`no store ${name}`);
      return {
        objectStore: (name: string) => {
          const rows = stores[name] ?? new Map<string, unknown>();
          return {
            count: () => answer(() => rows.size, options.readFails),
            getAllKeys: () => answer(() => [...rows.keys()], options.readFails),
            getAll: () => answer(() => [...rows.values()], options.readFails),
          };
        },
      };
    },
    close: closed,
  };
}

/** A factory over `databases` (changed in place: a deletion removes the entry), and what was asked of it. */
export function fakeIndexedDb(databases: Map<string, FakeStores>, options: FakeIndexedDbOptions = {}) {
  const calls = { opened: [] as (number | undefined)[], created: [] as string[], closed: 0, deleted: [] as string[] };
  const factory = {
    open(name: string, version?: number) {
      expect(version).toBeUndefined();
      calls.opened.push(version);
      let aborted = false;
      const request = {
        result: undefined as unknown,
        error: null as unknown,
        transaction: {
          abort: () => {
            aborted = true;
          },
        },
        onupgradeneeded: null as null | (() => void),
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
      };
      queueMicrotask(() => {
        if (!databases.has(name)) {
          request.onupgradeneeded?.();
          if (aborted) {
            request.error = new Error("AbortError");
            request.onerror?.();
            return;
          }
          calls.created.push(name);
          databases.set(name, {});
        }
        request.result = fakeDatabase(databases.get(name) ?? {}, options, () => {
          calls.closed++;
        });
        request.onsuccess?.();
      });
      return request;
    },
    deleteDatabase(name: string) {
      calls.deleted.push(name);
      const request = {
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
        onblocked: null as null | (() => void),
      };
      queueMicrotask(() => {
        const outcome = options.deletion ?? "ok";
        if (outcome === "ok") {
          databases.delete(name);
          request.onsuccess?.();
        } else if (outcome === "error") request.onerror?.();
        else request.onblocked?.();
      });
      return request;
    },
  };
  return { factory: factory as unknown as IDBFactory, calls };
}
