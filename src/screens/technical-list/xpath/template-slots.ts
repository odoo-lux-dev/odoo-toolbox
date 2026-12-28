import { calledTemplate, isDynamicCall, type PageTemplates } from "./template-source";

export interface TemplateSlot {
  arch: Element;
  template: string;
  /** The `<t>` nodes crossed to reach it. */
  via: Element[];
  loops: Element[];
  scope: Scope;
}

interface Scope {
  template: string;
  depth: number;
  /** What `t-out="0"` renders: the content of the `t-call`. */
  body: { call: Element; scope: Scope } | null;
}

type Path = Pick<TemplateSlot, "via" | "loops">;

const MAX_CALL_DEPTH = 30;
/** Also `address or None`, common in the report layouts. */
const VARIABLE = /^([A-Za-z_]\w*)(?:\s+or\s.*)?$/;
const START: Path = { via: [], loops: [] };

const outputOf = (element: Element) =>
  element.getAttribute("t-out") ?? element.getAttribute("t-esc") ?? element.getAttribute("t-raw");

/** Follows the templates as QWeb does, without evaluating their conditions. */
export const createSlotReader = ({ root, byKey, layouts }: PageTemplates) => {
  /** `<t t-set>` blocks, by variable: a called template often outputs those of its caller. */
  const blocks = new Map<string, Map<Element, Scope>>();
  let blocksVersion = 0;
  const insideCache = new WeakMap<TemplateSlot, { version: number; slots: TemplateSlot[] }>();

  const rememberBlock = (element: Element, scope: Scope) => {
    const name = element.getAttribute("t-set")!;
    if (element.childNodes.length === 0) return;
    if (!blocks.has(name)) blocks.set(name, new Map());
    if (blocks.get(name)!.get(element) === scope) return;
    blocks.get(name)!.set(element, scope);
    blocksVersion++;
  };

  const templateSlots = (key: string, scope: Scope, path: Path): TemplateSlot[] => {
    const template = byKey.get(key);
    return template ? nodeSlots(template.doc.documentElement, scope, path) : [];
  };

  const callSlots = (call: Element, scope: Scope, path: Path): TemplateSlot[] => {
    if (scope.depth >= MAX_CALL_DEPTH) return [];
    for (const block of call.querySelectorAll("[t-set]")) rememberBlock(block, scope);
    const called = calledTemplate(call)!;
    return (isDynamicCall(called) ? layouts : [called]).flatMap((key) =>
      templateSlots(key, { template: key, depth: scope.depth + 1, body: { call, scope } }, path),
    );
  };

  const outputSlots = (output: string, scope: Scope, path: Path): TemplateSlot[] => {
    const name = output.trim();
    if (name === "0") {
      return scope.body ? childSlots(scope.body.call, scope.body.scope, path) : [];
    }
    const variable = name.match(VARIABLE)?.[1];
    if (!variable) return [];
    // A block may output the previous value of its own variable.
    return [...(blocks.get(variable) ?? [])]
      .filter(([block]) => !path.via.includes(block))
      .flatMap(([block, blockScope]) =>
        childSlots(block, blockScope, { ...path, via: [...path.via, block] }),
      );
  };

  const nodeSlots = (node: Element, scope: Scope, { via, loops }: Path): TemplateSlot[] => {
    if (node.hasAttribute("t-set")) {
      rememberBlock(node, scope);
      return [];
    }
    const inner = node.hasAttribute("t-foreach") ? [...loops, node] : loops;
    return node.tagName === "t"
      ? contentSlots(node, scope, { via: [...via, node], loops: inner })
      : [{ arch: node, template: scope.template, via, loops: inner, scope }];
  };

  const childSlots = (element: Element, scope: Scope, path: Path) =>
    [...element.children].flatMap((child) => nodeSlots(child, scope, path));

  const contentSlots = (element: Element, scope: Scope, path: Path): TemplateSlot[] => {
    if (element.hasAttribute("t-field")) return [];
    if (calledTemplate(element)) return callSlots(element, scope, path);
    const output = outputOf(element);
    // The children of a `t-out` are its default content.
    const children = childSlots(element, scope, path);
    return output === null ? children : [...outputSlots(output, scope, path), ...children];
  };

  /** Read once per slot: a loop renders the same one many times. */
  const slotsInside = (slot: TemplateSlot): TemplateSlot[] => {
    const cached = insideCache.get(slot);
    if (cached?.version === blocksVersion) return cached.slots;
    const slots = contentSlots(slot.arch, slot.scope, START);
    insideCache.set(slot, { version: blocksVersion, slots });
    return slots;
  };

  return {
    rootSlots: () => templateSlots(root, { template: root, depth: 0, body: null }, START),
    slotsInside,
    slotOf: (arch: Element, template: string): TemplateSlot => ({
      ...START,
      arch,
      template,
      scope: { template, depth: 0, body: null },
    }),
  };
};

export type SlotReader = ReturnType<typeof createSlotReader>;
