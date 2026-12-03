/**
 * The IndexedDB database earlier versions kept their recordings in (`EARLIER_DATABASE`), which this version
 * cannot play. The REPLAYS notice (earlier-replays.ts) counts the recordings in it, DOWNLOAD ALL puts every
 * store's rows in its file as they were kept, and CONTINUE deletes the database. Nothing else opens it.
 *
 * - **Never created:** it is opened without a version. Where it does not exist the open's upgrade is
 *   aborted, so reading it leaves no empty database behind.
 * - **One recording per manifest:** the `manifests` store holds one row per recording; the other stores
 *   (chunks, indexes, journals and the rest) are parts of those recordings.
 * - **Never throws:** a database that cannot be opened or read counts as none.
 */

/** The database's name, as earlier versions created it. */
export const EARLIER_DATABASE = "tear-ghost-v3";
const RECORDINGS_STORE = "manifests";

/** Every store's rows, keyed as kept. */
export type EarlierDatabaseContents = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

export interface EarlierRecordingDatabase {
  /** How many recordings it holds; 0 when it does not exist or cannot be read. */
  readonly count: () => Promise<number>;
  /** Every store's rows as kept (text that is JSON parsed); null when it does not exist or cannot be read. */
  readonly contents: () => Promise<EarlierDatabaseContents | null>;
  /** Deletes it. False when the browser refused, or another tab still has it open. */
  readonly remove: () => Promise<boolean>;
}

/** The parts of IndexedDB this module uses. */
export type EarlierDatabaseFactory = Pick<IDBFactory, "open" | "deleteDatabase">;

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB request failed"));
    };
  });
}

/** Opens the database when it exists; null otherwise, and never creates it. */
function openExisting(factory: EarlierDatabaseFactory): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(EARLIER_DATABASE);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      // Version 0 to 1: the database did not exist. Aborting the upgrade leaves none behind.
      request.transaction?.abort();
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      resolve(null);
    };
  });
}

async function withDatabase<T>(
  factory: EarlierDatabaseFactory,
  read: (database: IDBDatabase) => Promise<T>,
): Promise<T | null> {
  const database = await openExisting(factory);
  if (database === null) return null;
  try {
    return await read(database);
  } catch {
    return null;
  } finally {
    database.close();
  }
}

function parsed(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** The earlier recordings' database in this browser; with no IndexedDB, one that holds nothing. */
export function earlierRecordingDatabase(factory: EarlierDatabaseFactory | null | undefined): EarlierRecordingDatabase {
  if (factory === null || factory === undefined)
    return Object.freeze({
      count: () => Promise.resolve(0),
      contents: () => Promise.resolve(null),
      remove: () => Promise.resolve(true),
    });
  return Object.freeze({
    count: async () =>
      (await withDatabase(factory, (database) =>
        database.objectStoreNames.contains(RECORDINGS_STORE)
          ? settle(database.transaction(RECORDINGS_STORE, "readonly").objectStore(RECORDINGS_STORE).count())
          : Promise.resolve(0),
      )) ?? 0,
    contents: () =>
      withDatabase(factory, async (database) => {
        const names = [...database.objectStoreNames];
        if (names.length === 0) return Object.freeze({});
        const transaction = database.transaction(names, "readonly");
        // Every request is made before any is awaited, so the transaction stays open until all are answered.
        const reads = names.map((name) => {
          const store = transaction.objectStore(name);
          return Promise.all([settle(store.getAllKeys()), settle(store.getAll())]);
        });
        const answered = await Promise.all(reads);
        const stores: Record<string, Readonly<Record<string, unknown>>> = {};
        for (const [index, name] of names.entries()) {
          const [keys, values] = answered[index] ?? [[], []];
          const rows: Record<string, unknown> = {};
          // A key that is not a string (a number, a date, an array of parts) is written as its JSON text.
          for (const [row, key] of keys.entries())
            rows[typeof key === "string" ? key : JSON.stringify(key)] = parsed(values[row]);
          stores[name] = Object.freeze(rows);
        }
        return Object.freeze(stores);
      }),
    remove: () =>
      new Promise<boolean>((resolve) => {
        try {
          const request = factory.deleteDatabase(EARLIER_DATABASE);
          request.onsuccess = () => {
            resolve(true);
          };
          request.onerror = () => {
            resolve(false);
          };
          // Another tab of an earlier version has it open: the deletion waits for that tab, so say it did not happen.
          request.onblocked = () => {
            resolve(false);
          };
        } catch {
          resolve(false);
        }
      }),
  });
}
