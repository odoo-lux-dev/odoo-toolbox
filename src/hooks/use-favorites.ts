import { createRoot, createSignal, type Accessor } from "solid-js";

import { favoritesService } from "@/services/favorites-service";
import { Logger } from "@/services/logger";
import type { Favorite } from "@/types";

interface FavoritesStore {
  favorites: Accessor<Favorite[]>;
  loading: Accessor<boolean>;
  loaded: Promise<void>;
}

let store: FavoritesStore | undefined;

/** One store per page. */
export const useFavorites = (): FavoritesStore => {
  store ??= createRoot(() => {
    const [favorites, setFavorites] = createSignal<Favorite[]>([]);
    const [loading, setLoading] = createSignal(true);
    const loaded = favoritesService
      .get()
      .then((stored) => void setFavorites(stored))
      .catch((error) => Logger.error("Failed to load the favorites:", error))
      .finally(() => setLoading(false));
    favoritesService.watch(setFavorites);
    return { favorites, loading, loaded };
  });
  return store;
};
