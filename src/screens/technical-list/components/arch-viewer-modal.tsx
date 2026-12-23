import { Copy01Icon } from "@hugeicons/core-free-icons";
import { createEffect, createMemo, createResource, createSignal, Index, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { Note, SkeletonRows } from "@/components/ui/status";
import { getViewArch } from "@/services/content-script-rpc-service";
import { copyWithFeedback } from "@/utils/clipboard";
import { t } from "@/utils/i18n-page";

import { printArch } from "../xpath/arch-print";
import type { LoadedArch } from "../xpath/arch-source";
import { highlightXml } from "./xml-format";

export type ArchSource = "view" | "combined";

const centerLine = (scroller: HTMLElement, line: number) => {
  const target = scroller.querySelector(`[data-line="${line}"]`);
  if (!target) return;
  const offset = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  scroller.scrollTop += offset - scroller.clientHeight / 2;
};

interface ArchLinesProps {
  root: Element;
  highlighted: Element[];
  class?: string;
}

const ArchLines = (props: ArchLinesProps) => {
  const [scroller, setScroller] = createSignal<HTMLPreElement>();
  const printed = createMemo(() => printArch(props.root));

  const highlightedLines = createMemo(() => {
    const lines = new Set<number>();
    for (const element of props.highlighted) {
      const range = printed().ranges.get(element);
      if (!range) continue;
      for (let line = range.start; line <= range.end; line++) lines.add(line);
    }
    return lines;
  });

  createEffect(() => {
    const first = props.highlighted[0];
    const start = first && printed().ranges.get(first)?.start;
    if (start === undefined) return;
    queueMicrotask(() => {
      const element = scroller();
      if (element) centerLine(element, start);
    });
  });

  return (
    <div class="relative">
      <Button
        variant="ghost"
        size="xs"
        class="absolute inset-e-2 top-2 z-10 gap-1 bg-base-100/80 text-xs backdrop-blur-sm"
        onClick={(event) => copyWithFeedback(printed().lines.join("\n"), event.currentTarget)}
      >
        <HugeiconsIcon icon={Copy01Icon} size={12} strokeWidth={1.6} />
        {t("technical_list.view_modal.copy_arch")}
      </Button>
      <pre
        ref={setScroller}
        class={cx(
          "overflow-auto rounded-lg border border-base-300 bg-base-200/50 py-3 text-xs/5",
          props.class ?? "max-h-[70vh]",
        )}
      >
        <code class="block border-0! bg-transparent!">
          <Index each={printed().lines}>
            {(line, index) => (
              <div
                data-line={index}
                class={cx(
                  "px-3 whitespace-pre",
                  highlightedLines().has(index) ? "bg-accent-soft" : undefined,
                )}
                innerHTML={highlightXml(line())}
              />
            )}
          </Index>
        </code>
      </pre>
    </div>
  );
};

const loadViewArch = async ({ viewId, path }: { viewId: number; path: string | null }) => {
  const doc = new DOMParser().parseFromString(await getViewArch(viewId), "text/xml");
  let focus: Element | null = null;
  if (path) {
    try {
      const node = doc.evaluate(path, doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      focus = node.singleNodeValue instanceof Element ? node.singleNodeValue : null;
    } catch {
      focus = null;
    }
  }
  return { root: doc.documentElement, focus };
};

interface ArchViewerProps {
  loaded: LoadedArch;
  matches: Element[];
  focus: Element | null;
  source: ArchSource;
  onSourceChange: (source: ArchSource) => void;
  linesClass?: string;
}

export const ArchViewer = (props: ArchViewerProps) => {
  const owner = () => (props.focus ? props.loaded.ownerOf(props.focus) : null);
  const [viewArch] = createResource(
    () =>
      props.source === "view" &&
      owner() && { viewId: owner()!.id, path: props.loaded.ownerPathOf(props.focus!) },
    loadViewArch,
  );

  return (
    <div class="mt-3 flex flex-col gap-2">
      <Show when={owner()}>
        <Segmented
          size="sm"
          class="self-start"
          ariaLabel={t("technical_list.xpath.arch_source")}
          value={props.source}
          onChange={props.onSourceChange}
          items={[
            { value: "view", label: t("technical_list.xpath.arch_this_view") },
            { value: "combined", label: t("technical_list.xpath.arch_combined") },
          ]}
        />
      </Show>
      <Show
        when={props.source === "view"}
        fallback={
          <ArchLines
            root={props.loaded.doc.documentElement}
            highlighted={props.matches}
            class={props.linesClass}
          />
        }
      >
        <Show when={!viewArch.error && viewArch()} fallback={<SkeletonRows rows={6} />}>
          {(arch) => (
            <>
              <Show when={!arch().focus}>
                <Note tone="info">{t("technical_list.xpath.node_not_located")}</Note>
              </Show>
              <ArchLines
                root={arch().root}
                highlighted={arch().focus ? [arch().focus!] : []}
                class={props.linesClass}
              />
            </>
          )}
        </Show>
      </Show>
    </div>
  );
};

interface ArchViewerModalProps {
  open: boolean;
  onClose: () => void;
  loaded: LoadedArch;
  matches: Element[];
  focus: Element | null;
}

export const ArchViewerModal = (props: ArchViewerModalProps) => {
  const owner = () => (props.focus ? props.loaded.ownerOf(props.focus) : null);
  const [source, setSource] = createSignal<ArchSource>("combined");

  createEffect(() => {
    if (props.open) setSource(owner() ? "view" : "combined");
  });

  const combinedTitle = () => props.loaded.view?.xml_id || props.loaded.view?.name || "";
  const viewTitle = () => owner()?.xml_id || owner()?.name || "";

  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={
        source() === "view" ? viewTitle() : t("technical_list.xpath.arch_title", [combinedTitle()])
      }
      size="full"
      boxClass="max-w-[900px]"
    >
      <Show when={props.open}>
        <ArchViewer
          loaded={props.loaded}
          matches={props.matches}
          focus={props.focus}
          source={source()}
          onSourceChange={setSource}
        />
      </Show>
    </Modal>
  );
};
