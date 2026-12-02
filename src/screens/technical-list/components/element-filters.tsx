import {
  Alert02Icon,
  ArrowRight01Icon,
  DatabaseIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { createUniqueId, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { CountPill } from "@/components/ui/chip";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon, type IconData } from "@/components/ui/hugeicons-icon";
import { Segmented } from "@/components/ui/segmented";
import { Toggle } from "@/components/ui/toggle";
import { t } from "@/utils/i18n-page";

import {
  NEXT_MODIFIER_FILTER,
  type ElementFilters,
  type KindFilter,
  type ModifierFilter,
} from "../filter-elements";
import { useSidebar } from "../sidebar-store";
import { FilterSearch } from "./filter-search";

const iconProps = { strokeWidth: 1.6 } as const;

const OFF_PAGE_SECTION = "off-page";

type ModifierKey = "required" | "readonly" | "invisible";

const MODIFIER_LABELS: Record<ModifierKey, () => string> = {
  required: () => t("technical_list.side_panel.required_only"),
  readonly: () => t("technical_list.side_panel.readonly_only"),
  invisible: () => t("technical_list.side_panel.invisible_only"),
};

const MODIFIER_TITLES: Record<ModifierFilter, (label: string) => string> = {
  any: (label) => label,
  only: (label) => t("technical_list.side_panel.modifier_only", [label]),
  exclude: (label) => t("technical_list.side_panel.modifier_excluded", [label]),
};

const ModifierChip = (props: { modifier: ModifierKey }) => {
  const sidebar = useSidebar();
  const value = () => sidebar.filters()[props.modifier];
  const label = () => MODIFIER_LABELS[props.modifier]();
  return (
    <button
      type="button"
      class="ot-filter-chip"
      data-state={value() === "any" ? undefined : value()}
      aria-label={MODIFIER_TITLES[value()](label())}
      title={t("technical_list.side_panel.modifier_hint")}
      onClick={() => sidebar.setFilter(props.modifier, NEXT_MODIFIER_FILTER[value()])}
    >
      {label()}
      <span class="ot-filter-chip-count">
        {sidebar.countWith({ [props.modifier]: "only" } satisfies Partial<ElementFilters>)}
      </span>
    </button>
  );
};

const ShowSwitch = (props: {
  label: string;
  detail: string;
  serverCall: boolean;
  hint: string;
  icon: IconData;
  count?: number;
  loading?: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label
    class="flex cursor-pointer items-center justify-between gap-2 text-xs text-ink-2"
    title={props.hint}
  >
    <span class="flex min-w-0 items-start gap-1.5">
      <HugeiconsIcon
        icon={props.icon}
        size={12}
        {...iconProps}
        class="mt-0.5 shrink-0 text-ink-3"
      />
      <span class="flex min-w-0 flex-col">
        <span class="inline-flex items-center gap-1.5">
          {props.label}
          <Show when={props.loading}>
            <span class="loading loading-xs loading-spinner text-ink-3" />
          </Show>
          <Show when={!props.loading && props.count !== undefined}>
            <span class="text-ink-3 tabular-nums">{props.count}</span>
          </Show>
        </span>
        <span class="text-ui text-ink-3">
          {props.detail} ·{" "}
          <Show when={props.serverCall} fallback={t("technical_list.side_panel.no_server_call")}>
            <span class="text-warning-ink">{t("technical_list.side_panel.server_call")}</span>
          </Show>
        </span>
      </span>
    </span>
    <Toggle
      role="switch"
      checked={props.checked}
      disabled={props.loading}
      onCheckedChange={(checked) => props.onChange(checked)}
    />
  </label>
);

const OffPageElements = () => {
  const sidebar = useSidebar();
  const filters = sidebar.filters;
  const groupId = createUniqueId();
  const expanded = () => sidebar.isSectionExpanded(OFF_PAGE_SECTION);
  const activeCount = () => [filters().showHidden, filters().showOutside].filter(Boolean).length;

  return (
    <div class="mt-2.5 border-t border-solid border-line pt-1">
      <button
        type="button"
        aria-expanded={expanded()}
        aria-controls={groupId}
        class="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-ink-3 hover:text-ink"
        onClick={() => sidebar.toggleSection(OFF_PAGE_SECTION)}
      >
        <span class="font-mono text-small tracking-widest uppercase">
          {t("technical_list.side_panel.off_page_elements")}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <Show when={activeCount()}>
            <CountPill class="font-sans tabular-nums">
              <span class="[text-box:trim-both_cap_alphabetic]">{activeCount()}</span>
            </CountPill>
          </Show>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={13}
            {...iconProps}
            class={cx(
              "transition-transform duration-200 ease-theme rtl:-scale-x-100",
              expanded() ? "rotate-90 rtl:-rotate-90" : undefined,
            )}
          />
        </span>
      </button>
      <Show when={expanded()}>
        <div
          id={groupId}
          role="group"
          aria-label={t("technical_list.side_panel.off_page_elements")}
          class="flex flex-col gap-2 pt-1 pb-0.5"
        >
          <ShowSwitch
            label={t("technical_list.side_panel.show_hidden")}
            detail={t("technical_list.side_panel.show_hidden_detail")}
            serverCall={false}
            hint={t("technical_list.side_panel.show_hidden_hint")}
            icon={ViewOffSlashIcon}
            count={sidebar.hiddenCount()}
            checked={filters().showHidden}
            onChange={(checked) => sidebar.setFilter("showHidden", checked)}
          />
          <Show when={sidebar.viewInfo()?.currentModel}>
            <ShowSwitch
              label={t("technical_list.side_panel.show_outside")}
              detail={t("technical_list.side_panel.show_outside_detail")}
              serverCall
              hint={t("technical_list.side_panel.show_outside_hint")}
              icon={DatabaseIcon}
              count={sidebar.outsideLoaded() ? sidebar.outsideCount() : undefined}
              loading={sidebar.outsideLoading()}
              checked={filters().showOutside}
              onChange={(checked) => void sidebar.showOutsideFields(checked)}
            />
          </Show>
        </div>
      </Show>
      <Show when={filters().showOutside && sidebar.outsideError()}>
        {(error) => <p class="m-0 text-xs text-error">{error()}</p>}
      </Show>
      <Show when={filters().showOutside && sidebar.outsideValuesError()}>
        {(error) => (
          <p class="m-0 flex items-center gap-1.5 text-xs text-warning-ink" title={error().message}>
            <HugeiconsIcon icon={Alert02Icon} size={12} {...iconProps} class="shrink-0" />
            <span class="truncate">
              {t("technical_list.side_panel.outside_values_error", [error().name])}
            </span>
          </p>
        )}
      </Show>
    </div>
  );
};

export const ElementFiltersCard = () => {
  const sidebar = useSidebar();
  const filters = sidebar.filters;
  const kinds: { value: KindFilter; label: () => string }[] = [
    { value: "all", label: () => t("technical_list.side_panel.all_kinds") },
    { value: "fields", label: () => t("technical_list.side_panel.fields_only") },
    { value: "buttons", label: () => t("technical_list.side_panel.buttons_only") },
  ];
  const visibleCount = () => sidebar.filtered().fields.length + sidebar.filtered().buttons.length;

  return (
    <div class="ot-card bg-surface-2 px-3 py-2.5">
      <FilterSearch />
      <Segmented
        block
        tone="primary"
        class="mt-2.5"
        ariaLabel={t("technical_list.side_panel.kind_label")}
        value={filters().kind}
        onChange={(kind) => sidebar.setFilter("kind", kind)}
        items={kinds.map((kind) => ({ value: kind.value, label: kind.label() }))}
      />
      <div
        role="group"
        aria-label={t("technical_list.side_panel.filter_chips_label")}
        class="mt-2.5 flex flex-wrap items-center gap-1.5"
      >
        <ModifierChip modifier="required" />
        <ModifierChip modifier="readonly" />
        <ModifierChip modifier="invisible" />
      </div>
      <OffPageElements />
      <div class="mt-1.5 flex items-center justify-between gap-2 border-t border-solid border-line pt-2">
        {/* Always rendered: announces the result of the search and filters */}
        <span class="font-mono text-ui text-ink-3" aria-live="polite" aria-atomic="true">
          {t("technical_list.side_panel.visible_count", [visibleCount(), sidebar.poolCount()])}
        </span>
        <Button variant="link" size="xs" class="h-auto px-0 text-xs" onClick={sidebar.resetFilters}>
          {t("technical_list.side_panel.reset_filters")}
        </Button>
      </div>
    </div>
  );
};
