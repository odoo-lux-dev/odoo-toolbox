import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  useContext,
  type JSX,
} from "solid-js";

import {
  TECHNICAL_LIST_COMMAND_EVENT,
  type TechnicalListAction,
} from "@/services/extension-messages";
import { Logger } from "@/services/logger";
import { isOdooError } from "@/services/odoo-error";
import { errorMessage } from "@/utils/error-message";
import { t } from "@/utils/i18n-page";
import { readDatasetSetting } from "@/utils/settings-schema";

import { loadFieldDetails } from "./field-details";
import {
  DEFAULT_FILTERS,
  elementPool,
  fieldTypesOf,
  filterElements,
  type ElementFilters,
} from "./filter-elements";
import { HIGHLIGHT_CLASSES, createHighlighter, scrollIntoViewIfHidden } from "./highlighter";
import { createModalLoader } from "./modal-loader";
import { readDatabaseInfo } from "./page-info";
import type { DatabaseInfo, ElementTarget, FieldInfo, ViewInfo } from "./types";
import { loadOutsideFields, outsideFieldsKey, readPickedInfo, readViewInfo } from "./view-info";
import { findPickTarget, findTargetElements, isScannedNode } from "./view-scanner";
import {
  closedTabOf,
  findPageMatch,
  findXPathPickTarget,
  type PageMatch,
} from "./xpath/arch-page-map";
import { createXPathTool, isTemplate } from "./xpath/xpath-tool";

export type SidebarTab = "elements" | "xpath";

export interface ViewFinderRequest {
  target: ElementTarget;
  elements: Element[];
}

/** Marks the panel root: clicks inside it are never picked. */
export const PANEL_ATTRIBUTE = "data-technical-list-panel";

const columnOf = (target: ElementTarget) => (target.kind === "field" ? target.column : undefined);

const eventTarget = (event: Event) => (event.composedPath()[0] as Element | undefined) ?? null;

/**
 * State and behavior of the technical list. Created once by `SidebarProvider`: it owns the
 * listeners and observers put on the Odoo page.
 */
const createSidebarStore = () => {
  const position = readDatasetSetting("technicalListPosition");
  const [isExpanded, setExpanded] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal<SidebarTab>("elements");
  const [isSelectionMode, setSelectionMode] = createSignal(false);
  const [selectedElement, setSelectedElement] = createSignal<Element | null>(null);
  const [viewInfo, setViewInfo] = createSignal<ViewInfo | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [dbInfo, setDbInfo] = createSignal<DatabaseInfo | null>(null);

  const [filters, setFilters] = createSignal<ElementFilters>(DEFAULT_FILTERS);
  const [outsideFields, setOutsideFields] = createSignal<FieldInfo[]>([]);
  const [outsideKey, setOutsideKey] = createSignal<string | null>(null);
  const [outsideLoading, setOutsideLoading] = createSignal(false);
  const [outsideError, setOutsideError] = createSignal<string | null>(null);
  const [outsideValuesError, setOutsideValuesError] = createSignal<{
    name: string;
    message: string;
  } | null>(null);
  const [expandedSections, setExpandedSections] = createSignal<ReadonlySet<string>>(new Set());

  const cardHighlight = createHighlighter(HIGHLIGHT_CLASSES.card);
  const hoverHighlight = createHighlighter(HIGHLIGHT_CLASSES.hover);
  const selectedHighlight = createHighlighter(HIGHLIGHT_CLASSES.selected);

  const xpath = createXPathTool();
  const fieldDetails = createModalLoader(loadFieldDetails);
  const viewFinder = createModalLoader(({ target, elements }: ViewFinderRequest) =>
    xpath.findOccurrences(target, elements),
  );
  const isXPathTab = () => activeTab() === "xpath";

  const isWebsite = () => viewInfo()?.websiteInfo != null;
  const canSelect = () =>
    isXPathTab() ? !!xpath.current() : !isWebsite() && !!viewInfo()?.technicalFields.length;
  const isOnTemplate = () => isTemplate(xpath.current());
  const pickTarget = (start: Element) => {
    if (!isXPathTab()) return findPickTarget(start);
    return isOnTemplate() ? xpath.templates.pickTarget(start) : findXPathPickTarget(start);
  };
  const elementCount = () =>
    (viewInfo()?.technicalFields.length ?? 0) + (viewInfo()?.technicalButtons.length ?? 0);
  const hiddenCount = () =>
    (viewInfo()?.hidden?.fields.length ?? 0) + (viewInfo()?.hidden?.buttons.length ?? 0);

  const filtered = createMemo(() => filterElements(viewInfo(), outsideFields(), filters()));
  const poolCount = () => {
    const pool = elementPool(viewInfo(), outsideFields(), filters());
    return pool.fields.length + pool.buttons.length;
  };
  const fieldTypes = createMemo(() => fieldTypesOf(viewInfo(), outsideFields()));
  const countWith = (patch: Partial<ElementFilters>) => {
    const result = filterElements(viewInfo(), outsideFields(), { ...filters(), ...patch });
    return result.fields.length + result.buttons.length;
  };

  const forgetOutsideFields = () => {
    setOutsideKey(null);
    setOutsideFields([]);
    setOutsideError(null);
    setOutsideValuesError(null);
    setFilters((current) => ({ ...current, showOutside: false }));
  };

  const showOutsideFields = async (show: boolean) => {
    setFilters((current) => ({ ...current, showOutside: show }));
    const info = viewInfo();
    const key = outsideFieldsKey(info);
    if (!show || !info?.currentModel || !key || key === outsideKey() || outsideLoading()) return;
    setOutsideLoading(true);
    setOutsideError(null);
    setOutsideValuesError(null);
    try {
      const { fields, valuesError } = await loadOutsideFields({
        ...info,
        currentModel: info.currentModel,
      });
      if (outsideFieldsKey(viewInfo()) !== key) return;
      setOutsideFields(fields);
      setOutsideKey(key);
      if (valuesError) {
        Logger.warn("Failed to read the values of the fields outside the view:", valuesError);
        const message = errorMessage(valuesError, t("technical_list.side_panel.outside_error"));
        const name = isOdooError(valuesError)
          ? valuesError.odooError.exceptionName?.split(".").pop()
          : undefined;
        setOutsideValuesError({ name: name ?? message, message });
      }
    } catch (err) {
      Logger.error("Failed to load the fields outside the view:", err);
      setOutsideError(errorMessage(err, t("technical_list.side_panel.outside_error")));
    } finally {
      setOutsideLoading(false);
    }
  };

  const picked = createMemo(() => {
    const element = selectedElement();
    return element ? readPickedInfo(element) : null;
  });

  createEffect(() => {
    const element = selectedElement();
    selectedHighlight.show(element ? [element] : []);
  });

  const refresh = () => {
    setError(null);
    try {
      const info = readViewInfo();
      setViewInfo(info);
      if (outsideKey() && outsideKey() !== outsideFieldsKey(info)) forgetOutsideFields();
      xpath.refreshView();
    } catch (err) {
      Logger.error("Failed to get view info:", err);
      setError(errorMessage(err, t("technical_list.errors.failed_view")));
    }
  };

  onMount(() => {
    refresh();
    // A standalone report has no web client.
    if (!window.odoo) {
      setActiveTab("xpath");
      return;
    }
    try {
      setDbInfo(readDatabaseInfo());
    } catch (err) {
      Logger.error("Failed to get database info:", err);
    }
  });

  const exitSelectionMode = () => {
    setSelectedElement(null);
    hoverHighlight.clear();
    setSelectionMode(false);
  };

  const toggleSelectionMode = () => {
    if (isSelectionMode()) {
      exitSelectionMode();
    } else if (canSelect()) {
      xpath.refreshView();
      setSelectionMode(true);
    }
  };

  const leaveCards = () => {
    setRevealed(null);
    fieldDetails.cancel();
    viewFinder.cancel();
    cardHighlight.clear();
    exitSelectionMode();
  };

  const closePanel = () => {
    leaveCards();
    setExpanded(false);
  };

  const openPanel = () => {
    refresh();
    setExpanded(true);
  };

  const togglePanel = () => (isExpanded() ? closePanel() : openPanel());

  /** Tracks the rescans of the page, as opening a notebook tab changes the match. */
  const pageMatch = (archElement: Element): PageMatch => {
    viewInfo();
    return isOnTemplate()
      ? (xpath.templates.pageMatch(archElement) ?? { kind: "none", elements: [] })
      : findPageMatch(archElement);
  };

  const highlightElements = (elements: Element[]) => {
    cardHighlight.show(elements);
    scrollIntoViewIfHidden(elements[0]);
  };

  const [revealed, setRevealed] = createSignal<Element | null>(null);
  let openedTab: Element | null = null;
  const reveal = (archElement: Element) => {
    openedTab = null;
    setRevealed(archElement);
  };
  createEffect(() => {
    const archElement = revealed();
    if (!archElement) return;
    const match = pageMatch(archElement);
    const closedTab = closedTabOf(match);
    if (!closedTab) {
      setRevealed(null);
      if (match.kind === "exact" || match.kind === "inside") highlightElements(match.elements);
      else cardHighlight.clear();
    } else if (closedTab !== openedTab) {
      openedTab = closedTab;
      closedTab.click();
    }
  });

  const handleEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // Escape in an open modal only closes that modal. The lists of Odoo 20 listen on the window and
    // prevent the default action, which is what closes a native dialog.
    if (event.composedPath().some((node) => node instanceof HTMLDialogElement)) {
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    if (selectedElement()) setSelectedElement(null);
    else if (isSelectionMode()) exitSelectionMode();
    else if (isExpanded()) closePanel();
  };
  document.addEventListener("keydown", handleEscape);
  onCleanup(() => document.removeEventListener("keydown", handleEscape));

  const handleCommand = (event: Event) => {
    const action = (event as CustomEvent<TechnicalListAction>).detail;
    if (action === "toggle-panel") togglePanel();
    if (action === "toggle-selection") {
      if (!isExpanded()) openPanel();
      toggleSelectionMode();
    }
  };
  document.addEventListener(TECHNICAL_LIST_COMMAND_EVENT, handleCommand);
  onCleanup(() => document.removeEventListener(TECHNICAL_LIST_COMMAND_EVENT, handleCommand));

  // Selection mode: capture listeners so the Odoo page doesn't react to the picking click.
  createEffect(() => {
    if (!isSelectionMode()) return;

    const onMouseOver = (event: MouseEvent) => {
      const start = eventTarget(event);
      const target = start && pickTarget(start);
      if (target && target !== selectedElement()) hoverHighlight.show([target]);
    };
    const onMouseOut = () => hoverHighlight.clear();
    const onClick = (event: MouseEvent) => {
      const start = eventTarget(event);
      if (!start || start.closest(`[${PANEL_ATTRIBUTE}]`)) return;
      const target = pickTarget(start);
      if (!target) {
        refresh();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      hoverHighlight.clear();
      if (isXPathTab()) {
        xpath.pick(target);
        exitSelectionMode();
      } else {
        setSelectedElement(target);
      }
    };

    // The events of a page in an iframe do not reach this one.
    const pages = new Set([document, xpath.templates.surface()?.doc ?? document]);
    for (const page of pages) {
      page.addEventListener("mouseover", onMouseOver, true);
      page.addEventListener("mouseout", onMouseOut, true);
      page.addEventListener("click", onClick, true);
    }
    document.body.style.cursor = "crosshair";
    onCleanup(() => {
      for (const page of pages) {
        page.removeEventListener("mouseover", onMouseOver, true);
        page.removeEventListener("mouseout", onMouseOut, true);
        page.removeEventListener("click", onClick, true);
      }
      document.body.style.cursor = "";
    });
  });

  const handleFrameLoad = (event: Event) => {
    if (isExpanded() && (event.target as Node).nodeName === "IFRAME") refresh();
  };
  document.addEventListener("load", handleFrameLoad, true);
  onCleanup(() => document.removeEventListener("load", handleFrameLoad, true));

  // Rescan when Odoo re-renders fields or buttons while the panel is in use.
  createEffect(() => {
    if (!isExpanded() && !isSelectionMode()) return;
    const observer = new MutationObserver((mutations) => {
      const changed = mutations.some((mutation) =>
        [...mutation.addedNodes, ...mutation.removedNodes].some(isScannedNode),
      );
      if (!changed) return;
      const selected = selectedElement();
      if (selected && !selected.isConnected) setSelectedElement(null);
      refresh();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  onCleanup(() => {
    cardHighlight.clear();
    hoverHighlight.clear();
    selectedHighlight.clear();
  });

  return {
    position,
    isExpanded,
    activeTab,
    setActiveTab: (tab: SidebarTab) => {
      const selected = selectedElement();
      leaveCards();
      setActiveTab(tab);
      if (tab !== "xpath") return;
      if (selected) xpath.pick(selected);
      else xpath.load();
    },
    openInXPath: (target: ElementTarget, selected: boolean) => {
      const element = selected ? selectedElement() : findTargetElements(target)[0];
      leaveCards();
      setActiveTab("xpath");
      if (element) xpath.pick(element);
      else xpath.load();
    },
    xpath,
    pageMatch,
    reveal,
    isSelectionMode,
    viewInfo,
    error,
    dbInfo,
    isWebsite,
    canSelect,
    elementCount,
    hiddenCount,
    filtered,
    poolCount,
    fieldTypes,
    countWith,
    outsideLoading,
    outsideLoaded: () => outsideKey() !== null,
    outsideCount: () => outsideFields().length,
    outsideError,
    outsideValuesError,
    showOutsideFields,
    picked,
    fieldDetails,

    filters,
    setFilter: <K extends keyof ElementFilters>(key: K, value: ElementFilters[K]) =>
      setFilters((current) => ({ ...current, [key]: value })),
    setFilters,
    resetFilters: () => setFilters(DEFAULT_FILTERS),

    isSectionExpanded: (id: string) => expandedSections().has(id),
    toggleSection: (id: string) => {
      const next = new Set(expandedSections());
      if (!next.delete(id)) next.add(id);
      setExpandedSections(next);
    },

    refresh,
    togglePanel,
    closePanel,
    toggleSelectionMode,
    highlight: (target: ElementTarget) => highlightElements(findTargetElements(target)),
    highlightElements,
    clearHighlight: cardHighlight.clear,
    viewFinder,
    isFindingViews: (target: ElementTarget) => {
      const pending = viewFinder.pending()?.target;
      return (
        pending?.kind === target.kind &&
        pending.name === target.name &&
        columnOf(pending) === columnOf(target)
      );
    },
    openViewFinder: (target: ElementTarget, selected: boolean) => {
      const element = selected ? selectedElement() : null;
      void viewFinder.open({
        target,
        elements: element ? [element] : findTargetElements(target),
      });
    },
  };
};

export type SidebarStore = ReturnType<typeof createSidebarStore>;

const SidebarContext = createContext<SidebarStore>();

export const SidebarProvider = (props: { children: JSX.Element }) => (
  <SidebarContext.Provider value={createSidebarStore()}>{props.children}</SidebarContext.Provider>
);

export const useSidebar = (): SidebarStore => {
  const store = useContext(SidebarContext);
  if (!store) throw new Error("useSidebar must be used inside SidebarProvider");
  return store;
};
