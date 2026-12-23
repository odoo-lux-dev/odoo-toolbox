import { createEffect, createMemo, createResource, createSignal, on } from "solid-js";

import { getRelation } from "@/services/content-script-rpc-service";
import { Logger } from "@/services/logger";
import { getOdooVersion } from "@/utils/odoo-page";

import { findViewOfElement, readDisplayedView } from "../page-info";
import type { ElementTarget } from "../types";
import { readPickedArchTarget } from "./arch-page-map";
import { loadArch, type DisplayedView, type LoadedArch } from "./arch-source";
import { parseSpecs, type InheritanceSpec } from "./inheritance-spec";
import { findInInlineForms, locateInViews, type LocatedElement } from "./locate-view";
import { toStandardXPath } from "./xpath-expression";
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

const evaluatorFor = (doc: XMLDocument) => (expr: string) => {
  const result = doc.evaluate(
    toStandardXPath(expr),
    doc.documentElement,
    null,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    null,
  );
  return Array.from({ length: result.snapshotLength }, (_, index) => result.snapshotItem(index)!);
};

const sameView = (a: DisplayedView | null, b: DisplayedView | null) =>
  a?.model === b?.model && a?.viewType === b?.viewType && a?.viewId === b?.viewId;

const viewKey = (view: DisplayedView) => `${view.model}/${view.viewType}/${view.viewId}`;

export const createXPathTool = () => {
  const [input, setInput] = createSignal("");
  const [mainView, setMainView] = createSignal<DisplayedView | null>(null, { equals: sameView });
  /** A dialog or an x2many sub-view loaded on its own, picked on the page. */
  const [otherView, setOtherView] = createSignal<DisplayedView | null>(null, {
    equals: sameView,
  });
  const [pickError, setPickError] = createSignal(false);
  /** Kept when a parent of the match is targeted, so that the way back down stays visible. */
  const [trailEnd, setTrailEnd] = createSignal<Element | null>(null);
  const current = () => otherView() ?? mainView();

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

  const [arch, { refetch }] = createResource(() => isRequested() && current(), archOf);
  const loaded = () => (!isRequested() || arch.error ? undefined : arch.latest);

  createEffect(on(mainView, () => setOtherView(null), { defer: true }));

  const parsed = createMemo(() => parseSpecs(input()));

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

  let lastPick = 0;
  const pick = async (element: Element) => {
    const pickId = ++lastPick;
    load();
    const located = await locate(element).catch((error) => {
      Logger.error("Failed to locate the picked element in the arch:", error);
      return null;
    });
    if (pickId !== lastPick) return;
    setPickError(!located);
    if (!located) return;
    setOtherView(sameView(located.view, mainView()) ? null : located.view);
    load();
    setTrailEnd(null);
    setInput(generateXPath(located.element).expr);
  };

  /** `elements` is empty when the view hides the target. */
  const findOccurrences = async (
    target: ElementTarget,
    elements: Element[],
  ): Promise<ArchOccurrence[]> => {
    const main = mainView();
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
      setPickError(false);
      setTrailEnd(null);
      setInput(value);
    },
    trailEnd,
    targetFromTrail: (value: string, end: Element) => {
      setPickError(false);
      setTrailEnd(end);
      setInput(value);
    },
    current,
    isOtherView: () => otherView() !== null,
    backToMainView: () => {
      setOtherView(null);
      load();
    },
    load,
    isRequested,
    loaded,
    loadError: () => isRequested() && (arch.error as unknown),
    parsed,
    results,
    pickError,
    refreshView: () => setMainView(readDisplayedView()),
    reload: () => {
      cache.clear();
      setRequested(new Set<string>());
      load();
      void refetch();
    },
    pick: (element: Element) => void pick(element),
    findOccurrences,
  };
};
