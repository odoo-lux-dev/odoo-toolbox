// The web client keeps no link from the rendered elements to the arch: they are matched by
// name, inside the same x2many sub-view.
import { COLUMN_FIELD_SELECTOR, findPickTarget, findTargetElements } from "../view-scanner";
import { archFieldPath, archNameOf, type PickedArchTarget } from "./xpath-generator";

const FIELD_SELECTOR = `.o_field_widget, .o_field_cell, ${COLUMN_FIELD_SELECTOR}`;
const X2MANY_WIDGET_SELECTOR = ".o_field_widget[name], .o_field_widget[data-name]";
// Notebook tabs are links in Odoo 19.0, buttons from saas-19.3.
const NOTEBOOK_TAB_SELECTOR = ".o_notebook_headers :is(a, button)[name]";
const MAX_INSIDE_ELEMENTS = 20;

export type PageMatchKind = "exact" | "inside" | "near" | "none";

export interface PageMatch {
  kind: PageMatchKind;
  elements: Element[];
}

const pageFieldPath = (element: Element): string[] => {
  const path: string[] = [];
  for (
    let node = element.parentElement?.closest(X2MANY_WIDGET_SELECTOR);
    node;
    node = node.parentElement?.closest(X2MANY_WIDGET_SELECTOR)
  ) {
    path.unshift(node.getAttribute("name") || node.getAttribute("data-name") || "");
  }
  return path;
};

const fieldNameOf = (element: Element) =>
  element.getAttribute("name") ||
  element.getAttribute("data-name") ||
  element.getAttribute("data-field-name");

const samePath = (a: string[], b: string[]) => a.join("/") === b.join("/");

const byName = (selector: string, name: string, root: ParentNode) =>
  [...root.querySelectorAll(selector)].filter((element) => fieldNameOf(element) === name);

const outermost = (elements: Element[]) =>
  elements.filter(
    (element) => !elements.some((other) => other !== element && other.contains(element)),
  );

const renderedElements = (archElement: Element, root: ParentNode): Element[] => {
  const name = archNameOf(archElement);
  if (!name) return [];
  const fieldPath = archFieldPath(archElement);
  const inSameSubview = (elements: Element[]) =>
    outermost(elements.filter((element) => samePath(pageFieldPath(element), fieldPath)));
  switch (archElement.tagName) {
    case "field":
      return inSameSubview(byName(FIELD_SELECTOR, name, root));
    case "column":
      return inSameSubview(byName(".o_field_cell", name, root));
    case "button": {
      const type = archElement.getAttribute("type");
      if (type !== "object" && type !== "action") return [];
      return inSameSubview(findTargetElements({ kind: "button", name, type }, root));
    }
    case "page":
      return byName(NOTEBOOK_TAB_SELECTOR, name, root);
    default:
      return [];
  }
};

export const findPageMatch = (archElement: Element, root: ParentNode = document): PageMatch => {
  const exact = renderedElements(archElement, root);
  if (exact.length > 0) return { kind: "exact", elements: exact };

  const inside = [...archElement.querySelectorAll("field, button, page")]
    .flatMap((descendant) => renderedElements(descendant, root))
    .slice(0, MAX_INSIDE_ELEMENTS);
  if (inside.length > 0) return { kind: "inside", elements: inside };

  for (let node = archElement.parentElement; node; node = node.parentElement) {
    const near = renderedElements(node, root);
    if (near.length > 0) return { kind: "near", elements: near };
  }
  return { kind: "none", elements: [] };
};

const isNotebookTab = (element: Element) => element.matches(NOTEBOOK_TAB_SELECTOR);

export const closedTabOf = ({ kind, elements: [nearest] }: PageMatch): HTMLElement | null =>
  kind === "near" && isNotebookTab(nearest) && !nearest.classList.contains("active")
    ? (nearest as HTMLElement)
    : null;

export const findXPathPickTarget = (start: Element): Element | null =>
  start.closest(COLUMN_FIELD_SELECTOR) ??
  findPickTarget(start) ??
  start.closest(NOTEBOOK_TAB_SELECTOR);

const subviewOfPage = (element: Element): PickedArchTarget["subview"] => {
  if (element.closest(".o_list_renderer")) return "list";
  if (element.closest(".o_kanban_renderer")) return "kanban";
  return undefined;
};

export const readPickedArchTarget = (element: Element): PickedArchTarget | null => {
  const fieldPath = pageFieldPath(element);
  if (isNotebookTab(element)) {
    return { tag: "page", name: element.getAttribute("name") ?? "", fieldPath };
  }
  const isColumn =
    element.matches(".o_field_cell") && !!element.querySelector(COLUMN_FIELD_SELECTOR);
  const tag = isColumn ? "column" : element.matches("button") ? "button" : "field";
  const name = fieldNameOf(element) || element.id;
  if (!name) return null;
  return fieldPath.length > 0
    ? { tag, name, fieldPath, subview: subviewOfPage(element) }
    : { tag, name, fieldPath };
};
