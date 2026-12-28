import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { copyWithFeedback } from "@/utils/clipboard";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import type { LoadedArch } from "../xpath/arch-source";
import {
  buildInheritedView,
  buildXPathBlock,
  POSITIONS,
  type Position,
} from "../xpath/inherit-snippet";

const MENU_ID = "x-odoo-technical-list-copy-as";

export const CopyAsMenu = (props: { expr: string; loaded: LoadedArch }) => {
  const sidebar = useSidebar();
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;
  let trigger!: HTMLButtonElement;

  createEffect(() => {
    if (!open()) return;
    const closeOutside = (event: PointerEvent) => {
      if (!event.composedPath().includes(root)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    onCleanup(() => document.removeEventListener("pointerdown", closeOutside, true));
  });

  const close = () => {
    setOpen(false);
    trigger.focus();
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !open()) return;
    event.stopPropagation();
    close();
  };

  const formats = () => [
    {
      label: t("technical_list.xpath.card_action"),
      build: (position: Position) => buildXPathBlock(props.expr, position),
    },
    {
      label: t("technical_list.xpath.copy_whole_view"),
      build: (position: Position) =>
        buildInheritedView({
          inheritRef: sidebar.xpath.inheritRefOfCurrent(),
          model: sidebar.xpath.current()?.model ?? "",
          viewType: sidebar.xpath.current()?.viewType ?? "",
          expr: props.expr,
          position,
        }),
    },
  ];

  return (
    // Native listener: Solid delegates `onKeyDown` to the document, where Escape closes the panel.
    <div ref={(element) => (root = element)} class="flex" on:keydown={closeOnEscape}>
      <Button
        ref={(element) => (trigger = element)}
        variant="ghost"
        size="xs"
        class="gap-1 text-xs"
        aria-expanded={open()}
        aria-controls={MENU_ID}
        onClick={() => setOpen(!open())}
      >
        {t("technical_list.xpath.copy_as")}
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={12}
          strokeWidth={1.6}
          class={cx(
            "transition-transform duration-200 ease-theme",
            open() ? "rotate-180" : undefined,
          )}
        />
      </Button>
      <Show when={open()}>
        <div
          id={MENU_ID}
          class="absolute inset-s-1 top-full z-20 mt-1 max-w-full rounded-box border border-solid border-line-strong bg-surface-2 p-1 shadow-overlay"
        >
          <ul class="m-0 list-none p-0">
            <For each={POSITIONS}>
              {(position) => (
                <li class="flex items-center gap-1 ps-2">
                  <span class="w-24 font-mono text-ui text-ink">{position}</span>
                  <For each={formats()}>
                    {(format) => (
                      <Button
                        variant="ghost"
                        size="xs"
                        class="text-xs font-normal text-ink-2"
                        aria-label={`${position}: ${format.label}`}
                        onClick={() => {
                          void copyWithFeedback(format.build(position), trigger);
                          close();
                        }}
                      >
                        {format.label}
                      </Button>
                    )}
                  </For>
                </li>
              )}
            </For>
          </ul>
          <Show when={!sidebar.xpath.inheritRefOfCurrent()}>
            <p class="m-0 max-w-64 border-t border-solid border-line-soft px-2 py-1.5 text-ui text-ink-3">
              {t("technical_list.xpath.no_xml_id")}
            </p>
          </Show>
        </div>
      </Show>
    </div>
  );
};
