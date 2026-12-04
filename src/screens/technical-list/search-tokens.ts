import type { ElementFilters, KindFilter } from "./filter-elements";

const TOKEN_PATTERN = /^(-?)(is|show|type):(.*)$/;

export const isSearchToken = (word: string) => TOKEN_PATTERN.test(word);

type TokenApply = (filters: ElementFilters, exclude: boolean) => ElementFilters | null;

const IS_TOKENS = {
  required: (filters, exclude) => ({ ...filters, required: exclude ? "exclude" : "only" }),
  readonly: (filters, exclude) => ({ ...filters, readonly: exclude ? "exclude" : "only" }),
  invisible: (filters, exclude) => ({ ...filters, invisible: exclude ? "exclude" : "only" }),
  field: (filters, exclude) => ({ ...filters, kind: exclude ? "buttons" : "fields" }),
  button: (filters, exclude) => ({ ...filters, kind: exclude ? "fields" : "buttons" }),
} satisfies Record<string, TokenApply>;

const SHOW_TOKENS = {
  hidden: (filters, exclude) => (exclude ? null : { ...filters, showHidden: true }),
  outside: (filters, exclude) => (exclude ? null : { ...filters, showOutside: true }),
} satisfies Record<string, TokenApply>;

export type IsToken = keyof typeof IS_TOKENS;
export type ShowToken = keyof typeof SHOW_TOKENS;

export const applySearchToken = (
  filters: ElementFilters,
  word: string,
  fieldTypes: readonly string[],
): ElementFilters | null => {
  const [, minus, key, value = ""] = TOKEN_PATTERN.exec(word) ?? [];
  const exclude = minus === "-";
  if (key === "type")
    return !exclude && fieldTypes.includes(value) ? { ...filters, fieldType: value } : null;
  const tokens: Record<string, TokenApply> | undefined =
    key === "is" ? IS_TOKENS : key === "show" ? SHOW_TOKENS : undefined;
  return tokens && Object.hasOwn(tokens, value) ? tokens[value]!(filters, exclude) : null;
};

export interface ActiveToken {
  token: string;
  exclude: boolean;
  reset: Partial<ElementFilters>;
}

const KIND_TOKENS: Record<Exclude<KindFilter, "all">, string> = {
  fields: "is:field",
  buttons: "is:button",
};

export const activeTokens = (filters: ElementFilters): ActiveToken[] => [
  ...(filters.kind === "all"
    ? []
    : [{ token: KIND_TOKENS[filters.kind], exclude: false, reset: { kind: "all" as const } }]),
  ...(["required", "readonly", "invisible"] as const)
    .filter((modifier) => filters[modifier] !== "any")
    .map((modifier) => {
      const exclude = filters[modifier] === "exclude";
      return {
        token: `${exclude ? "-" : ""}is:${modifier}`,
        exclude,
        reset: { [modifier]: "any" as const },
      };
    }),
  ...(filters.fieldType
    ? [{ token: `type:${filters.fieldType}`, exclude: false, reset: { fieldType: null } }]
    : []),
  ...(filters.showHidden
    ? [{ token: "show:hidden", exclude: false, reset: { showHidden: false } }]
    : []),
  ...(filters.showOutside
    ? [{ token: "show:outside", exclude: false, reset: { showOutside: false } }]
    : []),
];

export type SearchSuggestion =
  | { token: string; exclude: boolean; kind: "is"; value: IsToken }
  | { token: string; exclude: false; kind: "show"; value: ShowToken }
  | { token: string; exclude: false; kind: "type"; value: string };

const MAX_SUGGESTIONS = 8;

export const searchSuggestions = (
  word: string,
  fieldTypes: readonly string[],
): SearchSuggestion[] => {
  const exclude = word.startsWith("-");
  const typed = (exclude ? word.slice(1) : word).toLowerCase();
  if (!/^(i|is|s|sh|sho|show|t|ty|typ|type)$/.test(typed) && !typed.includes(":")) return [];
  const prefix = exclude ? "-" : "";
  const isTokens = (Object.keys(IS_TOKENS) as IsToken[]).map((value): SearchSuggestion => ({
    token: `${prefix}is:${value}`,
    exclude,
    kind: "is",
    value,
  }));
  const others: SearchSuggestion[] = exclude
    ? []
    : [
        ...(Object.keys(SHOW_TOKENS) as ShowToken[]).map((value): SearchSuggestion => ({
          token: `show:${value}`,
          exclude: false,
          kind: "show",
          value,
        })),
        ...fieldTypes.map((value): SearchSuggestion => ({
          token: `type:${value}`,
          exclude: false,
          kind: "type",
          value,
        })),
      ];
  return [...isTokens, ...others]
    .filter((suggestion) => suggestion.token.startsWith(prefix + typed))
    .slice(0, MAX_SUGGESTIONS);
};
