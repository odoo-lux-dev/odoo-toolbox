import { isSearchToken } from "./search-tokens";
import type { ButtonInfo, FieldInfo, ViewInfo } from "./types";

export type KindFilter = "all" | "fields" | "buttons";
export type ModifierFilter = "any" | "only" | "exclude";

export interface ElementFilters {
  searchTerm: string;
  kind: KindFilter;
  required: ModifierFilter;
  readonly: ModifierFilter;
  invisible: ModifierFilter;
  /** Adds the elements the view hides right now, which the page does not render. */
  showHidden: boolean;
  showOutside: boolean;
  fieldType: string | null;
}

export const DEFAULT_FILTERS: ElementFilters = {
  searchTerm: "",
  kind: "all",
  required: "any",
  readonly: "any",
  invisible: "any",
  showHidden: false,
  showOutside: false,
  fieldType: null,
};

export const NEXT_MODIFIER_FILTER: Record<ModifierFilter, ModifierFilter> = {
  any: "only",
  only: "exclude",
  exclude: "any",
};

type FilterSource = Pick<ViewInfo, "technicalFields" | "technicalButtons" | "hidden"> | null;

const matchesModifier = (filter: ModifierFilter, applies: boolean) =>
  filter === "any" || (filter === "only") === applies;

/** A half-typed token (`is:`) would otherwise match no element. */
const searchWords = (searchTerm: string) =>
  searchTerm
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word && !isSearchToken(word));

export const elementPool = (
  info: FilterSource,
  outsideFields: FieldInfo[],
  filters: ElementFilters,
) => ({
  fields: [
    ...(info?.technicalFields ?? []),
    ...(filters.showHidden ? (info?.hidden?.fields ?? []) : []),
    ...(filters.showOutside ? outsideFields : []),
  ],
  buttons: [
    ...(info?.technicalButtons ?? []),
    ...(filters.showHidden ? (info?.hidden?.buttons ?? []) : []),
  ],
});

export const filterElements = (
  info: FilterSource,
  outsideFields: FieldInfo[],
  filters: ElementFilters,
): { fields: FieldInfo[]; buttons: ButtonInfo[] } => {
  const pool = elementPool(info, outsideFields, filters);
  const words = searchWords(filters.searchTerm);
  const matches = (item: { name: string; label: string; canBeInvisible: boolean }) =>
    words.every((word) => `${item.name} ${item.label}`.toLowerCase().includes(word)) &&
    matchesModifier(filters.invisible, item.canBeInvisible);
  const matchesField = (field: FieldInfo) =>
    matches(field) &&
    (!filters.fieldType || field.type === filters.fieldType) &&
    matchesModifier(filters.required, field.canBeRequired) &&
    matchesModifier(filters.readonly, field.canBeReadonly);
  // Buttons are never required nor readonly, and have no field type.
  const keepButtons =
    filters.kind !== "fields" &&
    filters.required !== "only" &&
    filters.readonly !== "only" &&
    !filters.fieldType;
  return {
    fields:
      filters.kind === "buttons"
        ? []
        : pool.fields.filter((field) =>
            [field, ...(field.column?.fields ?? [])].some(matchesField),
          ),
    buttons: keepButtons ? pool.buttons.filter(matches) : [],
  };
};

export const fieldTypesOf = (info: FilterSource, outsideFields: FieldInfo[]) =>
  [
    ...new Set(
      [...(info?.technicalFields ?? []), ...(info?.hidden?.fields ?? []), ...outsideFields]
        .flatMap((field) => [field, ...(field.column?.fields ?? [])])
        .map((field) => field.type)
        .filter(Boolean),
    ),
  ].sort();
