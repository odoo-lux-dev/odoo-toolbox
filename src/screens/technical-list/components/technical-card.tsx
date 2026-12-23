import { For, Show, type JSX } from "solid-js";

import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon, type IconData } from "@/components/ui/hugeicons-icon";
import { isDynamicCondition } from "@/utils/field-utils";
import { t } from "@/utils/i18n-page";

import { entryText } from "../entry-text";
import { useSidebar } from "../sidebar-store";
import type { ElementTarget, HiddenReason, Modifier } from "../types";

interface TechnicalRowProps {
  /** Page element(s) highlighted while the row is hovered. */
  target: ElementTarget;
  selected?: boolean;
  parent?: ElementTarget;
  name: JSX.Element;
  hasFlags: boolean;
  flags?: JSX.Element;
  type: string;
  actions?: JSX.Element;
  children?: JSX.Element;
}

export const TechnicalRow = (props: TechnicalRowProps) => {
  const sidebar = useSidebar();

  return (
    <div
      onMouseEnter={() => sidebar.highlight(props.target)}
      onMouseLeave={() =>
        props.parent ? sidebar.highlight(props.parent) : sidebar.clearHighlight()
      }
      class={cx(
        "px-3 py-2",
        props.parent
          ? "border-t border-solid border-line-soft"
          : cx(
              "rounded-box border border-solid bg-surface transition-colors duration-150 ease-theme",
              props.selected
                ? "border-accent"
                : "border-line focus-within:border-line-strong hover:border-line-strong",
            ),
      )}
    >
      <div class="flex min-h-6 items-center gap-2">
        <div class="min-w-0 flex-1">{props.name}</div>
        <span class="max-w-[40%] shrink-0 truncate font-mono text-ui text-ink-3" title={props.type}>
          {props.type.toLowerCase()}
        </span>
      </div>
      <Show when={props.hasFlags}>
        <div class="mt-1.5">{props.flags}</div>
      </Show>
      {props.children}
      <Show when={props.actions}>
        <div class="mt-2 flex flex-wrap items-center gap-1.5 border-t border-solid border-line-soft pt-2">
          {props.actions}
        </div>
      </Show>
    </div>
  );
};

export type TechnicalBadgeTone = "neutral" | "primary" | "success" | "warning";

const BADGE_TONES: Record<TechnicalBadgeTone, string> = {
  neutral: "border-line text-ink-2",
  primary: "border-transparent bg-primary-soft text-primary-strong",
  success: "border-transparent bg-success-soft text-success-ink",
  warning: "border-transparent bg-warning-soft text-warning-ink",
};

interface TechnicalBadgeProps {
  tone?: TechnicalBadgeTone;
  title?: string;
  children: JSX.Element;
}

export const TechnicalBadge = (props: TechnicalBadgeProps) => (
  <span
    class={cx(
      "max-w-full min-w-0 truncate rounded-tight border border-solid px-1.5 text-ui",
      BADGE_TONES[props.tone ?? "neutral"],
    )}
    title={props.title}
  >
    {props.children}
  </span>
);

export interface TechnicalEntry {
  label: string;
  value: unknown;
}

export const TechnicalEntries = (props: { items: TechnicalEntry[] }) => {
  const entries = () =>
    props.items
      .map((item) => ({ label: item.label, text: entryText(item.value) }))
      .filter((entry) => entry.text);

  return (
    <Show when={entries().length > 0}>
      <dl class="m-0 mt-2 grid grid-cols-[minmax(4.75rem,max-content)_minmax(0,1fr)] gap-x-2.5 gap-y-1 border-t border-solid border-line-soft pt-2 text-ui">
        <For each={entries()}>
          {(entry) => (
            <>
              <dt class="py-0.5 text-ink-3">{entry.label}</dt>
              <dd class="ot-value m-0">{entry.text}</dd>
            </>
          )}
        </For>
      </dl>
    </Show>
  );
};

export const CardAction = (props: {
  icon: IconData;
  label: string;
  loading?: boolean;
  onClick: () => void;
}) => (
  <Button
    variant="ghost"
    size="xs"
    class="h-control-sm min-h-7 gap-1.5 border-line px-2.5 text-ui font-normal text-ink-2"
    aria-busy={props.loading}
    onClick={(event: MouseEvent) => {
      event.stopPropagation();
      if (!props.loading) props.onClick();
    }}
  >
    <HugeiconsIcon icon={props.icon} size={14} strokeWidth={1.6} />
    {props.loading ? t("common.loading") : props.label}
  </Button>
);

const HIDDEN_BADGES: Record<HiddenReason, { label: () => string; hint: () => string }> = {
  invisible: {
    label: () => t("technical_list.field_item.hidden_now"),
    hint: () => t("technical_list.field_item.hidden_now_hint"),
  },
  outside: {
    label: () => t("technical_list.field_item.outside_view"),
    hint: () => t("technical_list.field_item.outside_view_hint"),
  },
};

export const HiddenBadge = (props: { reason?: HiddenReason }) => (
  <Show when={props.reason && HIDDEN_BADGES[props.reason]}>
    {(badge) => (
      <TechnicalBadge tone="warning" title={badge().hint()}>
        {badge().label()}
      </TechnicalBadge>
    )}
  </Show>
);

/** "Invisible" badge, marked conditional when `invisible` is a Python expression. */
export const InvisibleBadge = (props: { value: Modifier }) => (
  <Show when={props.value}>
    <TechnicalBadge
      title={
        isDynamicCondition(props.value)
          ? t("technical_list.field_item.invisible_when", [String(props.value)])
          : t("technical_list.field_item.invisible")
      }
    >
      {isDynamicCondition(props.value)
        ? t("technical_list.field_item.invisible_conditional")
        : t("technical_list.field_item.invisible")}
    </TechnicalBadge>
  </Show>
);
