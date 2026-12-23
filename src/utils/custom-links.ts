import type { CustomLink } from "@/types/links.types";

export const isHttpUrl = (value: string): boolean =>
  /^https?:\/\//i.test(value) && URL.canParse(value);

export const isCustomLink = (value: unknown): value is CustomLink => {
  if (typeof value !== "object" || value === null) return false;
  const { name, url } = value as Partial<Record<keyof CustomLink, unknown>>;
  return typeof name === "string" && name !== "" && typeof url === "string" && isHttpUrl(url);
};
