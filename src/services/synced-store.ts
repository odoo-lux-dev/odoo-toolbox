import { type StorageItemKey, storage } from "wxt/utils/storage";

import { sameValue } from "@/utils/three-way-merge";

interface StoreAreaOptions<T> {
  init: () => T;
  version?: number;
  migrations?: Record<number, (oldValue: any) => any>;
}

interface StoreOptions<T> extends StoreAreaOptions<T> {
  /** Applied to every value read, written or watched (ordering, deduplication, limits...). */
  normalize?: (value: T) => T;
}

/**
 * Typed `local:` storage item whose values always go through `normalize`.
 */
export const createStore = <T>(key: string, options: StoreOptions<T>) => {
  const normalize = options.normalize ?? ((value: T) => value);
  const item = storage.defineItem<T>(<StorageItemKey>`local:${key}`, {
    init: options.init,
    version: options.version ?? 1,
    migrations: options.migrations,
  });

  return {
    get: async (): Promise<T> => normalize(await item.getValue()),
    set: (value: T): Promise<void> => item.setValue(normalize(value)),
    watch: (callback: (value: T) => void): (() => void) =>
      item.watch((value) => callback(normalize(value ?? options.init()))),
  };
};

interface SyncedCopy<T> {
  value: T;
  /** False while a part is missing, e.g. when the browser has not received all of it yet. */
  complete: boolean;
}

interface SyncArea<T> {
  /** `undefined` when the account holds nothing. */
  read: (base: T) => Promise<SyncedCopy<T> | undefined>;
  write: (value: T, previous: T | undefined) => Promise<void>;
}

export const createSyncItem = <T>(
  key: string,
  options: Pick<StoreOptions<T>, "version" | "migrations"> & {
    parse: (stored: T, base: T) => T;
  },
): SyncArea<T> => {
  // No `init`: it would write the defaults of a new browser before the account data arrives.
  const item = storage.defineItem<T>(<StorageItemKey>`sync:${key}`, {
    version: options.version ?? 1,
    migrations: options.migrations,
  });
  return {
    read: async (base) => {
      const value = await item.getValue();
      return value === null ? undefined : { value: options.parse(value, base), complete: true };
    },
    write: (value) => item.setValue(value),
  };
};

interface SyncOptions<T> {
  init: () => T;
  area: SyncArea<T>;
  merge: (base: T, local: T, remote: T) => T;
  /** Rebuilds a copy that stays incomplete: what is missing from it was not removed. */
  repair?: (base: T, local: T, remote: T) => T;
}

const REPAIR_DELAY_MS = 10 * 60 * 1000;

// When Chrome starts syncing, shortly after the browser starts, it replaces `sync:` with the
// data of the account: a value written before that would vanish without an error.
const FIRST_WRITE_DELAY_MS = 2 * 60 * 1000;

/** True once `delay` has passed since the first call with this key in the browser session. */
const hasWaited = async (key: string, delay: number): Promise<boolean> => {
  const since = await storage.getItem<number>(`session:${key}`);
  if (since === null) await storage.setItem(`session:${key}`, Date.now());
  return since !== null && Date.now() - since >= delay;
};

/**
 * The extension only works on the local copy. `sync` compares it and the synced one with the last
 * value they shared, to tell which side changed.
 */
export const createSyncedStore = <T>(
  key: string,
  local: ReturnType<typeof createStore<T>>,
  { init, area, merge, repair = merge }: SyncOptions<T>,
) => {
  const baseKey: StorageItemKey = `local:${key}SyncBase`;
  const incompleteSinceKey = `${key}IncompleteSince`;

  const readBase = async (): Promise<T> => (await storage.getItem<T>(baseKey)) ?? init();

  const mergeCopies = (base: T, current: T, remote: SyncedCopy<T>): T => {
    if (!remote.complete) return repair(base, current, remote.value);
    if (sameValue(current, base)) return remote.value;
    if (sameValue(remote.value, base)) return current;
    return merge(base, current, remote.value);
  };

  /** False when the exchange is not over: incomplete synced copy, or write to do later. */
  const sync = async (): Promise<boolean> => {
    const base = await readBase();
    const remote = await area.read(base);
    if (!remote || remote.complete) await storage.removeItem(`session:${incompleteSinceKey}`);
    else if (!(await hasWaited(incompleteSinceKey, REPAIR_DELAY_MS))) return false;

    const current = await local.get();
    const merged = remote ? mergeCopies(base, current, remote) : current;
    if (!sameValue(merged, current)) {
      const editedMeanwhile = !sameValue(await local.get(), current);
      if (editedMeanwhile) return sync();
      await local.set(merged);
    }
    if (remote?.complete && !sameValue(remote.value, base)) {
      await storage.setItem(baseKey, remote.value);
    }

    const canWrite = await hasWaited("firstSyncAt", FIRST_WRITE_DELAY_MS);
    const synced = remote
      ? remote.complete && sameValue(merged, remote.value)
      : sameValue(merged, init());
    if (synced) return true;
    if (!canWrite) return false;
    await area.write(merged, remote?.value);
    await storage.setItem(baseKey, merged);
    return true;
  };

  const isSynced = async (): Promise<boolean> => {
    const remote = await area.read(await readBase());
    if (remote && !remote.complete) return false;
    return sameValue(await local.get(), remote ? remote.value : init());
  };

  return { ...local, sync, isSynced };
};
