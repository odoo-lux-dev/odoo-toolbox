import { SourceCodeIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { Show } from "solid-js";

import { CopyableText } from "@/components/ui/copyable-text";
import { Kbd } from "@/components/ui/kbd";
import { isDynamicCondition } from "@/utils/field-utils";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import type { ButtonInfo } from "../types";
import {
  CardAction,
  HiddenBadge,
  InvisibleBadge,
  TechnicalEntries,
  type TechnicalEntry,
  TechnicalRow,
} from "./technical-card";

export const ButtonItem = (props: { button: ButtonInfo; selected?: boolean }) => {
  const sidebar = useSidebar();
  const target = () =>
    ({ kind: "button", name: props.button.name, type: props.button.type }) as const;
  const debugInfo = () => props.button.debugInfo;
  const invisible = () => debugInfo()?.invisible ?? props.button.invisibleCondition;
  const entries = (): TechnicalEntry[] => {
    const info = debugInfo();
    return [
      {
        label: t("technical_list.button_item.string"),
        value: info?.string !== props.button.label && info?.string,
      },
      {
        label: t("technical_list.button_item.invisible_condition"),
        value: isDynamicCondition(invisible()) && invisible(),
      },
      { label: t("technical_list.button_item.context"), value: info?.context },
      { label: t("technical_list.button_item.confirm"), value: info?.confirm },
      { label: t("technical_list.button_item.help"), value: info?.help },
      { label: t("technical_list.button_item.icon"), value: info?.icon },
    ];
  };

  return (
    <TechnicalRow
      target={target()}
      selected={props.selected}
      type={props.button.type}
      hasFlags={!!props.button.label || !!invisible() || !!props.button.hotkey}
      name={
        <CopyableText
          value={props.button.name}
          title={t("technical_list.button_item.copy_hint")}
          class="text-xs"
        />
      }
      flags={
        <span class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <Show when={props.button.label}>
            <span class="max-w-full min-w-0 truncate text-ui text-ink-2" title={props.button.label}>
              {props.button.label}
            </span>
          </Show>
          <Show when={invisible()}>
            <HiddenBadge reason={props.button.hiddenReason} />
            <InvisibleBadge value={invisible()} />
          </Show>
          <Show when={props.button.hotkey}>
            <span
              class="inline-flex items-center gap-1 text-ui text-ink-3"
              title={t("technical_list.button_item.hotkey")}
            >
              <Kbd size="sm">{props.button.hotkey}</Kbd>
            </span>
          </Show>
        </span>
      }
      actions={
        <>
          <CardAction
            icon={SourceCodeIcon}
            label={t("technical_list.xpath.card_action")}
            onClick={() => sidebar.openInXPath(target(), !!props.selected)}
          />
          <CardAction
            icon={ViewIcon}
            label={t("technical_list.xpath.view_action")}
            loading={sidebar.isFindingViews(target())}
            onClick={() => sidebar.openViewFinder(target(), !!props.selected)}
          />
        </>
      }
    >
      <TechnicalEntries items={entries()} />
    </TechnicalRow>
  );
};
