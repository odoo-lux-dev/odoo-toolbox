import { firstStringLiteral, splitXPath, xpathLiteral, type XPathPart } from "./xpath-expression";

export type XPathEvaluator = (expr: string) => Node[];

export interface TracedPart extends XPathPart {
  prefix: string;
  count: number;
  error?: string;
}

export interface Suggestion {
  label: string;
  /** The whole expression with the failing part replaced. */
  expr: string;
}

export interface XPathTrace {
  parts: TracedPart[] | null;
  matches: Node[];
  error?: string;
  failingIndex: number;
  suggestions: Suggestion[];
  foundBeforeFailure: Node[];
}

const MAX_SUGGESTIONS = 6;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const evaluateSafely = (evaluate: XPathEvaluator, expr: string) => {
  try {
    return { nodes: evaluate(expr) };
  } catch (error) {
    return { nodes: [], error: errorText(error) };
  }
};

const levenshtein = (a: string, b: string): number => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
};

const rankByCloseness = (
  values: Iterable<string>,
  wanted: string,
  { closeOnly = false } = {},
): string[] => {
  const target = wanted.toLowerCase();
  const maxScore = closeOnly ? Math.ceil(target.length / 3) : Infinity;
  const score = (value: string) => {
    const lower = value.toLowerCase();
    if (target && lower.includes(target)) return -Infinity;
    let prefix = 0;
    while (prefix < lower.length && lower[prefix] === target[prefix]) prefix++;
    return levenshtein(lower, target) - 2 * prefix;
  };
  return [...new Set(values)]
    .map((value) => ({ value, score: score(value) }))
    .filter((candidate) => candidate.score <= maxScore)
    .sort((a, b) => a.score - b.score || a.value.localeCompare(b.value))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ value }) => value);
};

const elementsOf = (nodes: Node[]) =>
  nodes.filter((node): node is Element => node.nodeType === Node.ELEMENT_NODE);

const childElements = (node: Node): Element[] =>
  [...node.childNodes].filter((child): child is Element => child.nodeType === Node.ELEMENT_NODE);

const descendantElements = (node: Node): Element[] =>
  childElements(node).flatMap((child) => [child, ...descendantElements(child)]);

const stepSuggestions = (step: string, context: Node[]): string[] => {
  const axis = step.match(/^\s*\/*/)?.[0] ?? "";
  const nameTest = step.slice(axis.length).trim();
  if (!/^[\w.-]+$/.test(nameTest)) return [];
  const candidates = context.flatMap(axis.startsWith("//") ? descendantElements : childElements);
  return rankByCloseness(
    candidates.map((element) => element.tagName),
    nameTest,
    { closeOnly: true },
  ).map((tag) => `${axis}${tag}`);
};

const predicateSuggestions = (predicate: string, context: Node[]): string[] => {
  const wanted = firstStringLiteral(predicate) ?? "";
  const elements = elementsOf(context);
  if (/hasclass\(/.test(predicate)) {
    const classes = elements.flatMap((element) =>
      (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean),
    );
    return rankByCloseness(classes, wanted).map((cls) => `[hasclass(${xpathLiteral(cls)})]`);
  }
  const attribute = predicate.match(/@([\w:-]+)/)?.[1];
  if (!attribute) return [];
  const values = elements
    .map((element) => element.getAttribute(attribute))
    .filter((value): value is string => value !== null);
  return rankByCloseness(values, wanted).map((value) => `[@${attribute}=${xpathLiteral(value)}]`);
};

export const traceXPath = (expr: string, evaluate: XPathEvaluator, root: Element): XPathTrace => {
  const whole = evaluateSafely(evaluate, expr);
  const split = splitXPath(expr);
  if (!split) {
    return {
      parts: null,
      matches: whole.nodes,
      error: whole.error,
      failingIndex: -1,
      suggestions: [],
      foundBeforeFailure: [],
    };
  }

  const parts: TracedPart[] = [];
  let prefix = "";
  let failingIndex = -1;
  for (const part of split) {
    prefix += part.text;
    const result =
      failingIndex === -1 ? evaluateSafely(evaluate, prefix) : { nodes: [], error: undefined };
    parts.push({ ...part, prefix, count: result.nodes.length, error: result.error });
    if (failingIndex === -1 && (result.error || result.nodes.length === 0)) {
      failingIndex = parts.length - 1;
    }
  }

  let suggestions: Suggestion[] = [];
  let foundBeforeFailure: Node[] = [];
  const failing = parts[failingIndex];
  if (failing && !failing.error) {
    const before = parts[failingIndex - 1];
    const context = before
      ? evaluate(before.prefix)
      : [failing.text.trimStart().startsWith("/") ? root.ownerDocument : root];
    if (before) foundBeforeFailure = context;
    const replacements =
      failing.kind === "step"
        ? stepSuggestions(failing.text, context)
        : predicateSuggestions(failing.text, context);
    const head = before?.prefix ?? "";
    const tail = split
      .slice(failingIndex + 1)
      .map((part) => part.text)
      .join("");
    suggestions = replacements.map((label) => ({ label, expr: `${head}${label}${tail}` }));
  }

  return {
    parts,
    matches: whole.nodes,
    error: whole.error,
    failingIndex,
    suggestions,
    foundBeforeFailure,
  };
};
