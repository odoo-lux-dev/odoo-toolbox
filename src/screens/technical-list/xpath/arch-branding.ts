const BRANDING_ATTRIBUTES = ["data-oe-id", "data-oe-model", "data-oe-field", "data-oe-xpath"];

const REMOVAL_MARK = "apply-inheritance-specs-node-removal";

const isRemovalMark = (node: Node): node is ProcessingInstruction =>
  node.nodeType === Node.PROCESSING_INSTRUCTION_NODE &&
  (node as ProcessingInstruction).target === REMOVAL_MARK;

const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;

const brandedPath = (element: Element) =>
  element.getAttribute("data-oe-xpath") ??
  // Only the root of a primary view has an owner but no path, even once another view wraps it.
  (element.hasAttribute("data-oe-id") ? `/${element.tagName}` : null);

/**
 * Odoo brands only the nodes a view inserts: their descendants are found by position, as in
 * `distribute_branding` (ir_ui_view.py). Branded siblings were not at that place in the arch of
 * the view, while a replaced node was: Odoo leaves a processing instruction holding its tag.
 */
const readSourcePaths = (root: Element) => {
  const paths = new Map<Element, string>();
  const visit = (element: Element, path: string) => {
    paths.set(element, path);
    const positions = new Map<string, number>();
    const nextPosition = (tag: string) => {
      const position = (positions.get(tag) ?? 0) + 1;
      positions.set(tag, position);
      return position;
    };
    for (const child of element.childNodes) {
      if (isRemovalMark(child)) {
        nextPosition(child.data);
      } else if (isElement(child)) {
        const { tagName } = child;
        visit(child, brandedPath(child) ?? `${path}/${tagName}[${nextPosition(tagName)}]`);
      }
    }
  };
  visit(root, brandedPath(root) ?? `/${root.tagName}`);
  return paths;
};

/** Expressions must see the arch as Odoo's lxml does, without the branding. */
const extractBranding = (doc: XMLDocument) => {
  const paths = readSourcePaths(doc.documentElement);
  const owners = new Map<Element, number>();
  for (const element of paths.keys()) {
    const owner = element.getAttribute("data-oe-id");
    if (owner) owners.set(element, Number(owner));
    for (const attribute of BRANDING_ATTRIBUTES) element.removeAttribute(attribute);
    for (const mark of [...element.childNodes].filter(isRemovalMark)) mark.remove();
  }
  doc.normalize();
  return { owners, paths };
};

const ownerIdOf = (owners: Map<Element, number>, element: Element) => {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const owner = owners.get(node);
    if (owner !== undefined) return owner;
  }
  return null;
};

export const readBranding = (doc: XMLDocument) => {
  const { owners, paths } = extractBranding(doc);
  return {
    viewIds: new Set(owners.values()),
    ownerIdOf: (element: Element) => ownerIdOf(owners, element),
    ownerPathOf: (element: Element) => paths.get(element) ?? null,
  };
};
