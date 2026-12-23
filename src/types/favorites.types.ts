import type { CustomLink } from "./links.types";

/** Format of the versions up to 1.9.7. */
export type FavoritesV3 = {
  name: string;
  display_name: string;
  sequence: number;
  task_link: string;
};

export type Favorite = {
  name: string;
  /** Only when the user renamed the project. */
  displayName?: string;
  taskLink?: string;
  links?: CustomLink[];
};
