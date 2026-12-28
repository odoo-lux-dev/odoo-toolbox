import type { LoadedArch } from "./arch-source";
import type { InheritanceSpec } from "./inheritance-spec";
import { splitXPath } from "./xpath-expression";
import type { XPathEvaluator } from "./xpath-trace";

export interface TemplateMatch {
  key: string;
  /** Found by the first spec, or by its longest part that finds something. */
  elements: Element[];
}

const findElements = (evaluate: XPathEvaluator, expr: string): Element[] => {
  try {
    return evaluate(expr).filter((node): node is Element => node instanceof Element);
  } catch {
    return [];
  }
};

/** An inheriting template applies all its specs to one template: it must match every one. */
export const findMatchingTemplates = (
  specs: InheritanceSpec[],
  templates: ReadonlyMap<string, LoadedArch>,
  evaluatorFor: (doc: XMLDocument) => XPathEvaluator,
): TemplateMatch[] => {
  if (specs.length === 0) return [];
  return [...templates].flatMap(([key, { doc }]) => {
    const evaluate = evaluatorFor(doc);
    const found = specs.map((spec) => findElements(evaluate, spec.expr));
    return found.every((elements) => elements.length > 0) ? [{ key, elements: found[0] }] : [];
  });
};

const matchFurthest = (evaluate: XPathEvaluator, expr: string) => {
  const found = findElements(evaluate, expr);
  if (found.length > 0) return { share: 1, elements: found };
  const parts = splitXPath(expr) ?? [];
  let prefix = "";
  let elements: Element[] = [];
  for (const [index, part] of parts.entries()) {
    prefix += part.text;
    const next = findElements(evaluate, prefix);
    if (next.length === 0) return { share: index / parts.length, elements };
    elements = next;
  }
  return { share: 0, elements: [] };
};

export const findNearestTemplates = (
  specs: InheritanceSpec[],
  templates: ReadonlyMap<string, LoadedArch>,
  evaluatorFor: (doc: XMLDocument) => XPathEvaluator,
): TemplateMatch[] => {
  const candidates = [...templates].map(([key, { doc }]) => {
    const evaluate = evaluatorFor(doc);
    const found = specs.map((spec) => matchFurthest(evaluate, spec.expr));
    const score = found.reduce((sum, { share }) => sum + share, 0);
    return { key, score, elements: found[0]?.elements ?? [] };
  });
  const best = Math.max(0, ...candidates.map(({ score }) => score));
  return best === 0 ? [] : candidates.filter(({ score }) => score === best);
};
