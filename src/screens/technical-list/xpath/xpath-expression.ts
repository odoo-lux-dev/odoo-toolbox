export interface XPathPart {
  text: string;
  kind: "step" | "predicate";
}

/** Null for unions and filter expressions such as `(//field)[1]`: they have no usable prefixes. */
export const splitXPath = (expr: string): XPathPart[] | null => {
  const parts: XPathPart[] = [];
  let current = "";
  let quote: string | null = null;
  let brackets = 0;
  let parens = 0;

  const flush = (kind: XPathPart["kind"]) => {
    if (current) parts.push({ text: current, kind });
    current = "";
  };

  for (const char of expr) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    const topLevel = brackets === 0 && parens === 0;
    if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "|" && topLevel) {
      return null;
    } else if (char === "(") {
      if (topLevel && !/[\w-]\s*$/.test(current)) return null;
      parens++;
    } else if (char === ")") {
      parens--;
    } else if (char === "[") {
      if (topLevel) flush("step");
      brackets++;
    } else if (char === "]") {
      brackets--;
      if (brackets === 0 && parens === 0) {
        current += char;
        flush("predicate");
        continue;
      }
    } else if (char === "/" && topLevel && current.replace(/\//g, "").trim()) {
      flush("step");
    }
    current += char;
  }
  if (quote || brackets !== 0 || parens !== 0) return null;
  flush("step");
  return parts.length > 0 ? parts : null;
};

const STRING_LITERAL = String.raw`(?:'[^']*'|"[^"]*")`;
const HASCLASS_CALL = new RegExp(
  String.raw`hasclass\(\s*(${STRING_LITERAL}(?:\s*,\s*${STRING_LITERAL})*)\s*\)`,
  "g",
);

/** Odoo registers `hasclass()` as an lxml extension: browsers only know standard XPath 1.0. */
export const toStandardXPath = (expr: string): string =>
  expr.replace(HASCLASS_CALL, (_, args: string) => {
    const classes = args.match(new RegExp(STRING_LITERAL, "g")) ?? [];
    const tests = classes.map(
      (literal) =>
        `contains(concat(' ', normalize-space(@class), ' '), concat(' ', ${literal}, ' '))`,
    );
    return `(${tests.join(" and ")})`;
  });

export const evaluatorFor = (doc: XMLDocument) => (expr: string) => {
  const result = doc.evaluate(
    toStandardXPath(expr),
    doc.documentElement,
    null,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    null,
  );
  return Array.from({ length: result.snapshotLength }, (_, index) => result.snapshotItem(index)!);
};

export const xpathLiteral = (value: string): string => {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `"${value}"`;
  return `concat('${value.split("'").join(`', "'", '`)}')`;
};

export const firstStringLiteral = (text: string): string | null => {
  const match = text.match(new RegExp(STRING_LITERAL));
  return match ? match[0].slice(1, -1) : null;
};
