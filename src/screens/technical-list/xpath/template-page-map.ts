import type { PageMatch } from "./arch-page-map";
import { createAligner, type SlotMatch } from "./template-align";
import { createSlotReader, type TemplateSlot } from "./template-slots";
import type { PageTemplates } from "./template-source";

const MAX_INSIDE_ELEMENTS = 20;

// Odoo writes `/t[1]/div[1]` on the page where the root of an arch is found as `/t/div[1]`.
const markKey = (viewId: number | string | undefined, path: string | null) =>
  `${viewId}|${path?.replaceAll("[1]", "")}`;

const readMark = (element: Element) =>
  element.getAttribute("data-oe-model") === "ir.ui.view"
    ? markKey(element.getAttribute("data-oe-id")!, element.getAttribute("data-oe-xpath"))
    : null;

const idKey = (element: Element) => `${element.localName}#${element.id}`;

const add = <K, V>(map: Map<K, Set<V>>, key: K, value: V) => {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key)!.add(value);
};

export const mapTemplatesToPage = (templates: PageTemplates, doc: Document) => {
  const reader = createSlotReader(templates);
  const archMark = ({ arch, template }: Pick<TemplateSlot, "arch" | "template">) => {
    const loaded = templates.byKey.get(template)!;
    return markKey(loaded.ownerOf(arch)?.id, loaded.ownerPathOf(arch));
  };
  const isMarkedAs = (element: Element, slot: TemplateSlot) => {
    const expression = slot.arch.getAttribute("t-field");
    const rendered = element.getAttribute("data-oe-expression");
    if (expression && rendered) return expression === rendered;
    const mark = readMark(element);
    return mark === null ? null : mark === archMark(slot);
  };
  const { alignChildren } = createAligner({ reader, isMarkedAs });

  const indexSlots = () => {
    const slots = new Map<string, Set<TemplateSlot>>();
    for (const [template, loaded] of templates.byKey) {
      for (const arch of loaded.doc.querySelectorAll("*")) {
        const slot = reader.slotOf(arch, template);
        add(slots, archMark(slot), slot);
        if (arch.id) add(slots, idKey(arch), slot);
      }
    }
    return new Map([...slots].map(([key, found]) => [key, [...found]]));
  };

  const matches = new Map<Element, SlotMatch>();
  const rendered = new Map<Element, Set<Element>>();
  const crossed = new Map<Element, Set<Element>>();

  const record = (element: Element, match: SlotMatch) => {
    matches.set(element, match);
    add(rendered, match.slot.arch, element);
    for (const node of match.slot.via) add(crossed, node, element);
    mapChildren(element.children, reader.slotsInside(match.slot));
  };
  const mapChildren = (children: Iterable<Element>, slots: TemplateSlot[]) => {
    for (const [element, match] of alignChildren(children, slots)) record(element, match);
  };

  mapChildren([doc.documentElement], reader.rootSlots());

  // Scripts move some elements away from their parent: their mark or id still names their node.
  const strays = [...doc.querySelectorAll("[data-oe-xpath], [id]")].filter(
    (element) => !matches.has(element),
  );
  if (strays.length > 0) {
    const slots = indexSlots();
    for (const element of strays) {
      const [slot, ...others] = slots.get(readMark(element) ?? idKey(element)) ?? [];
      if (slot && others.length === 0 && !matches.has(element)) {
        record(element, { slot, alternatives: [] });
      }
    }
  }

  const isRendered = (arch: Element) => rendered.has(arch) || crossed.has(arch);

  const findPageMatch = (arch: Element): PageMatch => {
    const exact = rendered.get(arch);
    if (exact) return { kind: "exact", elements: [...exact] };
    const inside =
      crossed.get(arch) ??
      new Set([...arch.querySelectorAll("*")].flatMap((node) => [...(rendered.get(node) ?? [])]));
    if (inside.size > 0) {
      return { kind: "inside", elements: [...inside].slice(0, MAX_INSIDE_ELEMENTS) };
    }
    for (let node = arch.parentElement; node; node = node.parentElement) {
      const near = rendered.get(node);
      if (near) return { kind: "near", elements: [...near] };
    }
    return { kind: "none", elements: [] };
  };

  /** Content that no template describes, such as the value of a field, leads to its container. */
  const closestMatch = (start: Element) => {
    for (let element: Element | null = start; element; element = element.parentElement) {
      const match = matches.get(element);
      if (match) return { element, ...match };
    }
    return null;
  };

  return { findPageMatch, isRendered, closestMatch };
};
