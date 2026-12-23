import { createMemo, createSignal, For, Show, type JSX } from "solid-js";

import { cx } from "@/components/ui/cx";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import { findPageMatch } from "../xpath/arch-page-map";
import { attributeLabel, openingTag, pathTo, shortTag } from "../xpath/element-tag";

const VISIBLE_PARENTS = 5;

const chipClass =
  "inline-flex max-w-full min-w-0 overflow-hidden rounded-tight border p-0 font-mono text-ui";
const trailItemClass = "me-1 mb-1 inline-flex max-w-full min-w-0 items-center gap-1 align-top";
const chipHoverClass = "cursor-pointer hover:border-accent hover:bg-surface-2";

type ChipPlace = "above" | "target" | "below";

const placeClasses: Record<ChipPlace, { chip: string; tag: string; label: string }> = {
  above: {
    chip: "border-solid border-line bg-transparent",
    tag: "bg-surface-3 text-ink-3",
    label: "text-ink",
  },
  target: {
    chip: "border-solid border-accent bg-accent-soft text-accent-strong",
    tag: "",
    label: "font-semibold",
  },
  below: {
    chip: "border-dashed border-line-strong bg-transparent text-ink-3",
    tag: "",
    label: "",
  },
};

interface ArchTrailProps {
  /** Deepest element shown: the match, or what it was reached from. */
  end: Element;
  match: Element;
  disabled: boolean;
  onSelect: (element: Element) => void;
  corner?: JSX.Element;
}

type TrailChipProps = Pick<ArchTrailProps, "disabled" | "onSelect"> & {
  element: Element;
  place: ChipPlace;
};

const TrailChip = (props: TrailChipProps) => {
  const sidebar = useSidebar();
  const classes = () => placeClasses[props.place];
  const isTarget = () => props.place === "target";
  return (
    <button
      type="button"
      disabled={props.disabled}
      aria-current={isTarget()}
      aria-label={shortTag(props.element)}
      title={openingTag(props.element)}
      class={cx(
        chipClass,
        classes().chip,
        props.disabled || isTarget() ? undefined : chipHoverClass,
      )}
      onClick={() => props.onSelect(props.element)}
      onMouseEnter={() => sidebar.highlightElements(findPageMatch(props.element).elements)}
      onMouseLeave={sidebar.clearHighlight}
    >
      <span class={cx("shrink-0 px-1.5 py-px", classes().tag)}>{props.element.tagName}</span>
      <Show when={attributeLabel(props.element)}>
        {(label) => (
          <span class={cx("truncate px-1.5 py-px", classes().label)}>
            <span class={props.place === "above" ? "text-ink-3" : undefined}>{label().prefix}</span>
            {label().value}
            <Show when={label().suffix}>
              {(suffix) => (
                <span class={props.place === "above" ? "text-ink-3" : undefined}> {suffix()}</span>
              )}
            </Show>
          </span>
        )}
      </Show>
    </button>
  );
};

const Separator = () => (
  <span class="shrink-0 text-ink-3 rtl:-scale-x-100" aria-hidden="true">
    ›
  </span>
);

export const ArchTrail = (props: ArchTrailProps) => {
  const [showAll, setShowAll] = createSignal(false);
  const path = createMemo(() => pathTo(props.end));
  const matchIndex = () => path().indexOf(props.match);
  const hiddenCount = () =>
    showAll() ? 0 : Math.max(0, Math.min(path().length - 1 - VISIBLE_PARENTS, matchIndex()));
  const visible = createMemo(() => path().slice(hiddenCount()));
  const placeOf = (element: Element): ChipPlace => {
    const offset = path().indexOf(element) - matchIndex();
    if (offset === 0) return "target";
    return offset < 0 ? "above" : "below";
  };

  return (
    <div class="-mb-1 flow-root">
      <div class="float-end ms-2 mb-1">{props.corner}</div>
      <Show when={hiddenCount() > 0}>
        <span class={trailItemClass}>
          <button
            type="button"
            class={cx(chipClass, placeClasses.above.chip, chipHoverClass, "text-ink-3")}
            aria-label={t("technical_list.xpath.all_parents")}
            title={t("technical_list.xpath.all_parents")}
            onClick={() => setShowAll(true)}
          >
            <span class="px-1.5 py-px">…</span>
          </button>
          <Separator />
        </span>
      </Show>
      <For each={visible()}>
        {(element, index) => (
          <span class={trailItemClass}>
            <TrailChip
              element={element}
              place={placeOf(element)}
              disabled={props.disabled}
              onSelect={props.onSelect}
            />
            <Show when={index() < visible().length - 1}>
              <Separator />
            </Show>
          </span>
        )}
      </For>
    </div>
  );
};
