import { createEffect, createMemo, createResource, createSignal, on, untrack } from "solid-js";

import { getRelation } from "@/services/content-script-rpc-service";
import { Logger } from "@/services/logger";
import { getOdooVersion } from "@/utils/odoo-page";

import { findViewOfElement, readDisplayedView } from "../page-info";
import type { ElementTarget } from "../types";
import { readPickedArchTarget } from "./arch-page-map";
import { loadArch, type DisplayedView, type LoadedArch } from "./arch-source";
import { parseSpecs, type InheritanceSpec } from "./inheritance-spec";
import { findInInlineForms, locateInViews, type LocatedElement } from "./locate-view";
import { templateView } from "./template-source";
import { createTemplateTool, NOT_LOCATED, type PickResult } from "./template-tool";
import { evaluatorFor } from "./xpath-expression";
import { findArchElements, findArchTwins, generateXPath } from "./xpath-generator";
import { traceXPath, type XPathTrace } from "./xpath-trace";

export interface SpecResult {
  spec: InheritanceSpec;
  trace: XPathTrace;
}

export interface ArchOccurrence {
  loaded: LoadedArch;
  element: Element;
}

const sameView = (a: DisplayedView | null, b: DisplayedView | null) =>
  a?.model === b?.model && a?.viewType === b?.viewType && a?.viewId === b?.viewId;

export const isTemplate = (view: DisplayedView | null) => view?.viewType === "qweb";

const viewKey = (view: DisplayedView) => `${view.model}/${view.viewType}/${view.viewId}`;

export const createXPathTool = () => {
  const [input, setInput] = createSignal("");
  const [mainView, setMainView] = createSignal<DisplayedView | null>(null, { equals: sameView });
  /** A dialog or an x2many sub-view loaded on its own, picked on the page. */
  const [otherView, setOtherView] = createSignal<DisplayedView | null>(null, {
    equals: sameView,
  });
  const [pickError, setPickError] = createSignal(false);
  const [pickCandidates, setPickCandidates] = createSignal<LocatedElement[]>([]);
  const [isTyped, setIsTyped] = createSignal(false);
  /** Kept when a parent of the match is targeted, so that the way back down stays visible. */
  const [trailEnd, setTrailEnd] = createSignal<Element | null>(null);
  const current = () => otherView() ?? mainView();
  const isOnTemplate = createMemo(() => isTemplate(current()));
  const templates = createTemplateTool();

  const cache = new Map<string, Promise<LoadedArch>>();
  const archOf = (view: DisplayedView) => {
    const key = viewKey(view);
    if (!cache.has(key)) {
      cache.set(
        key,
        loadArch(view).catch((error) => {
          cache.delete(key);
          throw error;
        }),
      );
    }
    return cache.get(key)!;
  };

  const [requested, setRequested] = createSignal<ReadonlySet<string>>(new Set());
  const isRequested = () => {
    const view = current();
    return !!view && requested().has(viewKey(view));
  };
  const load = () => {
    const view = current();
    if (view) setRequested((keys) => new Set(keys).add(viewKey(view)));
  };

  const [arch, { refetch }] = createResource(
    () => isRequested() && !isTemplate(current()) && current(),
    archOf,
  );
  const loaded = () => {
    if (!isRequested()) return undefined;
    const view = current();
    // Not a resource: it would keep the arch of the previous page while the next one loads.
    if (view && isTemplate(view)) return templates.archOf(view.model);
    return arch.error ? undefined : arch.latest;
  };
  const loadError = () => {
    if (!isRequested()) return null;
    return isTemplate(current()) ? templates.error() : (arch.error as unknown);
  };
  createEffect(() => {
    if (templates.surface() && isRequested() && isTemplate(current())) templates.load();
  });

  /** Typing may show another template, but this one stays preferred. */
  let chosenTemplate: string | null = null;
  let lastPick = 0;

  const clearPick = () => {
    setPickError(false);
    setPickCandidates([]);
    setTrailEnd(null);
  };

  createEffect(
    on(
      mainView,
      () => {
        chosenTemplate = null;
        lastPick++;
        clearPick();
        setOtherView(null);
      },
      { defer: true },
    ),
  );

  const parsed = createMemo(() => parseSpecs(input()));

  const showView = (view: DisplayedView) => {
    setOtherView(sameView(view, mainView()) ? null : view);
    load();
  };

  const selectTemplate = (key: string) => {
    clearPick();
    chosenTemplate = key;
    showView(templateView(key));
  };

  const matchingTemplates = createMemo(() => {
    const value = parsed();
    if (!isTyped() || !isOnTemplate() || "error" in value || value.inheritRef) return [];
    return templates.search(value.specs);
  });

  const showMatchingTemplate = () => {
    if (!isOnTemplate()) return;
    const chosen = chosenTemplate ?? mainView()!.model;
    if (!input().trim()) return showView(templateView(chosen));
    const value = parsed();
    if ("error" in value || value.inheritRef) return;
    const matches = matchingTemplates();
    const candidates = matches.length > 0 ? matches : templates.nearest(value.specs);
    const best =
      candidates.find(({ key }) => key === chosen) ??
      candidates.find(({ key }) => key === current()!.model) ??
      candidates.find(({ elements }) => elements.some(templates.isRendered)) ??
      candidates[0];
    if (best) showView(templateView(best.key));
  };

  createEffect(
    on(templates.isLoaded, (isLoaded) => {
      if (isLoaded && isTyped() && !chosenTemplate) showMatchingTemplate();
    }),
  );

  createEffect(() => {
    const value = parsed();
    const ref = "specs" in value ? value.inheritRef : null;
    if (ref && templates.keys().includes(ref)) untrack(() => selectTemplate(ref));
  });

  const inheritRefOfCurrent = () => {
    const xmlId = loaded()?.view?.xml_id;
    if (xmlId) return xmlId;
    const view = current();
    // The copy of a website has no XML ID, but keeps the key of the template it comes from.
    return view && isTemplate(view) && view.model.includes(".") ? view.model : null;
  };

  const results = createMemo((): SpecResult[] => {
    const currentArch = loaded();
    const value = parsed();
    if (!currentArch || "error" in value) return [];
    const evaluate = evaluatorFor(currentArch.doc);
    return value.specs.map((spec) => ({
      spec,
      trace: traceXPath(spec.expr, evaluate, currentArch.doc.documentElement),
    }));
  });

  const locate = async (element: Element): Promise<LocatedElement | null> => {
    const main = mainView();
    const host = findViewOfElement(element) ?? main;
    const target = readPickedArchTarget(element);
    if (!host || !target) return null;
    if (main && !host.viewId && !sameView(host, main)) {
      const inline = findInInlineForms((await archOf(main)).doc, target);
      if (inline) return { view: main, element: inline };
    }
    return locateInViews(host, target, {
      archOf,
      relationOf: getRelation,
      listViewType: (getOdooVersion() ?? 0) >= 18 ? "list" : "tree",
    });
  };

  const locatePick = async (element: Element): Promise<PickResult> => {
    if (isTemplate(mainView())) {
      return templates.pick(element);
    }
    return { located: await locate(element), alternatives: [] };
  };

  const pick = async (element: Element) => {
    const pickId = ++lastPick;
    load();
    const { located, alternatives } = await locatePick(element).catch((error) => {
      Logger.error("Failed to locate the picked element in the arch:", error);
      return NOT_LOCATED;
    });
    if (pickId !== lastPick) return;
    setPickError(!located);
    setPickCandidates(alternatives.length > 0 && located ? [located, ...alternatives] : []);
    if (located) target(located);
  };

  const target = ({ view, element }: LocatedElement) => {
    showView(view);
    if (isTemplate(view)) chosenTemplate = view.model;
    setIsTyped(false);
    setTrailEnd(null);
    setInput(generateXPath(element).expr);
  };

  /** `elements` is empty when the view hides the target. */
  const findOccurrences = async (
    target: ElementTarget,
    elements: Element[],
  ): Promise<ArchOccurrence[]> => {
    const main = mainView();
    if (isTemplate(main)) return [];
    if (elements.length === 0) {
      if (!main) return [];
      const loaded = await archOf(main);
      return findArchElements(loaded.doc, {
        tag: target.kind,
        name: target.name,
        fieldPath: [],
      }).map((element) => ({ loaded, element }));
    }
    // One element per place in the arch: the cells of a list column all lead to the same node.
    const distinct = new Map(
      elements.map((element) => [
        JSON.stringify([findViewOfElement(element), readPickedArchTarget(element)]),
        element,
      ]),
    );
    const occurrences = new Map<Element, ArchOccurrence>();
    for (const pageElement of distinct.values()) {
      const located = await locate(pageElement);
      if (!located) continue;
      const loaded = await archOf(located.view);
      for (const element of findArchTwins(located.element)) {
        occurrences.set(element, { loaded, element });
      }
    }
    return [...occurrences.values()];
  };

  return {
    input,
    setInput: (value: string) => {
      clearPick();
      setIsTyped(true);
      setInput(value);
      showMatchingTemplate();
    },
    otherTemplates: () => matchingTemplates().filter(({ key }) => key !== current()?.model),
    pickCandidates,
    targetCandidate: target,
    trailEnd,
    targetFromTrail: (value: string, end: Element) => {
      clearPick();
      setTrailEnd(end);
      setInput(value);
    },
    current,
    inheritRefOfCurrent,
    templates,
    selectTemplate,
    isOtherView: () => otherView() !== null,
    backToMainView: () => {
      setOtherView(null);
      load();
    },
    load,
    isRequested,
    loaded,
    loadError,
    parsed,
    results,
    pickError,
    refreshView: () => {
      const displayed = readDisplayedView();
      templates.refresh();
      const root = templates.surface()?.root;
      setMainView(displayed ?? (root ? templateView(root) : null));
    },
    reload: () => {
      clearPick();
      cache.clear();
      templates.forget();
      setRequested(new Set<string>());
      load();
      if (isTemplate(current())) templates.load();
      else void refetch();
    },
    pick: (element: Element) => void pick(element),
    findOccurrences,
  };
};
