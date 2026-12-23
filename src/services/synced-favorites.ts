import type { Favorite } from "@/types";
import { normalizeFavorites } from "@/utils/favorites";
import { mergeLists, sameValue } from "@/utils/three-way-merge";

const ORDER_KEY = "projectOrder";
const PROJECT_PREFIX = "project:";

const projectKey = (name: string) => `${PROJECT_PREFIX}${name}`;
const toItem = ({ name: _name, ...details }: Favorite) => details;
const nameOf = (favorite: Favorite) => favorite.name;

/**
 * Favorites in `sync:`: one item per project, as the browser limits the size of an item, and
 * `projectOrder`. A project of the order without its item makes the copy incomplete. An item
 * the order does not list is still a favorite: two browsers can write the order at once.
 */
export const syncedFavorites = {
  async read() {
    const stored = await browser.storage.sync.get();
    const storedOrder: unknown = stored[ORDER_KEY];
    const order = Array.isArray(storedOrder) ? (storedOrder as string[]) : undefined;
    const names = Object.keys(stored)
      .filter((key) => key.startsWith(PROJECT_PREFIX) && stored[key] != null)
      .map((key) => key.slice(PROJECT_PREFIX.length));
    if (!order && names.length === 0) return undefined;

    const present = new Set(names);
    const listed = (order ?? []).filter((name) => present.has(name));
    return {
      value: normalizeFavorites(
        [...new Set([...listed, ...names.toSorted()])].map((name) => ({
          ...(stored[projectKey(name)] as Omit<Favorite, "name">),
          name,
        })),
      ),
      complete: order !== undefined && listed.length === order.length,
    };
  },

  async write(favorites: Favorite[], previous: Favorite[] = []): Promise<void> {
    const synced = new Map(previous.map((favorite) => [favorite.name, favorite]));
    const kept = new Set(favorites.map(nameOf));
    const removed = previous.filter(({ name }) => !kept.has(name));
    const changed = favorites.filter((favorite) => !sameValue(synced.get(favorite.name), favorite));
    const order = favorites.map(nameOf);

    if (removed.length > 0) {
      // Before the additions, which may need the space. The order goes first, so that no
      // project is ever listed without its item.
      const remaining = order.filter((name) => synced.has(name));
      await browser.storage.sync.set({ [ORDER_KEY]: remaining });
      await browser.storage.sync.remove(removed.map(({ name }) => projectKey(name)));
      if (changed.length === 0 && remaining.length === order.length) return;
    }
    // One call: the browser stores all of it, or nothing when it exceeds a quota.
    await browser.storage.sync.set({
      ...Object.fromEntries(
        changed.map((favorite) => [projectKey(favorite.name), toItem(favorite)]),
      ),
      [ORDER_KEY]: order,
    });
  },
};

export const mergeFavorites = (base: Favorite[], local: Favorite[], remote: Favorite[]) =>
  mergeLists(nameOf, base, local, remote);

/** A project missing from an incomplete copy may only be late: it does not count as removed. */
export const repairFavorites = (base: Favorite[], local: Favorite[], remote: Favorite[]) => {
  const present = new Set(remote.map(nameOf));
  const localOrder = local.map(nameOf);
  const position = ({ name }: Favorite) =>
    localOrder.includes(name) ? localOrder.indexOf(name) : local.length;
  return mergeFavorites(
    base.filter(({ name }) => present.has(name)),
    local,
    remote.toSorted((a, b) => position(a) - position(b)),
  );
};
