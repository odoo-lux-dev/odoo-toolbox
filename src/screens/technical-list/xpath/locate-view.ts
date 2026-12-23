import type { DisplayedView } from "./arch-source";
import { findArchElement, type PickedArchTarget } from "./xpath-generator";

export interface ViewLocator {
  archOf: (view: DisplayedView) => Promise<{ doc: XMLDocument }>;
  relationOf: (model: string, fieldName: string) => Promise<string | null>;
  listViewType: string;
}

export interface LocatedElement {
  view: DisplayedView;
  element: Element;
}

const SUBVIEW_TAGS: Record<string, string[]> = {
  list: ["list", "tree"],
  tree: ["list", "tree"],
  kanban: ["kanban"],
};

const hasInlineSubview = (field: Element, viewType: string) =>
  [...field.children].some((child) => SUBVIEW_TAGS[viewType]?.includes(child.tagName));

const relationChain = async (locator: ViewLocator, model: string, fieldNames: string[]) => {
  let current: string | null = model;
  for (const name of fieldNames) {
    if (!current) return null;
    current = await locator.relationOf(current, name);
  }
  return current;
};

/**
 * An x2many without an inline sub-view renders the default view of its comodel, which Odoo adds
 * to the web client's arch but not to the combined arch: the search goes on in that view.
 */
export const locateInViews = async (
  start: DisplayedView,
  target: PickedArchTarget,
  locator: ViewLocator,
): Promise<LocatedElement | null> => {
  const path = target.fieldPath;
  let view = start;
  let doc = (await locator.archOf(view)).doc;
  let prefix: string[] = [];
  for (let level = 0; ; level++) {
    const element = findArchElement(doc, {
      ...target,
      fieldPath: [...prefix, ...path.slice(level)],
    });
    if (element) return { view, element };
    if (level >= path.length) return null;
    const field = findArchElement(doc, { tag: "field", name: path[level], fieldPath: prefix });
    if (!field) return null;
    const viewType =
      level === path.length - 1 && target.subview === "kanban" ? "kanban" : locator.listViewType;
    if (hasInlineSubview(field, viewType)) {
      prefix = [...prefix, path[level]];
      continue;
    }
    const model = await relationChain(locator, view.model, [...prefix, path[level]]);
    if (!model) return null;
    view = { model, viewType, viewId: null };
    doc = (await locator.archOf(view)).doc;
    prefix = [];
  }
};

/** Record dialogs of an x2many with an inline `<form>` render that form, which has no view id. */
export const findInInlineForms = (doc: XMLDocument, target: PickedArchTarget): Element | null =>
  [...doc.getElementsByTagName(target.tag)].find((element) => {
    if (element.getAttribute("name") !== target.name) return false;
    const form = element.parentElement?.closest("form");
    return form?.parentElement?.tagName === "field";
  }) ?? null;
