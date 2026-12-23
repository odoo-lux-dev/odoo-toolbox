import type { InheritanceSpec } from "./inheritance-spec";

interface SourceTag {
  start: number;
  text: string;
}

const MARKUP =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(?:"[^"]*"|'[^']*'|[^"'>])*>/g;
const ATTRIBUTE = /([\w:.-]+)(\s*=\s*)("[^"]*"|'[^']*')/g;
const SINGLE_ATTRIBUTE_XPATH = /^\/\/([\w:.-]+)\[@([\w:.-]+)=("[^"]*"|'[^']*')\]$/;

const isClosing = (tag: SourceTag) => tag.text.startsWith("</");
const isSelfClosing = (tag: SourceTag) => tag.text.endsWith("/>");

const readTags = (xml: string): SourceTag[] =>
  [...xml.matchAll(MARKUP)]
    .filter(([text]) => !/^<[!?]/.test(text))
    .map((match) => ({ start: match.index, text: match[0] }));

const closingTagOf = (tags: SourceTag[], opening: SourceTag) => {
  let depth = 0;
  for (const tag of tags.slice(tags.indexOf(opening))) {
    if (isClosing(tag)) depth--;
    else if (!isSelfClosing(tag)) depth++;
    if (depth === 0) return tag;
  }
  return opening;
};

const quoteAttribute = (value: string, quote: string) => {
  const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return `${quote}${escaped.replaceAll(quote, quote === '"' ? "&quot;" : "&apos;")}${quote}`;
};

const withAttribute = (tag: string, name: string, value: string) =>
  tag.replace(ATTRIBUTE, (whole, attribute, equals, current) =>
    attribute === name ? `${attribute}${equals}${quoteAttribute(value, current[0])}` : whole,
  );

const splice = (text: string, tag: SourceTag, replacement: string) =>
  text.slice(0, tag.start) + replacement + text.slice(tag.start + tag.text.length);

/** Null when the attributes of the node cannot express `expr`. */
const retargetNode = (tag: string, expr: string) => {
  const [, tagName, attribute, literal] = expr.match(SINGLE_ATTRIBUTE_XPATH) ?? [];
  if (!tagName || tag.match(/^<([\w:.-]+)/)?.[1] !== tagName) return null;
  const located =
    tagName === "field"
      ? ["name"]
      : [...tag.matchAll(ATTRIBUTE)].map(([, name]) => name).filter((name) => name !== "position");
  if (located.length !== 1 || located[0] !== attribute) return null;
  return withAttribute(tag, attribute, literal.slice(1, -1));
};

const convertToXPath = (input: string, tags: SourceTag[], opening: SourceTag, expr: string) => {
  const position = [...opening.text.matchAll(ATTRIBUTE)].find(([, name]) => name === "position")!;
  const end = isSelfClosing(opening) ? "/>" : ">";
  const closing = closingTagOf(tags, opening);
  const closed = closing === opening ? input : splice(input, closing, "</xpath>");
  return splice(closed, opening, `<xpath expr=${quoteAttribute(expr, '"')} ${position[0]}${end}`);
};

export const replaceSpecExpression = (input: string, spec: InheritanceSpec, expr: string) => {
  if (spec.kind === "expression") return expr;
  const tags = readTags(input);
  const opening = tags.filter((tag) => !isClosing(tag))[spec.tagIndex];
  if (spec.kind === "xpath")
    return splice(input, opening, withAttribute(opening.text, "expr", expr));
  const retargeted = retargetNode(opening.text, expr);
  return retargeted
    ? splice(input, opening, retargeted)
    : convertToXPath(input, tags, opening, expr);
};
