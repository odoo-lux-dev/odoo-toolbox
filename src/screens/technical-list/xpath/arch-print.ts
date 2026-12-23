export interface PrintedArch {
  lines: string[];
  /** Inclusive line ranges. */
  ranges: Map<Element, { start: number; end: number }>;
}

const INDENT = "  ";

const escapeText = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const escapeAttribute = (value: string) => escapeText(value).replace(/"/g, "&quot;");

const openTag = (element: Element) =>
  `<${element.tagName}${[...element.attributes]
    .map((attr) => ` ${attr.name}="${escapeAttribute(attr.value)}"`)
    .join("")}`;

const meaningfulChildren = (element: Element) =>
  [...element.childNodes].filter(
    (node) => node.nodeType !== Node.TEXT_NODE || node.textContent?.trim(),
  );

export const printArch = (root: Element): PrintedArch => {
  const lines: string[] = [];
  const ranges = new Map<Element, { start: number; end: number }>();

  const visit = (node: Node, depth: number) => {
    const indent = INDENT.repeat(depth);
    if (node.nodeType === Node.COMMENT_NODE) {
      lines.push(`${indent}<!--${node.textContent}-->`);
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      lines.push(`${indent}${escapeText(node.textContent!.trim())}`);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    const start = lines.length;
    const children = meaningfulChildren(element);
    if (children.length === 0) {
      lines.push(`${indent}${openTag(element)}/>`);
    } else if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
      const text = escapeText(children[0].textContent!.trim());
      lines.push(`${indent}${openTag(element)}>${text}</${element.tagName}>`);
    } else {
      lines.push(`${indent}${openTag(element)}>`);
      for (const child of children) visit(child, depth + 1);
      lines.push(`${indent}</${element.tagName}>`);
    }
    ranges.set(element, { start, end: lines.length - 1 });
  };

  visit(root, 0);
  return { lines, ranges };
};
