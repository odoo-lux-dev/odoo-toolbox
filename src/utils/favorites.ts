import type { Favorite, FavoritesV3 } from "@/types";
import { bySequence } from "@/utils/ordering";

export const favoriteLabel = (favorite: Favorite): string => favorite.displayName ?? favorite.name;

/** Keeps the last entry of each project, at the place of the first one, without empty fields. */
export const normalizeFavorites = (favorites: Favorite[]): Favorite[] =>
  [...new Map(favorites.map((favorite) => [favorite.name, favorite])).values()].map(
    ({ name, displayName, taskLink, links, ...others }) => ({
      ...others,
      name,
      ...(displayName && displayName !== name && { displayName }),
      ...(taskLink && { taskLink }),
      ...(Array.isArray(links) && links.length > 0 && { links }),
    }),
  );

type StoredFavorite = Favorite & Partial<FavoritesV3>;

const isStoredFavorite = (value: unknown): value is StoredFavorite =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Partial<StoredFavorite>).name === "string";

/**
 * Reads favorites of any released format: project names, records ordered by `sequence`, or
 * the current one. The order is the one those versions displayed.
 */
export const parseFavorites = (stored: unknown): Favorite[] => {
  if (!Array.isArray(stored)) return [];
  if (stored.every((item) => typeof item === "string")) {
    return normalizeFavorites(stored.toSorted().map((name) => ({ name })));
  }
  const records = stored.filter(isStoredFavorite);
  const ordered = records.some((record) => "sequence" in record)
    ? bySequence<StoredFavorite & { sequence: number }>((record) => record.name)(
        records as (StoredFavorite & { sequence: number })[],
      )
    : records;
  return normalizeFavorites(
    ordered.map(({ display_name, task_link, sequence: _sequence, ...favorite }) => ({
      displayName: display_name,
      taskLink: task_link,
      ...favorite,
    })),
  );
};
