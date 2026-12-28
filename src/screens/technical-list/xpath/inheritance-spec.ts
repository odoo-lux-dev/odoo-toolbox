import { readParserError, type XmlError } from "./parser-error";
import { xpathLiteral } from "./xpath-expression";

export interface InheritanceSpec {
  kind: "expression" | "xpath" | "node";
  /** Position of its opening tag among those of the input. */
  tagIndex: number;
  expr: string;
  position: string | null;
  source: string;
}

export type ParsedSpecs =
  | { specs: InheritanceSpec[]; inheritRef: string | null }
  | { error: XmlError };

const WRAPPER_TAG = "x-root";
const CONTAINER_TAGS = new Set(["odoo", "openerp", "data", "template"]);

const openingTag = (element: Element) => {
  const attributes = [...element.attributes].map((attr) => ` ${attr.name}="${attr.value}"`);
  return `<${element.tagName}${attributes.join("")}>`;
};

/** Expression equivalent to Odoo's `locate_node` for a spec that is not an `<xpath>`. */
const nodeSpecXPath = (spec: Element): string => {
  if (spec.tagName === "field")
    return `//field[@name=${xpathLiteral(spec.getAttribute("name") ?? "")}]`;
  const tests = [...spec.attributes]
    .filter((attr) => attr.name !== "position")
    .map((attr) => `@${attr.name}=${xpathLiteral(attr.value)}`);
  return tests.length > 0 ? `//${spec.tagName}[${tests.join(" and ")}]` : `//${spec.tagName}`;
};

const toSpec = (element: Element, tagIndex: number): InheritanceSpec => ({
  kind: element.tagName === "xpath" ? "xpath" : "node",
  tagIndex,
  expr: element.tagName === "xpath" ? (element.getAttribute("expr") ?? "") : nodeSpecXPath(element),
  position: element.getAttribute("position"),
  source: openingTag(element),
});

const isSpec = (element: Element) =>
  element.tagName === "xpath" || element.hasAttribute("position");

const collectSpecs = (parent: Element, specs: Element[]) => {
  for (const child of parent.children) {
    if (CONTAINER_TAGS.has(child.tagName)) {
      collectSpecs(child, specs);
    } else if (child.tagName === "record") {
      const arch = [...child.children].find(
        (field) => field.tagName === "field" && field.getAttribute("name") === "arch",
      );
      if (arch) collectSpecs(arch, specs);
    } else if (isSpec(child)) {
      specs.push(child);
      // `position="move"` children are located in the parent view too.
      specs.push(...child.querySelectorAll('[position="move"]'));
    }
  }
};

const findInheritRef = (root: Element) =>
  root.querySelector("template[inherit_id]")?.getAttribute("inherit_id") ??
  [...root.querySelectorAll("record > field")]
    .find((field) => field.getAttribute("name") === "inherit_id")
    ?.getAttribute("ref") ??
  null;

export const parseSpecs = (input: string): ParsedSpecs => {
  const text = input.trim();
  if (!text) return { specs: [], inheritRef: null };
  if (!text.startsWith("<")) {
    return {
      specs: [{ kind: "expression", tagIndex: -1, expr: text, position: null, source: text }],
      inheritRef: null,
    };
  }
  const doc = new DOMParser().parseFromString(
    `<${WRAPPER_TAG}>${input.replace(/<\?xml[^>]*\?>/, "")}</${WRAPPER_TAG}>`,
    "text/xml",
  );
  const parserError = doc.querySelector("parsererror");
  if (parserError) return { error: readParserError(parserError.textContent ?? "", WRAPPER_TAG) };
  const root = doc.documentElement;
  const specs: Element[] = [];
  collectSpecs(root, specs);
  const tags = [...root.querySelectorAll("*")];
  return {
    specs: specs.map((element) => toSpec(element, tags.indexOf(element))),
    inheritRef: findInheritRef(root),
  };
};
