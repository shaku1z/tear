/**
 * Shared loader for code that is fetched on first use instead of at startup.
 *
 * One loader per module: concurrent callers share one request, a failed request
 * is forgotten so the next call retries, and a caller that needs the module
 * synchronously (`loaded`) gets a plain error if no one awaited `ensure` first.
 *
 * To defer another module: declare a `lazySlot` next to the code that uses it, and add one
 * row for it to the table in `src/app/shell/deferred-modules.ts`, which names where it is
 * fetched from and whether it is fetched ahead on an idle menu.
 */
export type LazyStatus = "idle" | "loading" | "ready" | "failed";

export interface LazyModule<Module> {
  /** Starts the request if needed; rejects with `failureMessage` when it fails. */
  ensure(): Promise<Module>;
  /** The module, for synchronous code started by a caller that awaited `ensure`. */
  loaded(): Module;
  status(): LazyStatus;
}

export class LazyModuleUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LazyModuleUnavailable";
  }
}

export function loadOnce<Module>(load: () => Promise<Module>, failureMessage: string): LazyModule<Module> {
  let module: Module | undefined;
  let pending: Promise<Module> | undefined;
  let failed = false;
  return {
    ensure() {
      if (module !== undefined) return Promise.resolve(module);
      failed = false;
      pending ??= load().then(
        (value) => {
          module = value;
          pending = undefined;
          return value;
        },
        () => {
          pending = undefined;
          failed = true;
          throw new LazyModuleUnavailable(failureMessage);
        },
      );
      return pending;
    },
    loaded() {
      if (module === undefined) throw new LazyModuleUnavailable("This code has not finished loading yet.");
      return module;
    },
    status() {
      if (module !== undefined) return "ready";
      if (pending !== undefined) return "loading";
      return failed ? "failed" : "idle";
    },
  };
}

/**
 * Fetches a code chunk by its address, so that a fetch that failed can be tried again. Some browsers
 * (Chromium 149 among them) remember a failed `import()` of an address for the life of the page and fail
 * every later `import()` of it at once, without asking the network. Here the first try uses the chunk's
 * own address; after a failure, the next try asks for the same address once more (a browser that does
 * not remember failures fetches it) and then for the address with `?retry=N` added, which no browser has
 * seen. A chunk is fetched under a new address only after its own address failed, so no chunk that has
 * loaded is ever loaded twice. The build sends every dynamic chunk import through the importer the
 * entry point installs (`vite.config.ts`, `retryableChunkImports`).
 */
export function createChunkImporter(
  load: (address: string) => Promise<unknown>,
): (address: string) => Promise<unknown> {
  const failures = new Map<string, number>();
  return async (address) => {
    const failed = failures.get(address);
    if (failed === undefined) {
      try {
        return await load(address);
      } catch (error) {
        failures.set(address, 1);
        throw error;
      }
    }
    try {
      return await load(address);
    } catch {
      // This browser remembers the failure; ask for an address it has not seen.
    }
    try {
      return await load(`${address}${address.includes("?") ? "&" : "?"}retry=${String(failed)}`);
    } catch (error) {
      failures.set(address, failed + 1);
      throw error;
    }
  };
}

/** A lazy module whose source is named later, by whoever owns the bundle (`install`). */
export interface LazyModuleSlot<Module> extends LazyModule<Module> {
  install(load: () => Promise<Module>): void;
}

export function lazySlot<Module>(failureMessage: string): LazyModuleSlot<Module> {
  let lazy: LazyModule<Module> | undefined;
  const installed = (): LazyModule<Module> => {
    if (lazy === undefined) throw new LazyModuleUnavailable("This code has not been set up.");
    return lazy;
  };
  return {
    install(load) {
      lazy = loadOnce(load, failureMessage);
    },
    ensure: () => installed().ensure(),
    loaded: () => installed().loaded(),
    status: () => (lazy === undefined ? "idle" : lazy.status()),
  };
}

/**
 * For a screen action that needs the module now. Answers `true` when it is there. When it is not, says
 * `waitMessage` through `announce`, waits, and answers `true`; if the fetch fails it announces the plain
 * failure message once and answers `false`, so the player can simply try again.
 */
export async function lazyModuleReady(
  module: LazyModule<unknown>,
  announce: (message: string) => void,
  waitMessage: string,
): Promise<boolean> {
  if (module.status() === "ready") return true;
  announce(waitMessage);
  try {
    await module.ensure();
    return true;
  } catch (error) {
    announce(error instanceof Error ? error.message : "This code is unavailable.");
    return false;
  }
}
