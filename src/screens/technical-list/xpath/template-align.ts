import type { SlotReader, TemplateSlot } from "./template-slots";

export interface SlotMatch {
  slot: TemplateSlot;
  /** Slots left without an element that fit as well: the match is a guess. */
  alternatives: TemplateSlot[];
}

export interface AlignOptions {
  reader: SlotReader;
  /** Null when Odoo wrote no `data-oe-*` mark on the element. */
  isMarkedAs: (element: Element, slot: TemplateSlot) => boolean | null;
}

const LOOKAHEAD = 2;
const NO_MATCH = -1;
const MARK_SCORE = 50;
const EXTENSION_ID_PREFIX = "x-odoo-";
const EXPRESSION = /\{\{.*?\}\}|#\{.*?\}/g;

const tokens = (value: string | null) => (value ?? "").split(/\s+/).filter(Boolean);

const constantTokens = (format: string | null) =>
  tokens(format?.replace(EXPRESSION, "\0") ?? null).filter((token) => !token.includes("\0"));

const matchesFormat = (value: string | null, format: string) => {
  const constants = format.split(EXPRESSION);
  if (value === null || constants.every((part) => part === "")) return null;
  const pattern = constants.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}$`, "s").test(value);
};

const ownText = (element: Element) =>
  [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? "")
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

const renderedChildren = (children: Iterable<Element>, slots: TemplateSlot[]): Element[] => {
  const expectsBody = slots.some(({ arch }) => arch.tagName === "tbody");
  return [...children].flatMap((child) => {
    if (child.id.startsWith(EXTENSION_ID_PREFIX)) return [];
    // The HTML parser adds the `<tbody>` a template leaves out.
    return child.localName === "tbody" && !expectsBody ? [...child.children] : [child];
  });
};

const classScore = (element: Element, arch: Element) => {
  const format = arch.getAttribute("t-attf-class");
  const computed = [format, arch.getAttribute("t-att-class"), arch.getAttribute("t-att")]
    .filter((value) => value !== null)
    .join(" ");
  const expected = [...tokens(arch.getAttribute("class")), ...constantTokens(format)];
  const actual = new Set(tokens(element.getAttribute("class")));
  const found = expected.filter((name) => actual.has(name)).length;
  // Scripts of the page may drop a class, not most of them.
  if (found < expected.length / 2) return NO_MATCH;
  const others = [...actual].filter((name) => !expected.includes(name));
  const explained = others.filter((name) => computed.includes(name)).length;
  const unexplained = others.length - explained;
  return Math.max(0, found - (expected.length - found) + (explained - unexplained) * 0.5);
};

const attributeScore = (element: Element, arch: Element) => {
  let score = 0;
  for (const { name, value } of arch.attributes) {
    if (name === "class" || name === "t-attf-class") continue;
    const format = name.match(/^t-attf-(.+)/)?.[1];
    if (name.startsWith("t-") && !format) continue;
    const rendered = element.getAttribute(format ?? name);
    const isSame = format ? matchesFormat(rendered, value) : rendered === value;
    if (isSame === null) continue;
    if (["id", "name"].includes(format ?? name)) {
      if (!isSame) return NO_MATCH;
      score += 3;
    } else {
      score += isSame ? 0.5 : -0.5;
    }
  }
  return Math.max(0, score);
};

const textScore = (element: Element, arch: Element) => {
  const expected = ownText(arch);
  return expected && ownText(element).includes(expected) ? 2 : 0;
};

const canFollow = (previous: TemplateSlot, next: TemplateSlot, isLater: boolean) =>
  isLater || previous.loops.some((loop) => next.loops.includes(loop));

export const createAligner = ({ reader, isMarkedAs }: AlignOptions) => {
  const ownScores = new WeakMap<Element, Map<Element, number>>();

  const computeOwnScore = (element: Element, slot: TemplateSlot): number => {
    const { arch } = slot;
    const marked = isMarkedAs(element, slot);
    if (marked === false) return NO_MATCH;
    const parts = [classScore(element, arch), attributeScore(element, arch)];
    if (!marked && parts.includes(NO_MATCH)) return NO_MATCH;
    return 1 + (marked ? MARK_SCORE : 0) + parts[0] + parts[1] + textScore(element, arch);
  };

  const ownScore = (element: Element, slot: TemplateSlot): number => {
    const known = ownScores.get(element) ?? new Map<Element, number>();
    const value = known.get(slot.arch) ?? computeOwnScore(element, slot);
    ownScores.set(element, known.set(slot.arch, value));
    return value;
  };

  const score = (element: Element, slot: TemplateSlot, lookahead: number): number => {
    if (element.localName !== slot.arch.tagName.toLowerCase()) return NO_MATCH;
    const own = ownScore(element, slot);
    if (own === NO_MATCH || lookahead === 0 || element.children.length === 0) return own;
    const slots = reader.slotsInside(slot);
    return own + 0.3 * align(renderedChildren(element.children, slots), slots, lookahead - 1).total;
  };

  /** Best order-preserving assignment: a slot is optional, and repeats inside its loop. */
  const align = (elements: Element[], slots: TemplateSlot[], lookahead = LOOKAHEAD) => {
    const scores = elements.map((element) => slots.map((slot) => score(element, slot, lookahead)));
    // totals[j]: best total whose last match is slot j; the last entry is "no match yet".
    let totals: number[] = [...slots.map(() => -Infinity), 0];
    const steps = scores.map((row) => {
      const from = totals.map(() => NO_MATCH);
      if (row.every((value) => value === NO_MATCH)) return from;
      const next = [...totals];
      const better = (a: number, b: number) =>
        totals[b] > totals[a] || (totals[b] === totals[a] && b < a) ? b : a;
      const bestInLoop = new Map<Element, number>();
      slots.forEach(({ loops }, j) => {
        for (const loop of loops) bestInLoop.set(loop, better(bestInLoop.get(loop) ?? j, j));
      });
      let bestBefore = slots.length;
      row.forEach((value, j) => {
        if (value !== NO_MATCH) {
          const previous = slots[j].loops.reduce(
            (best, loop) => better(best, bestInLoop.get(loop)!),
            bestBefore,
          );
          if (totals[previous] + value > next[j]) {
            next[j] = totals[previous] + value;
            from[j] = previous;
          }
        }
        bestBefore = better(bestBefore, j);
      });
      totals = next;
      return from;
    });

    let last = totals.reduce((best, total, j) => (total > totals[best] ? j : best), 0);
    const total = totals[last];
    const chosen: (number | null)[] = elements.map(() => null);
    for (let i = elements.length - 1; i >= 0; i--) {
      if (last === slots.length || steps[i][last] === NO_MATCH) continue;
      chosen[i] = last;
      last = steps[i][last];
    }
    return { total, chosen, scores };
  };

  const alignChildren = (
    children: Iterable<Element>,
    slots: TemplateSlot[],
  ): [Element, SlotMatch][] => {
    const elements = renderedChildren(children, slots);
    const { chosen, scores } = align(elements, slots);
    const used = new Set(chosen);
    const matched = elements.flatMap((element, i) => {
      const index = chosen[i];
      return index === null ? [] : [{ element, index, scores: scores[i] }];
    });
    return matched.map(({ element, index, scores: row }, i): [Element, SlotMatch] => {
      const before = matched[i - 1]?.index;
      const after = matched[i + 1]?.index;
      const alternatives = new Map<Element, TemplateSlot>();
      slots.forEach((slot, j) => {
        if (used.has(j) || row[j] < row[index] || slot.arch === slots[index].arch) return;
        if (before !== undefined && !canFollow(slots[before], slot, before < j)) return;
        if (after !== undefined && !canFollow(slot, slots[after], j < after)) return;
        if (!alternatives.has(slot.arch)) alternatives.set(slot.arch, slot);
      });
      return [element, { slot: slots[index], alternatives: [...alternatives.values()] }];
    });
  };

  return { alignChildren };
};
