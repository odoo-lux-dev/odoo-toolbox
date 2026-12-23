import { createEffect, createSignal, For, on, Show } from "solid-js";

import { cx } from "@/components/ui/cx";
import { Note } from "@/components/ui/status";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import { openingTag } from "../xpath/element-tag";
import { moduleOf } from "../xpath/inherit-snippet";
import type { ArchOccurrence } from "../xpath/xpath-tool";
import { ArchViewer, type ArchSource } from "./arch-viewer-modal";
import { AsyncModal } from "./async-modal";
import { CopyValue, DetailRow } from "./detail-parts";
import { TechnicalBadge } from "./technical-card";

const ownerOf = ({ loaded, element }: ArchOccurrence) => loaded.ownerOf(element);

const OccurrenceList = (props: {
  occurrences: ArchOccurrence[];
  selected: ArchOccurrence;
  onSelect: (occurrence: ArchOccurrence) => void;
}) => (
  <ul class="m-0 flex list-none flex-col gap-1 p-0">
    <For each={props.occurrences}>
      {(occurrence) => (
        <li>
          <button
            type="button"
            aria-pressed={occurrence === props.selected}
            class={cx(
              "flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-box border border-solid bg-surface px-3 py-2 text-start font-mono text-ui",
              occurrence === props.selected
                ? "border-accent"
                : "border-line hover:border-line-strong",
            )}
            onClick={() => props.onSelect(occurrence)}
          >
            <span class="max-w-full truncate text-ink">
              {ownerOf(occurrence)?.xml_id || ownerOf(occurrence)?.name}
            </span>
            <span class="max-w-full truncate text-ink-3">{openingTag(occurrence.element)}</span>
          </button>
        </li>
      )}
    </For>
  </ul>
);

const Occurrences = (props: { occurrences: ArchOccurrence[] }) => {
  const [selected, setSelected] = createSignal(props.occurrences[0]);
  const [source, setSource] = createSignal<ArchSource>("combined");
  createEffect(on(selected, (value) => setSource(ownerOf(value) ? "view" : "combined")));

  return (
    <>
      <Show when={props.occurrences.length > 1}>
        <OccurrenceList
          occurrences={props.occurrences}
          selected={selected()}
          onSelect={setSelected}
        />
      </Show>
      <Show
        when={ownerOf(selected())}
        fallback={<Note tone="warning">{t("technical_list.xpath.processed_arch")}</Note>}
      >
        {(view) => (
          <div class="mt-2">
            <DetailRow label={view().name}>
              <span class="inline-flex flex-wrap items-center justify-end gap-1.5">
                <Show when={view().xml_id}>{(xmlId) => <CopyValue value={xmlId()} />}</Show>
                <Show when={moduleOf(view().xml_id)}>
                  {(module) => (
                    <TechnicalBadge>
                      {t("technical_list.xpath.added_by", [module()])}
                    </TechnicalBadge>
                  )}
                </Show>
              </span>
            </DetailRow>
          </div>
        )}
      </Show>
      <ArchViewer
        loaded={selected().loaded}
        matches={[selected().element]}
        focus={selected().element}
        source={source()}
        onSourceChange={setSource}
        linesClass="max-h-[45vh]"
      />
    </>
  );
};

export const ViewFinderModal = () => {
  const sidebar = useSidebar();

  return (
    <AsyncModal
      loader={sidebar.viewFinder}
      title={({ target }) => t("technical_list.xpath.views_title", [target.name])}
      size="full"
      boxClass="max-w-[900px]"
    >
      {(occurrences) => (
        <Show
          when={occurrences.length > 0}
          fallback={<Note tone="warning">{t("technical_list.xpath.pick_not_in_arch")}</Note>}
        >
          <Occurrences occurrences={occurrences} />
        </Show>
      )}
    </AsyncModal>
  );
};
