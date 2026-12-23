import { beforeEach, describe, expect, test, vi } from "vitest";
import { storage } from "wxt/utils/storage";

import { configurationService } from "@/services/configuration-service";
import { favoritesService } from "@/services/favorites-service";
import { quickDomainsService } from "@/services/quick-domains-service";
import { settingsService } from "@/services/settings-service";
import { parseConfigFile } from "@/utils/config-validation";
import { getDefaultSettings } from "@/utils/settings-schema";

beforeEach(() => storage.setItem("session:firstSyncAt", 0));

describe("configurationService sync", () => {
  test("records the save and reports the data as synced", async () => {
    await favoritesService.addToFavorites("a");
    expect(await configurationService.isDataSynced()).toBe(false);

    await configurationService.syncData();
    expect(await configurationService.isDataSynced()).toBe(true);
    expect((await configurationService.getSyncStatus()).syncedAt).toEqual(expect.any(Number));
  });

  test("ignores the key order of the synced copy", async () => {
    await settingsService.set("nostalgiaMode", true);
    await configurationService.syncData();
    const synced = (await storage.getItem("sync:settings")) as Record<string, unknown>;
    await storage.setItem(
      "sync:settings",
      Object.fromEntries(Object.entries(synced).toSorted(([a], [b]) => a.localeCompare(b))),
    );
    expect(await configurationService.isDataSynced()).toBe(true);
  });

  test("does not rewrite unchanged data to the sync storage", async () => {
    await favoritesService.addToFavorites("a");
    await configurationService.syncData();
    let writes = 0;
    const stop = storage.watch("sync:projectOrder", () => writes++);
    await configurationService.syncData();
    stop();
    expect(writes).toBe(0);
  });

  test("records the failed part and keeps the last successful save", async () => {
    await configurationService.syncData();
    const { syncedAt } = await configurationService.getSyncStatus();
    vi.spyOn(favoritesService, "sync").mockRejectedValue(
      new Error("QUOTA_BYTES_PER_ITEM quota exceeded"),
    );

    await expect(configurationService.syncData()).rejects.toThrow("QUOTA_BYTES_PER_ITEM");
    expect(await configurationService.getSyncStatus()).toEqual({
      syncedAt,
      error: { part: "favorites", message: "QUOTA_BYTES_PER_ITEM quota exceeded" },
    });
  });

  test("leaves the status as is while the synced copy is incomplete", async () => {
    await configurationService.syncData();
    const status = await configurationService.getSyncStatus();
    await storage.setItem("sync:projectOrder", ["not-received"]);
    vi.spyOn(Date, "now").mockReturnValue(status.syncedAt! + 1);

    await configurationService.syncData();
    expect(await configurationService.getSyncStatus()).toEqual(status);
    expect(await configurationService.isDataSynced()).toBe(false);
  });

  test("a new browser takes the account data and never writes its defaults there", async () => {
    await configurationService.syncData();
    expect(await storage.getItem("sync:settings")).toBeNull();
    expect(await storage.getItem("sync:quickDomains")).toBeNull();

    const mine = { id: "mine", name: "Mine", domain: "[]", sequence: 0 };
    await storage.setItem("sync:settings", { ...getDefaultSettings(), enableDebugMode: "assets" });
    await storage.setItem("sync:quickDomains", [mine]);
    await configurationService.syncData();
    expect(await settingsService.get("enableDebugMode")).toBe("assets");
    expect(await quickDomainsService.get()).toEqual([mine]);
  });

  test("keeps the unsynced local changes and applies those of another browser", async () => {
    await settingsService.set("enableDebugMode", "1");
    await quickDomainsService.set([{ id: "a", name: "A", domain: "[]", sequence: 0 }]);
    await configurationService.syncData();
    await configurationService.syncData();

    await settingsService.set("nostalgiaMode", true);
    await quickDomainsService.addQuickDomain({ name: "Local", domain: "[]" });
    const settings = (await storage.getItem("sync:settings")) as object;
    await storage.setItem("sync:settings", { ...settings, enableDebugMode: "assets" });
    await storage.setItem("sync:quickDomains", [
      { id: "remote", name: "Remote", domain: "[]", sequence: 0 },
      { id: "a", name: "A2", domain: "[]", sequence: 1 },
    ]);
    await configurationService.syncData();

    expect(await settingsService.getSettings()).toMatchObject({
      nostalgiaMode: true,
      enableDebugMode: "assets",
    });
    const domains = await quickDomainsService.get();
    expect(domains.map(({ name }) => name).toSorted()).toEqual(["A2", "Local", "Remote"]);
    expect(domains.map(({ sequence }) => sequence)).toEqual([0, 1, 2]);
    expect(await configurationService.isDataSynced()).toBe(true);
  });

  test("keeps a setting that an older version dropped from the synced copy", async () => {
    await settingsService.set("nostalgiaMode", true);
    await configurationService.syncData();
    const { nostalgiaMode: _dropped, ...settings } = (await storage.getItem("sync:settings")) as {
      nostalgiaMode: boolean;
    };
    await storage.setItem("sync:settings", { ...settings, enableDebugMode: "1" });
    await configurationService.syncData();
    expect(await settingsService.getSettings()).toMatchObject({
      nostalgiaMode: true,
      enableDebugMode: "1",
    });
  });

  test("startup, install and alarm syncs run one after the other", async () => {
    await favoritesService.addToFavorites("a");
    const set = vi.spyOn(browser.storage.sync, "set");
    await Promise.all([1, 2, 3].map(() => configurationService.syncData()));
    expect(set).toHaveBeenCalledTimes(1);
  });

  test("reports a change as pending until the first write of the session", async () => {
    await storage.removeItem("session:firstSyncAt");
    await favoritesService.addToFavorites("a");
    await configurationService.syncData();
    expect(await configurationService.getSyncStatus()).toEqual({});
    expect(await configurationService.isDataSynced()).toBe(false);
  });

  test("the local value wins when both browsers changed the same setting", async () => {
    await settingsService.set("enableDebugMode", "1");
    await configurationService.syncData();
    const settings = (await storage.getItem("sync:settings")) as object;
    await storage.setItem("sync:settings", { ...settings, enableDebugMode: "assets" });
    await settingsService.set("enableDebugMode", "assets,tests");
    await configurationService.syncData();
    expect(await settingsService.get("enableDebugMode")).toBe("assets,tests");
  });
});

describe("backups", () => {
  const importFile = async (file: unknown) => {
    const result = parseConfigFile(JSON.parse(JSON.stringify(file)));
    if (!result.valid) throw new Error(result.message);
    await configurationService.importConfiguration(result.config);
  };

  test("restores what was exported", async () => {
    const favorites = [
      { name: "b", displayName: "B", links: [{ name: "Runbot", url: "https://runbot.test" }] },
      { name: "a", taskLink: "https://odoo.com/1" },
    ];
    await favoritesService.set(favorites);
    const backup = await configurationService.exportConfiguration();
    expect(backup.favorites).toEqual(favorites);

    await configurationService.syncData();
    await favoritesService.set([{ name: "other" }]);
    await importFile(backup);
    expect(await favoritesService.get()).toEqual(favorites);
    expect(await storage.getItem("sync:projectOrder")).toEqual(["b", "a"]);
  });

  test("replaces the favorites with those of an old backup, in their order", async () => {
    await favoritesService.set([{ name: "other" }]);
    await configurationService.syncData();
    await importFile({
      favorites: [
        { name: "a", display_name: "a", sequence: 1, task_link: "https://odoo.com/1" },
        { name: "b", display_name: "B", sequence: 0, task_link: "" },
      ],
    });
    expect(await favoritesService.get()).toEqual([
      { name: "b", displayName: "B" },
      { name: "a", taskLink: "https://odoo.com/1" },
    ]);
    expect(await storage.getItem("sync:project:other")).toBeNull();
  });
});
