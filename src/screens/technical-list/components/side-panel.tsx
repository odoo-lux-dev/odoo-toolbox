import {
  AlertCircleIcon,
  Cancel01Icon,
  FilterIcon,
  InformationCircleIcon,
  Select02Icon,
  ZoomInAreaIcon,
} from "@hugeicons/core-free-icons";
import { For, Match, Show, Switch, type JSX } from "solid-js";

import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { StateMessage } from "@/components/ui/status";
import { Tab, Tabs } from "@/components/ui/tabs";
import { getDir, t } from "@/utils/i18n-page";

import { PANEL_ATTRIBUTE, useSidebar, type SidebarTab } from "../sidebar-store";
import { ButtonItem } from "./button-item";
import { DatabaseInfoSection } from "./database-info";
import { ElementFiltersCard } from "./element-filters";
import { FieldDetailsModal } from "./field-details-modal";
import { FieldItem } from "./field-item";
import { RecordInfoSection } from "./record-info";
import { ViewFinderModal } from "./view-finder-modal";
import { WebsiteInfoSection } from "./website-info";
import { XPathPanel } from "./xpath-panel";

export const TECHNICAL_PANEL_ID = "x-odoo-technical-list-panel";
const PANEL_TITLE_ID = "x-odoo-technical-list-title";
const TAB_PANEL_ID = "x-odoo-technical-list-tabpanel";
const tabId = (tab: SidebarTab) => `x-odoo-technical-list-tab-${tab}`;

const iconProps = { strokeWidth: 1.6 } as const;

const ErrorState = (props: { message: string; onRetry: () => void }) => (
  <StateMessage
    tone="error"
    icon={<HugeiconsIcon icon={AlertCircleIcon} size={20} {...iconProps} />}
    title={t("technical_list.states.error_title")}
    description={props.message}
    action={
      <Button color="primary" size="sm" class="text-xs" onClick={() => props.onRetry()}>
        {t("technical_list.states.retry")}
      </Button>
    }
  />
);

const SelectButton = () => {
  const sidebar = useSidebar();
  const active = () => sidebar.isSelectionMode();

  return (
    <Button
      variant={active() ? "soft" : "outline"}
      color={active() ? "accent" : undefined}
      size="sm"
      class={cx(
        "gap-1.5 px-2.5 text-ui font-medium",
        active() ? undefined : "border-line text-ink-2",
      )}
      aria-label={t("technical_list.side_panel.select_element")}
      aria-pressed={active()}
      title={
        active()
          ? t("technical_list.side_panel.exit_selection")
          : t("technical_list.side_panel.select_element")
      }
      onClick={sidebar.toggleSelectionMode}
    >
      <HugeiconsIcon icon={Select02Icon} size={16} {...iconProps} />
      <span class="max-[22rem]:hidden">{t("technical_list.side_panel.select")}</span>
    </Button>
  );
};

const SidePanelTabs = () => {
  const sidebar = useSidebar();
  const tabs = (): { id: SidebarTab; label: string }[] => [
    { id: "elements", label: t("technical_list.side_panel.elements_tab") },
    { id: "xpath", label: t("technical_list.side_panel.xpath_tab") },
  ];

  return (
    <Tabs class="-mb-px min-w-0 px-1">
      <For each={tabs()}>
        {(tab) => (
          <Tab
            id={tabId(tab.id)}
            aria-controls={TAB_PANEL_ID}
            active={sidebar.activeTab() === tab.id}
            onClick={() => sidebar.setActiveTab(tab.id)}
          >
            {tab.label}
          </Tab>
        )}
      </For>
    </Tabs>
  );
};

const SidePanelHeader = () => {
  const sidebar = useSidebar();

  return (
    <header class="flex min-h-12 flex-none items-stretch justify-between gap-2.5 border-b border-solid border-line pe-3">
      <h2
        id={PANEL_TITLE_ID}
        class={
          sidebar.isWebsite()
            ? "m-0 min-w-0 self-center truncate ps-4 font-display text-title font-medium text-ink"
            : "sr-only"
        }
      >
        {t("technical_list.floating_button.title")}
      </h2>
      <Show when={!sidebar.isWebsite()}>
        <SidePanelTabs />
      </Show>
      <div class="flex flex-none items-center gap-1">
        <Show when={sidebar.canSelect()}>
          <SelectButton />
        </Show>
        <IconButton
          label={t("technical_list.side_panel.close")}
          variant="ghost"
          size="sm"
          circle={false}
          square
          class="text-ink-3"
          onClick={sidebar.closePanel}
          icon={<HugeiconsIcon icon={Cancel01Icon} size={16} {...iconProps} />}
        />
      </div>
    </header>
  );
};

const SummaryHint = (props: { children: JSX.Element }) => (
  <span class="ms-auto inline-flex items-center gap-1 text-ui text-ink-3">
    <HugeiconsIcon icon={InformationCircleIcon} size={12} {...iconProps} />
    {props.children}
  </span>
);

const SidePanelSummary = (props: { totalFields: number; totalButtons: number }) => {
  const sidebar = useSidebar();
  return (
    <div class="flex flex-none flex-wrap items-center gap-x-2 gap-y-1 border-b border-solid border-line px-4 py-2">
      <Show
        when={sidebar.isWebsite()}
        fallback={
          <>
            <span class="text-ui text-ink-2 tabular-nums">
              {props.totalFields} {t("technical_list.side_panel.fields_found")}
              <Show when={props.totalButtons > 0}>
                {" · "}
                {props.totalButtons} {t("technical_list.side_panel.buttons_found")}
              </Show>
            </span>
            <SummaryHint>{t("technical_list.side_panel.hover_hint")}</SummaryHint>
          </>
        }
      >
        <span class="text-ui text-ink-2">{t("technical_list.side_panel.website_info")}</span>
        <SummaryHint>{t("technical_list.side_panel.click_to_copy")}</SummaryHint>
      </Show>
    </div>
  );
};

const ListSection = (props: { title: string; count: number; children: JSX.Element }) => (
  <section class="pt-3">
    <div class="flex items-baseline gap-2 px-4 pb-2">
      <h3 class="m-0 text-ui font-medium text-ink">{props.title}</h3>
      <span class="text-ui text-ink-3 tabular-nums">{props.count}</span>
    </div>
    <div class="flex flex-col gap-2 px-3">{props.children}</div>
  </section>
);

const PanelContent = () => {
  const sidebar = useSidebar();
  const fields = () => sidebar.filtered().fields;
  const buttons = () => sidebar.filtered().buttons;

  return (
    <>
      <Show when={!sidebar.isWebsite() && sidebar.dbInfo()}>
        {(db) => <DatabaseInfoSection dbInfo={db()} />}
      </Show>

      <Show
        when={sidebar.viewInfo()?.websiteInfo}
        fallback={
          <Show when={sidebar.viewInfo()?.currentModel}>
            {(model) => <RecordInfoSection model={model()} info={sidebar.viewInfo()!} />}
          </Show>
        }
      >
        {(websiteInfo) => <WebsiteInfoSection websiteInfo={websiteInfo()} />}
      </Show>

      <Switch>
        <Match when={sidebar.elementCount() + sidebar.hiddenCount() === 0}>
          <Show when={!sidebar.isWebsite()}>
            <div class="px-4 py-3">
              <StateMessage
                icon={<HugeiconsIcon icon={InformationCircleIcon} size={20} {...iconProps} />}
                title={t("technical_list.side_panel.no_fields")}
                description={t("technical_list.states.empty_hint")}
              />
            </div>
          </Show>
        </Match>
        <Match when={true}>
          <ElementFiltersCard />
          <Show when={fields().length > 0}>
            <ListSection title={t("technical_list.side_panel.fields_list")} count={fields().length}>
              <For each={fields()}>{(field) => <FieldItem field={field} />}</For>
            </ListSection>
          </Show>
          <Show when={buttons().length > 0}>
            <ListSection
              title={t("technical_list.side_panel.buttons_list")}
              count={buttons().length}
            >
              <For each={buttons()}>{(button) => <ButtonItem button={button} />}</For>
            </ListSection>
          </Show>
          <Show when={fields().length + buttons().length === 0}>
            <div class="px-4 py-3">
              <StateMessage
                icon={<HugeiconsIcon icon={FilterIcon} size={20} {...iconProps} />}
                title={t("technical_list.side_panel.no_match")}
                action={
                  <Button size="sm" class="text-xs" onClick={sidebar.resetFilters}>
                    {t("technical_list.side_panel.reset_filters")}
                  </Button>
                }
              />
            </div>
          </Show>
        </Match>
      </Switch>
    </>
  );
};

const SelectionHeading = (props: { title: string }) => (
  <div class="mb-1 flex items-center gap-2 px-4 pt-3 pb-1">
    <HugeiconsIcon icon={ZoomInAreaIcon} size={16} {...iconProps} class="text-ink-3" />
    <h3 class="m-0 text-ui font-medium text-ink">{props.title}</h3>
  </div>
);

const SelectionContent = () => {
  const sidebar = useSidebar();

  return (
    <Show
      when={sidebar.picked()}
      keyed
      fallback={
        <div class="mx-4 my-3 rounded-box border border-dashed border-line-strong px-3.5 py-5 text-center">
          <HugeiconsIcon
            icon={Select02Icon}
            size={20}
            {...iconProps}
            class="mx-auto mb-2 text-ink-3"
          />
          <p class="m-0 text-xs text-ink-3">
            {t("technical_list.side_panel.click_element_detail")}
          </p>
        </div>
      }
    >
      {(value) =>
        "field" in value ? (
          <div>
            <SelectionHeading title={t("technical_list.side_panel.selected_field")} />
            <div class="px-3">
              <FieldItem field={value.field} selected />
            </div>
          </div>
        ) : (
          <div>
            <SelectionHeading title={t("technical_list.side_panel.selected_button")} />
            <div class="px-3">
              <ButtonItem button={value.button} selected />
            </div>
          </div>
        )
      }
    </Show>
  );
};

const statusDotClass = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
} as const;

const SidePanelFooter = () => {
  const sidebar = useSidebar();
  const version = () => {
    const value = sidebar.dbInfo()?.version;
    return value ? `Odoo ${value}` : "";
  };

  const status = (): { tone: keyof typeof statusDotClass; label: string } => {
    if (sidebar.error()) return { tone: "error", label: t("technical_list.states.error_title") };
    if (sidebar.isWebsite()) {
      return { tone: "success", label: t("technical_list.website_info.title") };
    }
    if (sidebar.elementCount() === 0) {
      return { tone: "warning", label: t("technical_list.states.no_elements") };
    }
    return {
      tone: "success",
      label: t("technical_list.states.element_count", [sidebar.elementCount()]),
    };
  };

  return (
    <footer class="flex flex-none items-center justify-between gap-2.5 border-t border-solid border-line px-4 py-2 text-ui text-ink-3">
      <span class="min-w-0 truncate font-mono">{version()}</span>
      <span class="inline-flex flex-none items-center gap-1.5 tabular-nums" aria-live="polite">
        <span class={cx("size-1.5 rounded-full", statusDotClass[status().tone])} />
        {status().label}
      </span>
    </footer>
  );
};

export const SidePanel = () => {
  const sidebar = useSidebar();

  return (
    <aside
      id={TECHNICAL_PANEL_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby={PANEL_TITLE_ID}
      aria-hidden={!sidebar.isExpanded()}
      inert={!sidebar.isExpanded()}
      {...{ [PANEL_ATTRIBUTE]: "true" }}
      dir={getDir()}
      onMouseLeave={sidebar.clearHighlight}
      class={cx(
        "fixed top-0 z-1000 flex h-screen w-[400px] flex-col overflow-hidden bg-surface text-ink max-md:w-full",
        // Physical side: the panel position is a user setting, independent of the text direction.
        sidebar.position === "left" ? "left-0 border-r" : "right-0 border-l",
        "border-solid border-line shadow-overlay max-md:border-0 max-md:shadow-none",
        // Hidden once slid out (visibility switches at the end of the closing transition).
        "transition-[transform,visibility] duration-300 ease-theme",
        sidebar.isExpanded() ? "visible" : "invisible",
      )}
      style={{
        transform: sidebar.isExpanded()
          ? "translateX(0)"
          : sidebar.position === "left"
            ? "translateX(-102%)"
            : "translateX(102%)",
      }}
    >
      <SidePanelHeader />
      <Show
        when={
          sidebar.activeTab() === "elements" &&
          !sidebar.isSelectionMode() &&
          !sidebar.error() &&
          sidebar.viewInfo()
        }
      >
        {(info) => (
          <SidePanelSummary
            totalFields={info().technicalFields.length}
            totalButtons={info().technicalButtons.length}
          />
        )}
      </Show>

      <div
        id={TAB_PANEL_ID}
        role={sidebar.isWebsite() ? undefined : "tabpanel"}
        aria-labelledby={sidebar.isWebsite() ? undefined : tabId(sidebar.activeTab())}
        class="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 *:shrink-0"
      >
        <Switch>
          <Match when={sidebar.error()}>
            {(error) => (
              <div class="px-4 py-3">
                <ErrorState message={error()} onRetry={sidebar.refresh} />
              </div>
            )}
          </Match>
          <Match when={sidebar.activeTab() === "xpath" && !sidebar.isWebsite()}>
            <XPathPanel />
          </Match>
          <Match when={sidebar.isSelectionMode()}>
            <SelectionContent />
          </Match>
          <Match when={sidebar.viewInfo()}>
            <PanelContent />
          </Match>
        </Switch>
      </div>

      <SidePanelFooter />
      <FieldDetailsModal />
      <ViewFinderModal />
    </aside>
  );
};
