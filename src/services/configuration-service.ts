import { favoritesService } from "@/services/favorites-service";
import { Logger } from "@/services/logger";
import { quickDomainsService } from "@/services/quick-domains-service";
import { settingsService } from "@/services/settings-service";
import { createStore } from "@/services/synced-store";
import type { ImportedConfig } from "@/utils/config-validation";
import { errorMessage } from "@/utils/error-message";

interface SyncedData {
  sync: () => Promise<boolean>;
  isSynced: () => Promise<boolean>;
  watch: (callback: () => void) => () => void;
}

const SYNCED_DATA = {
  settings: {
    sync: () => settingsService.sync(),
    isSynced: () => settingsService.isSynced(),
    watch: (callback) => settingsService.watchSettings(callback),
  },
  favorites: favoritesService,
  quickDomains: quickDomainsService,
} satisfies Record<string, SyncedData>;

export type SyncedPart = keyof typeof SYNCED_DATA;
const SYNCED_PARTS = Object.keys(SYNCED_DATA) as SyncedPart[];

/**
 * The browser gives no signal once the data reaches the account: `syncedAt` is only the last
 * moment the local data and `sync:` matched.
 */
export interface SyncStatus {
  syncedAt?: number;
  error?: { part: SyncedPart; message: string };
}

const syncStatus = createStore<SyncStatus>("syncStatus", { init: () => ({}) });

const syncAllParts = async (): Promise<void> => {
  const results = await Promise.allSettled(SYNCED_PARTS.map((part) => SYNCED_DATA[part].sync()));
  const failed = results.findIndex((result) => result.status === "rejected");
  if (failed === -1) {
    const allComplete = results.every((result) => result.status === "fulfilled" && result.value);
    if (allComplete) await syncStatus.set({ syncedAt: Date.now() });
    return;
  }
  const reason = (results[failed] as PromiseRejectedResult).reason;
  await syncStatus.set({
    ...(await syncStatus.get()),
    error: { part: SYNCED_PARTS[failed]!, message: errorMessage(reason, String(reason)) },
  });
  throw reason;
};

// Locked, as the background and an import from the options page can run it at once.
const syncData = (): Promise<void> => navigator.locks.request("sync-data", syncAllParts);

/** The user data as a whole (settings, favorites, quick domains): cloud sync and backups. */
export const configurationService = {
  syncData,
  getSyncStatus: syncStatus.get,

  async isDataSynced(): Promise<boolean> {
    const synced = await Promise.all(SYNCED_PARTS.map((part) => SYNCED_DATA[part].isSynced()));
    return synced.every(Boolean);
  },

  /** Calls `callback` when the local data or the sync status change. */
  watchSyncState(callback: () => void): () => void {
    const stops = [
      syncStatus.watch(callback),
      ...SYNCED_PARTS.map((part) => SYNCED_DATA[part].watch(callback)),
    ];
    return () => stops.forEach((stop) => stop());
  },

  async exportConfiguration(): Promise<Required<ImportedConfig>> {
    const [settings, favorites, quickDomains] = await Promise.all([
      settingsService.getSettings(),
      favoritesService.get(),
      quickDomainsService.get(),
    ]);
    return { settings, favorites, quickDomains };
  },

  /** Replaces the parts present in `config`, then syncs them to the browser account. */
  async importConfiguration(config: ImportedConfig): Promise<void> {
    await Promise.all([
      config.settings && settingsService.setSettings(config.settings),
      config.favorites && favoritesService.set(config.favorites),
      config.quickDomains && quickDomainsService.set(config.quickDomains),
    ]);
    await syncData();
    Logger.info("Configuration imported and synced to cloud");
  },
};
