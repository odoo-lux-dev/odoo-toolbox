import { storage } from "wxt/utils/storage";

import { Logger } from "@/services/logger";
import { mergeFavorites, repairFavorites, syncedFavorites } from "@/services/synced-favorites";
import { createSyncedStore } from "@/services/synced-store";
import type { CustomLink, Favorite } from "@/types";
import { LEGACY_FAVORITES_KEY } from "@/utils/constants";
import { normalizeFavorites, parseFavorites } from "@/utils/favorites";
import { sameValue } from "@/utils/three-way-merge";

// No `init`: an absent list means that the favorites of older versions are still to migrate.
const item = storage.defineItem<Favorite[]>("local:projects");

const readLegacy = async (area: "local" | "sync") =>
  parseFavorites(await storage.getItem(`${area}:${LEGACY_FAVORITES_KEY}`));

const localFavorites = {
  get: async (): Promise<Favorite[]> => (await item.getValue()) ?? (await readLegacy("local")),
  set: (favorites: Favorite[]): Promise<void> => item.setValue(normalizeFavorites(favorites)),
  watch: (callback: (favorites: Favorite[]) => void) =>
    item.watch((favorites) => callback(favorites ?? [])),
};

const store = createSyncedStore<Favorite[]>("projects", localFavorites, {
  init: () => [],
  area: syncedFavorites,
  merge: mergeFavorites,
  repair: repairFavorites,
});

const legacySyncMerged = storage.defineItem<boolean>("local:legacyFavoritesMerged");

/**
 * The old synced list can hold projects another browser starred, and can arrive after the
 * install. It is merged once, so that the projects removed since do not come back, and no longer
 * counts once a browser wrote the new format: those not updated yet keep writing to it.
 */
const migrateLegacyFavorites = async (): Promise<void> => {
  const ignoreSynced = (await legacySyncMerged.getValue()) || (await syncedFavorites.read());
  const synced = ignoreSynced ? [] : await readLegacy("sync");
  const local = await localFavorites.get();
  if (synced.length === 0 && ((await item.getValue()) || local.length === 0)) return;

  // The local list goes last: it wins for the projects on both sides, and gives the order.
  const merged = mergeFavorites([], synced, local);
  if (!sameValue(await localFavorites.get(), local)) return migrateLegacyFavorites();
  await localFavorites.set(merged);
  if (synced.length > 0) await legacySyncMerged.setValue(true);
};

const updateFavorite = async (name: string, changes: Partial<Favorite>) => {
  const favorites = await store.get();
  await store.set(
    favorites.map((favorite) => (favorite.name === name ? { ...favorite, ...changes } : favorite)),
  );
};

/** Odoo.sh projects starred by the user. */
export const favoritesService = {
  ...store,

  async sync(): Promise<boolean> {
    await migrateLegacyFavorites();
    return store.sync();
  },

  async addToFavorites(projectName: string): Promise<void> {
    const favorites = await store.get();
    if (favorites.some((favorite) => favorite.name === projectName)) {
      Logger.info(`Project ${projectName} is already in favorites`);
      return;
    }
    await store.set([...favorites, { name: projectName }]);
  },

  async deleteFromFavorites(projectName: string): Promise<void> {
    const favorites = await store.get();
    await store.set(favorites.filter((favorite) => favorite.name !== projectName));
  },

  renameFavorite: (projectName: string, displayName: string) =>
    updateFavorite(projectName, { displayName }),

  setProjectTaskUrl: (projectName: string, taskUrl: string) =>
    updateFavorite(projectName, { taskLink: taskUrl }),

  setProjectLinks: (projectName: string, links: CustomLink[]) =>
    updateFavorite(projectName, { links }),

  reorderFavorites: (orderedFavorites: Favorite[]) => store.set(orderedFavorites),
};
