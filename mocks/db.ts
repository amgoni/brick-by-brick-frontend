import { createSeed, type Db } from "./seed";
import { lagosDay } from "./time";

const store = globalThis as typeof globalThis & {
  __bbbMockDb?: Db;
  /** The `createSeed` the stored data was built with. */
  __bbbMockSeed?: typeof createSeed;
};

/**
 * The mock "database": the seed, built on first use and rebuilt each new
 * (Lagos) day so that "yesterday" and "due in 2 days" stay true.
 *
 * It lives on `globalThis` because in development Next re-evaluates modules
 * on every edit; a plain module variable would wipe any change made through
 * the API each time a file was saved. Editing the seed itself does rebuild
 * it: seed.ts is evaluated afresh, so its `createSeed` is a new function, and
 * data built by the old one is out of date.
 */
export function getDb(now: Date): Db {
  if (store.__bbbMockDb?.day !== lagosDay(now) || store.__bbbMockSeed !== createSeed) {
    resetDb(now);
  }
  return store.__bbbMockDb!;
}

/** Back to the seed, as if the server had just started: POST /api/__mock/reset. */
export function resetDb(now: Date): void {
  store.__bbbMockDb = createSeed(now);
  store.__bbbMockSeed = createSeed;
}
