import { createRoot, createSignal, type Accessor } from "solid-js";

import { Logger } from "@/services/logger";
import { settingsService } from "@/services/settings-service";
import type { StoredSettings } from "@/types";
import { getDefaultSettings } from "@/utils/settings-schema";

interface SettingsStore {
  settings: Accessor<StoredSettings>;
  loaded: Promise<void>;
}

let store: SettingsStore | undefined;

const getStore = (): SettingsStore => {
  store ??= createRoot(() => {
    const [settings, setSettings] = createSignal(getDefaultSettings());
    const loaded = settingsService
      .getSettings()
      .then((stored) => void setSettings(stored))
      .catch((error) => Logger.error("Failed to load the settings:", error));
    settingsService.watchSettings(setSettings);
    return { settings, loaded };
  });
  return store;
};

/** Holds the defaults until the stored settings are loaded. One store per page. */
export const useSettings = (): Accessor<StoredSettings> => getStore().settings;

export const settingsLoaded = (): Promise<void> => getStore().loaded;
