import { createSignal } from "solid-js";

import type { PageMatch } from "./arch-page-map";
import type { InheritanceSpec } from "./inheritance-spec";
import type { LocatedElement } from "./locate-view";
import { mapTemplatesToPage } from "./template-page-map";
import { findMatchingTemplates, findNearestTemplates } from "./template-search";
import { loadPageTemplates, templateView, type PageTemplates } from "./template-source";
import { readTemplateSurface, type TemplateSurface } from "./template-surface";
import { evaluatorFor } from "./xpath-expression";

export interface PickResult {
  located: LocatedElement | null;
  alternatives: LocatedElement[];
}

export const NOT_LOCATED: PickResult = { located: null, alternatives: [] };

const sameSurface = (a: TemplateSurface | null, b: TemplateSurface | null) =>
  a?.doc === b?.doc && a?.root === b?.root && a?.websiteId === b?.websiteId;

const templatesKey = ({ root, websiteId }: TemplateSurface) => `${websiteId}/${root}`;

export const createTemplateTool = () => {
  const [surface, setSurface] = createSignal<TemplateSurface | null>(null, {
    equals: sameSurface,
  });
  const [loadedSet, setLoadedSet] = createSignal<{ key: string; templates: PageTemplates }>();
  /** The page renders without telling: mapped again when the user comes back to it. */
  const [rendering, setRendering] = createSignal(0);
  const [error, setError] = createSignal<unknown>(null);
  let pending: { key: string; promise: Promise<PageTemplates> } | null = null;

  const templates = () => {
    const current = surface();
    const set = loadedSet();
    return current && set?.key === templatesKey(current) ? set.templates : null;
  };

  const load = (): Promise<PageTemplates> => {
    const current = surface();
    if (!current?.root) return Promise.reject(new Error("No template on this page"));
    const key = templatesKey(current);
    if (pending?.key !== key) {
      const request = { key, promise: loadPageTemplates(current) };
      pending = request;
      setError(null);
      request.promise.then(
        (loaded) => pending === request && setLoadedSet({ key, templates: loaded }),
        (reason) => {
          if (pending !== request) return;
          pending = null;
          setError(reason);
        },
      );
    }
    return pending!.promise;
  };

  let mapped: {
    doc: Document;
    templates: PageTemplates;
    rendering: number;
    map: ReturnType<typeof mapTemplatesToPage>;
  } | null = null;

  /** Not a memo, which would map the page at each of its changes, even when nobody asks. */
  const pageMap = () => {
    const version = rendering();
    const doc = surface()?.doc;
    const loaded = templates();
    if (!doc || !loaded) return null;
    if (mapped?.doc !== doc || mapped.templates !== loaded || mapped.rendering !== version) {
      mapped = {
        doc,
        templates: loaded,
        rendering: version,
        map: mapTemplatesToPage(loaded, doc),
      };
    }
    return mapped.map;
  };

  const covers = (element: Element) => surface()?.doc === element.getRootNode();

  return {
    surface,
    refresh: () => {
      setSurface(readTemplateSurface());
      setRendering((count) => count + 1);
    },
    forget: () => {
      pending = null;
      mapped = null;
      setLoadedSet(undefined);
    },
    isLoaded: () => templates() !== null,
    keys: () => [...(templates()?.byKey.keys() ?? [])],
    search: (specs: InheritanceSpec[]) => {
      const loaded = templates();
      return loaded ? findMatchingTemplates(specs, loaded.byKey, evaluatorFor) : [];
    },
    nearest: (specs: InheritanceSpec[]) => {
      const loaded = templates();
      return loaded ? findNearestTemplates(specs, loaded.byKey, evaluatorFor) : [];
    },
    load: () => void load().catch(() => undefined),
    error,
    archOf: (key: string) => templates()?.byKey.get(key),
    pickTarget: (start: Element) => {
      if (!covers(start)) return null;
      const map = pageMap();
      return map ? (map.closestMatch(start)?.element ?? null) : start;
    },
    pick: async (element: Element): Promise<PickResult> => {
      await load();
      const match = pageMap()?.closestMatch(element);
      if (!match) return NOT_LOCATED;
      const [located, ...alternatives] = [match.slot, ...match.alternatives].map((slot) => ({
        view: templateView(slot.template),
        element: slot.arch,
      }));
      return { located, alternatives };
    },
    isRendered: (arch: Element) => pageMap()?.isRendered(arch) ?? false,
    pageMatch: (arch: Element): PageMatch | null => pageMap()?.findPageMatch(arch) ?? null,
  };
};
