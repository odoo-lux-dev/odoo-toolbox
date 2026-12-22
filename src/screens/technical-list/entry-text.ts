const EMPTY_LITERALS = new Set(["{}", "[]"]);

export const entryText = (value: unknown): string => {
  if (value === null || value === undefined || value === false) return "";
  const text = typeof value === "string" ? value.trim() : JSON.stringify(value);
  return EMPTY_LITERALS.has(text) ? "" : text;
};
