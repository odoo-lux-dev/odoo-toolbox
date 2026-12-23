import {
  DatabaseIcon,
  DatabaseLightningIcon,
  ListViewIcon,
  Shield02Icon,
  ViewIcon,
  ZapIcon,
} from "@hugeicons/core-free-icons";
import { createEffect, createSignal, For, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { HugeiconsIcon, type IconData } from "@/components/ui/hugeicons-icon";
import { openRecords, readRecord, searchIds } from "@/services/content-script-rpc-service";
import { Logger } from "@/services/logger";
import { errorMessage } from "@/utils/error-message";
import { t } from "@/utils/i18n-page";

import { createModalLoader } from "../modal-loader";
import { canOpenViews } from "../page-info";
import { useSidebar } from "../sidebar-store";
import type { ControllerInfo } from "../types";
import { AccessModal } from "./access-modal";
import { loadAccessSections } from "./access-sources";
import { AsyncModal } from "./async-modal";
import { RecordDataViewer } from "./record-data-viewer";
import { loadViews, ViewModal } from "./view-modal";

const actionButtonClass =
  "h-control-sm gap-1 border-line bg-surface-2 px-2 text-ui font-normal text-ink-2 hover:border-accent hover:bg-accent-soft hover:text-accent";

interface ModelAction {
  key: string;
  icon: IconData;
  label: () => string;
  title: () => string;
  visible?: () => boolean;
  disabled?: () => boolean;
  run: () => Promise<void>;
}

const loadRecordData = async ({ model, id }: { model: string; id: number }) => {
  const record = await readRecord(model, id);
  if (!record) throw new Error(t("technical_list.model_actions.no_data"));
  return record;
};

/** Actions of the record card: open the technical records of the current model. */
export const ModelActions = (props: { model: string; info: ControllerInfo }) => {
  const sidebar = useSidebar();
  const model = () => props.model;
  const [running, setRunning] = createSignal<string | null>(null);
  const [actionError, setActionError] = createSignal<string | null>(null);
  const viewsAvailable = canOpenViews();
  const recordData = createModalLoader(loadRecordData);
  const access = createModalLoader(loadAccessSections);
  const views = createModalLoader(loadViews);

  createEffect(() => {
    if (sidebar.isExpanded()) return;
    for (const loader of [recordData, access, views]) loader.cancel();
  });

  const openModelRecords = async (target: string, domain: unknown[], title: string) =>
    openRecords(target, { ids: await searchIds(target, domain) }, title);

  const actions: ModelAction[] = [
    {
      key: "fields",
      icon: ListViewIcon,
      label: () => t("technical_list.model_actions.fields"),
      title: () => t("technical_list.model_actions.view_fields"),
      visible: () => viewsAvailable,
      run: () =>
        openModelRecords(
          "ir.model.fields",
          [["model", "=", model()]],
          t("technical_list.model_actions.view_title_fields", [model()]),
        ),
    },
    {
      key: "view",
      icon: ViewIcon,
      label: () => t("technical_list.model_actions.view"),
      title: () => t("technical_list.model_actions.view_view"),
      disabled: () => !props.info.viewType,
      run: () => views.open({ model: model(), viewType: props.info.viewType ?? "" }),
    },
    {
      key: "access",
      icon: Shield02Icon,
      label: () => t("technical_list.model_actions.access"),
      title: () => t("technical_list.model_actions.view_access_modal"),
      run: () => access.open(model()),
    },
    {
      key: "server-actions",
      icon: DatabaseLightningIcon,
      label: () => t("technical_list.model_actions.server_actions"),
      title: () => t("technical_list.model_actions.view_server_actions"),
      visible: () => viewsAvailable,
      run: () =>
        openModelRecords(
          "ir.actions.server",
          [["model_id.model", "=", model()]],
          t("technical_list.model_actions.view_title_server", [model()]),
        ),
    },
    {
      key: "current-action",
      icon: ZapIcon,
      label: () => t("technical_list.model_actions.current_action"),
      title: () =>
        t("technical_list.model_actions.view_current_action", [
          props.info.actionType ?? "",
          props.info.actionId ?? "",
        ]),
      visible: () => viewsAvailable && !!props.info.actionType && !!props.info.actionId,
      run: () =>
        openRecords(
          props.info.actionType!,
          { ids: [props.info.actionId!] },
          t("technical_list.model_actions.view_title_action", [
            props.info.actionType!,
            props.info.actionId!,
          ]),
        ),
    },
    {
      key: "data",
      icon: DatabaseIcon,
      label: () => t("technical_list.model_actions.data"),
      title: () => t("technical_list.model_actions.view_record_data"),
      visible: () => !!props.info.currentRecordId,
      run: () => recordData.open({ model: model(), id: props.info.currentRecordId! }),
    },
  ];

  const trigger = async (action: ModelAction) => {
    if (running() !== null) return;
    setRunning(action.key);
    setActionError(null);
    try {
      await action.run();
    } catch (error) {
      Logger.error(`Model action "${action.key}" failed:`, error);
      setActionError(errorMessage(error, String(error)));
    } finally {
      setRunning(null);
    }
  };

  return (
    <div class="flex flex-wrap items-center gap-1.5 border-t border-solid border-line-soft bg-surface-2 px-4 py-2">
      <For each={actions}>
        {(action) => (
          <Show when={action.visible?.() ?? true}>
            <Button
              class={actionButtonClass}
              variant="outline"
              size="xs"
              onClick={() => trigger(action)}
              // Not disabled while it loads: the modal gives the focus back to this button.
              disabled={(running() ?? action.key) !== action.key || !!action.disabled?.()}
              aria-busy={running() === action.key}
              title={action.title()}
            >
              <HugeiconsIcon icon={action.icon} size={13} strokeWidth={1.6} class="text-accent" />
              {running() === action.key
                ? t("technical_list.model_actions.loading")
                : action.label()}
            </Button>
          </Show>
        )}
      </For>
      <Show when={actionError()}>
        <p class="m-0 w-full text-ui text-error-ink" role="alert">
          {actionError()}
        </p>
      </Show>
      <AsyncModal
        loader={recordData}
        title={({ model, id }) =>
          t("technical_list.model_actions.record_data_title", [model, String(id)])
        }
        size="xl"
        boxClass="max-w-[800px]"
      >
        {(data) => <RecordDataViewer data={data} />}
      </AsyncModal>
      <AccessModal loader={access} canOpenDetails={viewsAvailable} />
      <ViewModal loader={views} />
    </div>
  );
};
