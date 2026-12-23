import { storeAtVersion } from "@@/tests/storage";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { storage } from "wxt/utils/storage";

import { favoritesService } from "@/services/favorites-service";
import type { Favorite } from "@/types";

const MINUTE = 60 * 1000;

const legacy = (name: string, sequence: number, changes: object = {}) => ({
  name,
  display_name: name,
  sequence,
  task_link: "",
  ...changes,
});
const names = async () => (await favoritesService.get()).map((favorite) => favorite.name);
const syncStorage = () => fakeBrowser.storage.sync.get() as Promise<Record<string, unknown>>;
const localStorage = () => fakeBrowser.storage.local.get() as Promise<Record<string, unknown>>;
const syncedNames = async () => (await syncStorage()).projectOrder;
const syncLater = async () => {
  vi.setSystemTime(Date.now() + 3 * MINUTE);
  return favoritesService.sync();
};

/** Runs `use` as another browser of the same account: same `sync:`, its own `local:`. */
const inOtherBrowser = async (local: Record<string, unknown>, use: () => Promise<unknown>) => {
  const here = await localStorage();
  await fakeBrowser.storage.local.clear();
  await fakeBrowser.storage.local.set(local);
  await use();
  const there = await localStorage();
  await fakeBrowser.storage.local.clear();
  await fakeBrowser.storage.local.set(here);
  return there;
};

const failOnce = (method: "set" | "remove", message = "QUOTA_BYTES quota exceeded") =>
  vi.spyOn(fakeBrowser.storage.sync, method).mockRejectedValueOnce(new Error(message));

vi.useFakeTimers({ toFake: ["Date"] });

const browserStarted = (minutesAgo: number) =>
  storage.setItem("session:firstSyncAt", Date.now() - minutesAgo * MINUTE);

beforeEach(() => browserStarted(5));

describe("favoritesService", () => {
  test("adds a project once, last, and reorders", async () => {
    for (const name of ["a", "b", "a"]) await favoritesService.addToFavorites(name);
    expect(await names()).toEqual(["a", "b"]);

    await favoritesService.reorderFavorites((await favoritesService.get()).toReversed());
    expect(await names()).toEqual(["b", "a"]);
  });

  test("stores only what the user customized", async () => {
    const links = [{ name: "Runbot", url: "https://runbot.example.com" }];
    await favoritesService.addToFavorites("a");
    await favoritesService.setProjectLinks("a", links);
    await favoritesService.renameFavorite("a", "Project A");
    await favoritesService.setProjectTaskUrl("a", "https://odoo.com/{{task_id}}");
    expect(await favoritesService.get()).toEqual([
      { name: "a", displayName: "Project A", taskLink: "https://odoo.com/{{task_id}}", links },
    ]);

    await favoritesService.renameFavorite("a", "a");
    await favoritesService.setProjectTaskUrl("a", "");
    expect(await favoritesService.get()).toEqual([{ name: "a", links }]);
  });
});

describe("migration of starredProjects", () => {
  test("keeps the displayed order and every customization", async () => {
    const links = [{ name: "Runbot", url: "https://runbot.example.com" }];
    const stored = [
      legacy("c", 2, { display_name: "Third" }),
      legacy("a", 0, { task_link: "https://odoo.com/1" }),
      legacy("b", 1, { links }),
    ];
    await storage.setItem("local:starredProjects", stored);
    const expected = [
      { name: "a", taskLink: "https://odoo.com/1" },
      { name: "b", links },
      { name: "c", displayName: "Third" },
    ];
    expect(await favoritesService.get()).toEqual(expected);

    await favoritesService.sync();
    expect(await storage.getItem("local:projects")).toEqual(expected);
    expect(await syncStorage()).toEqual({
      projectOrder: ["a", "b", "c"],
      "project:a": { taskLink: "https://odoo.com/1" },
      "project:b": { links },
      "project:c": { displayName: "Third" },
    });
    expect(await storage.getItem("local:starredProjects")).toEqual(stored);
  });

  test("keeps the last duplicate, at the place it was displayed", async () => {
    await storage.setItem("local:starredProjects", [
      legacy("a", 0),
      legacy("b", 1, { display_name: "old" }),
      legacy("c", 1),
      legacy("b", 1, { display_name: "new" }),
    ]);
    expect(await favoritesService.get()).toEqual([
      { name: "a" },
      { name: "b", displayName: "new" },
      { name: "c" },
    ]);
  });

  test("keeps the stored order of equal or missing sequences", async () => {
    const withoutSequence = (name: string) => ({ name, display_name: name });
    await storage.setItem("local:starredProjects", [
      legacy("z", 3),
      legacy("m", 3),
      legacy("a", 3),
    ]);
    expect(await names()).toEqual(["z", "m", "a"]);

    await storage.setItem("local:starredProjects", ["z", "m", "a"].map(withoutSequence));
    expect(await names()).toEqual(["z", "m", "a"]);

    await storage.setItem("local:starredProjects", [
      withoutSequence("z"),
      legacy("m", 0),
      withoutSequence("a"),
    ]);
    expect(await names()).toEqual(["z", "m", "a"]);
  });

  test("migrates an empty list, and a browser without any data", async () => {
    await favoritesService.sync();
    expect(await names()).toEqual([]);
    expect(await syncStorage()).toEqual({});

    await storage.setItem("local:starredProjects", []);
    await favoritesService.sync();
    expect(await names()).toEqual([]);
  });

  test.each([
    { version: 1, stored: ["beta", "alpha"] },
    {
      version: 2,
      stored: [
        { name: "beta", display_name: "beta", sequence: 1 },
        { name: "alpha", display_name: "alpha", sequence: 0 },
      ],
    },
    { version: 3, stored: [legacy("beta", 1), legacy("alpha", 0)] },
  ])("reads the synced favorites of version $version", async ({ version, stored }) => {
    await storeAtVersion("sync:starredProjects", stored, version);
    await favoritesService.sync();
    expect(await favoritesService.get()).toEqual([{ name: "alpha" }, { name: "beta" }]);
    expect(await syncedNames()).toEqual(["alpha", "beta"]);
    expect(await storage.getItem("sync:starredProjects")).toEqual(stored);
  });

  test("adds the projects another browser synced after the local ones", async () => {
    await storage.setItem("local:starredProjects", [
      legacy("b", 0, { display_name: "Local" }),
      legacy("a", 1),
    ]);
    await storeAtVersion(
      "sync:starredProjects",
      [legacy("a", 0), legacy("x", 1), legacy("b", 2, { display_name: "Synced" })],
      3,
    );
    await favoritesService.sync();
    expect(await favoritesService.get()).toEqual([
      { name: "b", displayName: "Local" },
      { name: "a" },
      { name: "x" },
    ]);
  });

  test("resumes after an interruption at each write", async () => {
    await storage.setItem("local:starredProjects", [legacy("b", 0), legacy("a", 1)]);
    await storeAtVersion("sync:starredProjects", [legacy("b", 0)], 3);

    vi.spyOn(fakeBrowser.storage.local, "set").mockRejectedValueOnce(new Error("interrupted"));
    await expect(favoritesService.sync()).rejects.toThrow("interrupted");
    expect(await names()).toEqual(["b", "a"]);

    failOnce("set", "interrupted");
    await expect(favoritesService.sync()).rejects.toThrow("interrupted");
    expect(await names()).toEqual(["b", "a"]);
    expect(await syncedNames()).toBeUndefined();

    await favoritesService.sync();
    expect(await names()).toEqual(["b", "a"]);
    expect(await syncedNames()).toEqual(["b", "a"]);
  });

  test("does nothing the second time, whatever old versions write since", async () => {
    await storage.setItem("local:starredProjects", [legacy("a", 0), legacy("b", 1)]);
    await favoritesService.sync();
    await favoritesService.deleteFromFavorites("a");
    await favoritesService.sync();
    await storeAtVersion("sync:starredProjects", [legacy("a", 0), legacy("old", 1)], 3);

    const set = vi.spyOn(fakeBrowser.storage.sync, "set");
    await syncLater();
    expect(await names()).toEqual(["b"]);
    expect(set).not.toHaveBeenCalled();
  });

  test("migrates synced favorites that arrive after the install, only once", async () => {
    await favoritesService.sync();
    await favoritesService.addToFavorites("new");
    await storage.removeItem("session:firstSyncAt");
    await storeAtVersion("sync:starredProjects", [legacy("a", 0), legacy("b", 1)], 3);
    await favoritesService.sync();
    expect((await names()).toSorted()).toEqual(["a", "b", "new"]);

    await favoritesService.deleteFromFavorites("a");
    await favoritesService.sync();
    expect((await names()).toSorted()).toEqual(["b", "new"]);
  });

  test("does not lose a project starred before the first sync", async () => {
    await storage.setItem("local:starredProjects", [legacy("b", 0), legacy("a", 1)]);
    await favoritesService.addToFavorites("new");
    await favoritesService.sync();
    expect(await names()).toEqual(["b", "a", "new"]);
  });
});

describe("a second browser updated later", () => {
  test("keeps what the first one wrote and adds its own projects", async () => {
    await storage.setItem("local:starredProjects", [legacy("a", 0), legacy("b", 1)]);
    await favoritesService.sync();
    await favoritesService.renameFavorite("a", "First browser");
    await favoritesService.addToFavorites("only-first");
    await syncLater();

    await inOtherBrowser(
      {
        starredProjects: [
          legacy("b", 0, { task_link: "https://odoo.com/2" }),
          legacy("only-second", 1),
          legacy("a", 2),
        ],
      },
      () => favoritesService.sync(),
    );

    await syncLater();
    expect(await favoritesService.get()).toEqual([
      { name: "a", displayName: "First browser" },
      { name: "b", taskLink: "https://odoo.com/2" },
      { name: "only-second" },
      { name: "only-first" },
    ]);
  });

  test("writes nothing before the account data arrives, then adds its projects", async () => {
    await favoritesService.set([{ name: "a", displayName: "First browser" }, { name: "c" }]);
    await favoritesService.sync();
    const account = await syncStorage();
    await fakeBrowser.storage.sync.clear();
    await storage.removeItem("session:firstSyncAt");

    await inOtherBrowser({ starredProjects: [legacy("b", 0), legacy("a", 1)] }, async () => {
      expect(await favoritesService.sync()).toBe(false);
      expect(await syncStorage()).toEqual({});

      await fakeBrowser.storage.sync.set(account);
      expect(await syncLater()).toBe(true);
      expect(await favoritesService.get()).toEqual([
        { name: "b" },
        { name: "a", displayName: "First browser" },
        { name: "c" },
      ]);
    });
    expect(await syncedNames()).toEqual(["b", "a", "c"]);
  });
});

describe("two open browsers", () => {
  test.each<[string, Favorite[], Favorite[], Favorite[]]>([
    ["star then unstar", [{ name: "a" }], [{ name: "a" }, { name: "x" }], [{ name: "a" }]],
    [
      "crossed reorders",
      [{ name: "a" }, { name: "b" }, { name: "c" }],
      [{ name: "c" }, { name: "a" }, { name: "b" }],
      [{ name: "b" }, { name: "a" }, { name: "c" }],
    ],
  ])("settle within seconds of each other: %s", async (_name, start, here, there) => {
    await favoritesService.set(start);
    await favoritesService.sync();
    let other = await localStorage();
    await favoritesService.set(here);
    await favoritesService.sync();

    const syncOther = async (edit?: Favorite[]) => {
      other = await inOtherBrowser(other, async () => {
        await favoritesService.sync();
        if (edit) await favoritesService.set(edit);
        await favoritesService.sync();
      });
    };
    await syncOther(there);
    await favoritesService.sync();

    const set = vi.spyOn(fakeBrowser.storage.sync, "set");
    for (let round = 0; round < 3; round++) {
      vi.setSystemTime(Date.now() + MINUTE / 2);
      await syncOther();
      await favoritesService.sync();
    }
    expect(set).not.toHaveBeenCalled();
    expect(await favoritesService.get()).toEqual(there);
    expect(other.projects).toEqual(there);
  });
});

describe("sync of the favorites", () => {
  const share = async (...favorites: Favorite[]) => {
    await favoritesService.set(favorites);
    await favoritesService.sync();
    await syncLater();
    return localStorage();
  };

  test("writes only the changed projects, in one call", async () => {
    await share({ name: "a" }, { name: "b" });
    const set = vi.spyOn(fakeBrowser.storage.sync, "set");

    await favoritesService.renameFavorite("b", "B");
    await favoritesService.addToFavorites("c");
    await favoritesService.sync();

    expect(set.mock.calls.map(([items]) => items)).toEqual([
      { "project:b": { displayName: "B" }, "project:c": {}, projectOrder: ["a", "b", "c"] },
    ]);
  });

  test("removes the item of an unstarred project", async () => {
    await share({ name: "a" }, { name: "b" });
    await favoritesService.deleteFromFavorites("a");
    await favoritesService.sync();
    expect(await syncStorage()).toEqual({ projectOrder: ["b"], "project:b": {} });
  });

  test("applies the additions, edits, removals and order of another browser", async () => {
    const shared = await share({ name: "a" }, { name: "b" }, { name: "c" });
    await inOtherBrowser(shared, async () => {
      await favoritesService.set([{ name: "d" }, { name: "c", displayName: "C" }, { name: "a" }]);
      await favoritesService.sync();
    });
    await syncLater();
    expect(await favoritesService.get()).toEqual([
      { name: "d" },
      { name: "c", displayName: "C" },
      { name: "a" },
    ]);
  });

  test("merges changes made on both sides", async () => {
    const shared = await share({ name: "a" }, { name: "b" }, { name: "c" });
    await inOtherBrowser(shared, async () => {
      await favoritesService.set([
        { name: "a", taskLink: "https://odoo.com/1" },
        { name: "b" },
        { name: "remote" },
      ]);
      await favoritesService.sync();
    });
    await favoritesService.set([{ name: "b" }, { name: "local" }, { name: "a", displayName: "A" }]);
    await syncLater();

    const merged = [
      { name: "b" },
      { name: "remote" },
      { name: "local" },
      { name: "a", displayName: "A", taskLink: "https://odoo.com/1" },
    ];
    expect(await favoritesService.get()).toEqual(merged);
    expect(await favoritesService.isSynced()).toBe(true);
  });

  test("keeps a project edited here and removed elsewhere", async () => {
    const shared = await share({ name: "a" }, { name: "b" });
    await inOtherBrowser(shared, async () => {
      await favoritesService.deleteFromFavorites("a");
      await favoritesService.sync();
    });
    await favoritesService.renameFavorite("a", "Mine");
    await syncLater();
    expect(await favoritesService.get()).toEqual([
      { name: "a", displayName: "Mine" },
      { name: "b" },
    ]);
  });

  test("keeps a project whose order was overwritten by another browser", async () => {
    await share({ name: "a" }, { name: "b" });
    await fakeBrowser.storage.sync.set({ projectOrder: ["b"] });
    await syncLater();
    expect(await names()).toEqual(["b", "a"]);
  });

  test("keeps the local list when the account is empty", async () => {
    await share({ name: "a" });
    await fakeBrowser.storage.sync.clear();
    await syncLater();
    expect(await names()).toEqual(["a"]);
    expect(await syncedNames()).toEqual(["a"]);
  });

  test("keeps the unsynced changes after a quota failure and a restart", async () => {
    await share({ name: "a" });
    await favoritesService.addToFavorites("b");
    failOnce("set");
    await expect(syncLater()).rejects.toThrow("QUOTA_BYTES");
    expect(await syncStorage()).toEqual({ projectOrder: ["a"], "project:a": {} });

    vi.resetModules();
    const restarted = (await import("@/services/favorites-service")).favoritesService;
    await restarted.sync();
    expect(await names()).toEqual(["a", "b"]);
    expect(await syncedNames()).toEqual(["a", "b"]);
  });

  test("ends a removal interrupted before the item was deleted", async () => {
    await share({ name: "a" }, { name: "b" });
    await favoritesService.deleteFromFavorites("a");
    failOnce("remove", "interrupted");
    await expect(syncLater()).rejects.toThrow("interrupted");

    await syncLater();
    expect(await names()).toEqual(["b"]);
    expect(await syncStorage()).toEqual({ projectOrder: ["b"], "project:b": {} });
  });

  test("restores nothing when a project is starred then unstarred between two syncs", async () => {
    await favoritesService.addToFavorites("a");
    await favoritesService.sync();
    await favoritesService.deleteFromFavorites("a");
    vi.setSystemTime(Date.now() + MINUTE);
    await favoritesService.sync();
    expect(await names()).toEqual([]);
    expect(await syncedNames()).toEqual([]);
  });

  test("keeps an edit made while the synced copy is applied", async () => {
    const shared = await share({ name: "a" });
    await inOtherBrowser(shared, async () => {
      await favoritesService.addToFavorites("remote");
      await favoritesService.sync();
    });
    const get = fakeBrowser.storage.local.get;
    let reads = 0;
    vi.spyOn(fakeBrowser.storage.local, "get").mockImplementation((async (key: never) => {
      const value = await get(key);
      if (String(key) === "projects" && ++reads === 2) {
        await fakeBrowser.storage.local.set({ projects: [{ name: "a" }, { name: "meanwhile" }] });
      }
      return value;
    }) as typeof get);
    await favoritesService.sync();
    expect((await names()).toSorted()).toEqual(["a", "meanwhile", "remote"]);
  });
});

describe("incomplete synced copy", () => {
  const receivePartially = async (local: string[]) => {
    await favoritesService.set(local.map((name) => ({ name })));
    await favoritesService.sync();
    await fakeBrowser.storage.sync.clear();
    await fakeBrowser.storage.sync.set({ projectOrder: ["x", "a", "b"], "project:b": {} });
    vi.setSystemTime(Date.now() + 3 * MINUTE);
  };

  test("is neither applied nor overwritten, then applied once complete", async () => {
    await receivePartially(["a", "b"]);
    const partial = await syncStorage();
    await favoritesService.addToFavorites("c");

    expect(await favoritesService.sync()).toBe(false);
    expect(await favoritesService.isSynced()).toBe(false);
    expect(await names()).toEqual(["a", "b", "c"]);
    expect(await syncStorage()).toEqual(partial);

    await fakeBrowser.storage.sync.set({ "project:x": { displayName: "X" }, "project:a": {} });
    expect(await syncLater()).toBe(true);
    expect(await names()).toEqual(["x", "a", "b", "c"]);
    expect(await syncedNames()).toEqual(["x", "a", "b", "c"]);
  });

  test("a malformed order is a missing one", async () => {
    await favoritesService.set([{ name: "a" }]);
    await fakeBrowser.storage.sync.set({ projectOrder: "a", "project:a": {} });
    expect(await favoritesService.sync()).toBe(false);
  });

  test("items without their order are incomplete too", async () => {
    await favoritesService.set([{ name: "b" }, { name: "a" }]);
    await fakeBrowser.storage.sync.set({ "project:a": {} });
    expect(await favoritesService.sync()).toBe(false);
    expect(await names()).toEqual(["b", "a"]);

    vi.setSystemTime(Date.now() + 11 * MINUTE);
    expect(await favoritesService.sync()).toBe(true);
    expect(await names()).toEqual(["b", "a"]);
    expect(await syncedNames()).toEqual(["b", "a"]);
  });

  test("is repaired from the local list when it stays incomplete", async () => {
    await receivePartially(["a", "b"]);
    await favoritesService.sync();
    vi.setSystemTime(Date.now() + 11 * MINUTE);

    expect(await favoritesService.sync()).toBe(true);
    expect(await names()).toEqual(["a", "b"]);
    expect(await syncStorage()).toEqual({
      projectOrder: ["a", "b"],
      "project:a": {},
      "project:b": {},
    });
  });
});
