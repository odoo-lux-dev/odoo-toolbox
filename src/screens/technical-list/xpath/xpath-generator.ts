import { xpathLiteral } from "./xpath-expression";

interface Step {
  tag: string;
  test: { attribute: string; value: string } | { cls: string } | null;
}

export interface GeneratedXPath {
  expr: string;
  count: number;
}

const IDENTIFYING_ATTRIBUTES = ["name", "id"];
/** What a node of a QWeb template is about: rarely changed, unlike its classes. */
const TEMPLATE_ATTRIBUTES = ["t-field", "t-call", "t-snippet-call", "t-set", "t-foreach"];
const LAST_TEMPLATE_ATTRIBUTES = ["t-out", "t-esc", "t-if", "t-elif"];

const classesOf = (element: Element) =>
  (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const matchesStep = (element: Element, step: Step) => {
  if (element.tagName !== step.tag) return false;
  if (!step.test) return true;
  if ("cls" in step.test) return classesOf(element).includes(step.test.cls);
  return element.getAttribute(step.test.attribute) === step.test.value;
};

const matchChain = (doc: Document, chain: Step[]): Element[] => {
  const last = chain[chain.length - 1];
  return [...doc.getElementsByTagName(last.tag)].filter((element) => {
    if (!matchesStep(element, last)) return false;
    let index = chain.length - 2;
    for (let node = element.parentElement; node && index >= 0; node = node.parentElement) {
      if (matchesStep(node, chain[index])) index--;
    }
    return index < 0;
  });
};

const stepToXPath = (step: Step) => {
  if (!step.test) return step.tag;
  if ("cls" in step.test) return `${step.tag}[hasclass(${xpathLiteral(step.test.cls)})]`;
  return `${step.tag}[@${step.test.attribute}=${xpathLiteral(step.test.value)}]`;
};

const chainToXPath = (chain: Step[]) => chain.map((step) => `//${stepToXPath(step)}`).join("");

const SUBVIEW_TAGS = new Set(["list", "tree", "form", "kanban"]);

const isInTemplate = (element: Element) => element.ownerDocument.documentElement.tagName === "t";

const attributeStep = (element: Element, attributes: string[]): Step | null => {
  for (const attribute of attributes) {
    const value = element.getAttribute(attribute);
    if (value) return { tag: element.tagName, test: { attribute, value } };
  }
  return null;
};

const namedStep = (element: Element): Step | null => {
  const step = attributeStep(
    element,
    isInTemplate(element)
      ? [...IDENTIFYING_ATTRIBUTES, ...TEMPLATE_ATTRIBUTES]
      : IDENTIFYING_ATTRIBUTES,
  );
  if (step) return step;
  const isSubview = SUBVIEW_TAGS.has(element.tagName) && element.parentElement?.tagName === "field";
  return isSubview ? { tag: element.tagName, test: null } : null;
};

const classStep = (doc: Document, element: Element): Step | null => {
  const classes = classesOf(element);
  if (classes.length === 0) return null;
  const rarest = classes
    .map((cls) => ({
      cls,
      count: matchChain(doc, [{ tag: element.tagName, test: { cls } }]).length,
    }))
    .sort((a, b) => a.count - b.count)[0];
  return { tag: element.tagName, test: { cls: rarest.cls } };
};

const ancestorsOf = (element: Element) => {
  const ancestors: Element[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) ancestors.push(node);
  return ancestors;
};

/**
 * Named ancestors come before classes, as `//field[@name='order_line']//list` reads better than
 * a layout class. Positions are a last resort: they break as soon as a module adds a sibling.
 */
export const generateXPath = (target: Element): GeneratedXPath => {
  const doc = target.ownerDocument;
  const targetStep = namedStep(target) ??
    classStep(doc, target) ??
    (isInTemplate(target) ? attributeStep(target, LAST_TEMPLATE_ATTRIBUTES) : null) ?? {
      tag: target.tagName,
      test: null,
    };
  const ancestors = ancestorsOf(target);
  const used = new Map<Element, Step>();
  const chain = () => [
    ...ancestors
      .filter((ancestor) => used.has(ancestor))
      .reverse()
      .map((a) => used.get(a)!),
    targetStep,
  ];

  let matches = matchChain(doc, chain());
  for (const stepOf of [namedStep, (element: Element) => classStep(doc, element)]) {
    for (const ancestor of ancestors) {
      if (matches.length <= 1) break;
      const step = stepOf(ancestor);
      if (!step || used.has(ancestor)) continue;
      const added = new Map([[ancestor, step]]);
      const owner = ancestor.parentElement;
      // A bare `//list` only reads well under the x2many field that holds it.
      if (!step.test && owner && !used.has(owner)) added.set(owner, namedStep(owner)!);
      for (const [element, elementStep] of added) used.set(element, elementStep);
      const next = matchChain(doc, chain());
      if (next.length < matches.length && next.includes(target)) matches = next;
      else for (const element of added.keys()) used.delete(element);
    }
  }

  const expr = chainToXPath(chain());
  if (matches[0] === target) return { expr, count: matches.length };
  const position = (element: Element) =>
    [...(element.parentElement?.children ?? [])]
      .filter((sibling) => matchesStep(sibling, targetStep))
      .indexOf(element) + 1;
  const targetPosition = position(target);
  return {
    expr: `${expr}[${targetPosition}]`,
    count: matches.filter((match) => position(match) === targetPosition).length,
  };
};

export const archFieldPath = (element: Element): string[] => {
  const path: string[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.tagName === "field") path.unshift(node.getAttribute("name") ?? "");
  }
  return path;
};

export interface PickedArchTarget {
  tag: "field" | "column" | "button" | "page";
  name: string;
  fieldPath: string[];
  subview?: "list" | "kanban";
}

const subviewOf = (element: Element) =>
  ancestorsOf(element).find((ancestor) => SUBVIEW_TAGS.has(ancestor.tagName))?.tagName;

/** Odoo names a `<column>` without a name after its first field. */
export const archNameOf = (element: Element) =>
  element.getAttribute("name") ??
  (element.tagName === "column" ? element.querySelector("field")?.getAttribute("name") : null) ??
  "";

export const findArchElements = (doc: Document, target: PickedArchTarget): Element[] => {
  const candidates = [...doc.getElementsByTagName(target.tag)].filter(
    (element) =>
      archNameOf(element) === target.name &&
      archFieldPath(element).join("/") === target.fieldPath.join("/"),
  );
  const subviewTags: string[] =
    target.subview === "list" ? ["list", "tree"] : target.subview ? [target.subview] : [];
  const inSubview = candidates.filter((element) => subviewTags.includes(subviewOf(element) ?? ""));
  return inSubview.length > 0 ? inSubview : candidates;
};

export const findArchElement = (doc: Document, target: PickedArchTarget): Element | null =>
  findArchElements(doc, target)[0] ?? null;

export const findArchTwins = (element: Element): Element[] => {
  const subview = subviewOf(element);
  return findArchElements(element.ownerDocument, {
    tag: element.tagName as PickedArchTarget["tag"],
    name: archNameOf(element),
    fieldPath: archFieldPath(element),
    subview: subview === "kanban" ? "kanban" : subview === "form" ? undefined : "list",
  });
};
