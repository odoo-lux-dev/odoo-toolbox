import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { Show } from "solid-js";

import { CopyableText } from "@/components/ui/copyable-text";
import { isDynamicCondition } from "@/utils/field-utils";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import type { FieldInfo } from "../types";
import { FieldBadge } from "./field-badge";
import {
  CardAction,
  HiddenBadge,
  InvisibleBadge,
  TechnicalBadge,
  TechnicalEntries,
  type TechnicalEntry,
  TechnicalRow,
} from "./technical-card";

export const FieldItem = (props: { field: FieldInfo; selected?: boolean }) => {
  const sidebar = useSidebar();
  const debugInfo = () => props.field.debugInfo;
  const invisible = () => debugInfo()?.invisible ?? props.field.invisibleCondition;
  const hasBadge = () =>
    props.field.hiddenReason ||
    props.field.canBeInvisible ||
    props.field.canBeRequired ||
    props.field.canBeReadonly ||
    debugInfo()?.invisible ||
    debugInfo()?.compute ||
    debugInfo()?.related ||
    debugInfo()?.store;

  const currentModel = () => sidebar.viewInfo()?.currentModel;
  const openDetails = () =>
    sidebar.openFieldDetails({
      model: debugInfo()?.resModel ?? currentModel() ?? "",
      fieldName: props.field.name,
    });

  const entries = (): TechnicalEntry[] => {
    const info = debugInfo();
    return [
      { label: t("technical_list.field_item.value"), value: props.field.value },
      {
        label: t("technical_list.field_item.model"),
        value: info?.resModel !== currentModel() && info?.resModel,
      },
      { label: t("technical_list.field_item.relation"), value: info?.relation },
      { label: t("technical_list.field_item.widget"), value: info?.widget },
      { label: t("technical_list.field_item.domain"), value: info?.domain },
      { label: t("technical_list.field_item.context"), value: info?.context },
      { label: t("technical_list.field_item.selection"), value: info?.selection },
      {
        label: t("technical_list.field_item.required_condition"),
        value: isDynamicCondition(info?.required) && info?.required,
      },
      {
        label: t("technical_list.field_item.readonly_condition"),
        value: isDynamicCondition(info?.readonly) && info?.readonly,
      },
      {
        label: t("technical_list.field_item.invisible_condition"),
        value: isDynamicCondition(invisible()) && invisible(),
      },
    ];
  };

  return (
    <TechnicalRow
      target={{ kind: "field", name: props.field.name }}
      selected={props.selected}
      type={props.field.type}
      hasFlags={!!(props.field.label || hasBadge())}
      name={
        <CopyableText
          value={props.field.name}
          title={t("technical_list.field_item.copy_hint")}
          class="text-xs"
        />
      }
      flags={
        <span class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <Show when={props.field.label}>
            <span class="max-w-full min-w-0 truncate text-ui text-ink-2" title={props.field.label}>
              {props.field.label}
            </span>
          </Show>
          <HiddenBadge reason={props.field.hiddenReason} />
          <FieldBadge
            kind="required"
            possible={props.field.canBeRequired}
            modifier={debugInfo()?.required}
          />
          <FieldBadge
            kind="readonly"
            possible={props.field.canBeReadonly}
            modifier={debugInfo()?.readonly}
          />
          <InvisibleBadge value={invisible()} />
          <Show when={debugInfo()?.compute}>
            <TechnicalBadge>{t("technical_list.field_item.compute")}</TechnicalBadge>
          </Show>
          <Show when={debugInfo()?.related}>
            <TechnicalBadge>{t("technical_list.field_item.related")}</TechnicalBadge>
          </Show>
          <Show when={debugInfo()?.store}>
            <TechnicalBadge>{t("technical_list.field_item.store")}</TechnicalBadge>
          </Show>
        </span>
      }
      actions={
        <CardAction
          icon={InformationCircleIcon}
          label={t("technical_list.field_details.more_details")}
          onClick={openDetails}
        />
      }
    >
      <TechnicalEntries items={entries()} />
    </TechnicalRow>
  );
};
