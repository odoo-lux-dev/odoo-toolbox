const BRANDING_ATTRIBUTES = ["data-oe-id", "data-oe-model", "data-oe-field", "data-oe-xpath"];

/** Expressions must see the arch as Odoo's lxml does, without the branding. */
const extractBranding = (doc: XMLDocument) => {
  const owners = new Map<Element, number>();
  const paths = new Map<Element, string>();
  for (const element of doc.querySelectorAll("[data-oe-id]")) {
    owners.set(element, Number(element.getAttribute("data-oe-id")));
    const path = element.getAttribute("data-oe-xpath");
    if (path) paths.set(element, path);
  }
  for (const element of doc.querySelectorAll("*")) {
    for (const attribute of BRANDING_ATTRIBUTES) element.removeAttribute(attribute);
  }
  return { owners, paths };
};

const ownerIdOf = (owners: Map<Element, number>, element: Element) => {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const owner = owners.get(node);
    if (owner !== undefined) return owner;
  }
  return null;
};

/**
 * Odoo brands only the nodes a view inserts: their descendants are found by position, counting
 * only the siblings of the same view, as the others were not in its arch.
 */
const sourcePath = (
  element: Element,
  owners: Map<Element, number>,
  paths: Map<Element, string>,
): string | null => {
  const own = paths.get(element);
  if (own) return own;
  const parent = element.parentElement;
  if (!parent) return `/${element.tagName}`;
  const parentPath = sourcePath(parent, owners, paths);
  if (!parentPath) return null;
  const owner = ownerIdOf(owners, element);
  const position =
    [...parent.children]
      .filter(
        (sibling) => sibling.tagName === element.tagName && ownerIdOf(owners, sibling) === owner,
      )
      .indexOf(element) + 1;
  return `${parentPath}/${element.tagName}[${position}]`;
};

export const readBranding = (doc: XMLDocument) => {
  const { owners, paths } = extractBranding(doc);
  return {
    viewIds: new Set(owners.values()),
    ownerIdOf: (element: Element) => ownerIdOf(owners, element),
    ownerPathOf: (element: Element) => sourcePath(element, owners, paths),
  };
};
