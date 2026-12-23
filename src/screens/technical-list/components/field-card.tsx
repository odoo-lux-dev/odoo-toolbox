import { SourceCodeIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { For, Show } from "solid-js";

import { CopyableText } from "@/components/ui/copyable-text";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import type { FieldInfo, GroupedColumn } from "../types";
import { FieldItem } from "./field-item";
import { CardAction, TechnicalBadge, TechnicalRow } from "./technical-card";

const ColumnItem = (props: { field: FieldInfo; column: GroupedColumn; selected?: boolean }) => {
  const sidebar = useSidebar();
  const target = () => ({ kind: "field", name: props.field.name }) as const;

  return (
    <TechnicalRow
      target={target()}
      selected={props.selected}
      type={props.field.type}
      hasFlags
      name={
        <CopyableText
          value={props.field.name}
          title={t("technical_list.field_item.copy_column_hint")}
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
          <TechnicalBadge>
            {t("technical_list.field_item.column_count", [String(props.column.fields.length)])}
          </TechnicalBadge>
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
      <div class="mt-2 rounded-tight border border-solid border-line bg-surface-2">
        <p class="m-0 px-3 py-1.5 text-ui text-ink-3">
          {t("technical_list.field_item.column_fields")}
        </p>
        <For each={props.column.fields}>
          {(field) => <FieldItem field={field} column={props.field.name} />}
        </For>
      </div>
    </TechnicalRow>
  );
};

export const FieldCard = (props: { field: FieldInfo; selected?: boolean }) => (
  <Show
    when={props.field.column}
    fallback={<FieldItem field={props.field} selected={props.selected} />}
  >
    {(column) => <ColumnItem field={props.field} column={column()} selected={props.selected} />}
  </Show>
);
