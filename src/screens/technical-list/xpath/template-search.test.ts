import { describe, expect, it } from "vitest";

import { parseSpecs } from "./inheritance-spec";
import { findMatchingTemplates, findNearestTemplates } from "./template-search";
import type { XPathEvaluator } from "./xpath-trace";

const ARCHS = {
  "m.page": `<t><div class="intro main"/></t>`,
  "m.layout": `<t><footer id="end"/><div/><div/></t>`,
};

const templates = new Map(
  Object.entries(ARCHS).map(([key, arch]) => [
    key,
    {
      doc: new DOMParser().parseFromString(arch, "text/xml"),
      combined: true,
      view: null,
      ownerOf: () => null,
      ownerPathOf: () => null,
    },
  ]),
);

/** happy-dom has no XPath: answers the `//tag` expressions of these tests. */
const evaluatorFor =
  (doc: XMLDocument): XPathEvaluator =>
  (expr) => {
    if (expr.endsWith("/@id")) return [doc.createAttribute("id")];
    if (!/^\/\/\w+$/.test(expr)) throw new Error("Invalid expression");
    return [...doc.querySelectorAll(expr.slice(2))];
  };

const specsOf = (input: string) => {
  const parsed = parseSpecs(input);
  if ("error" in parsed) throw new Error("Invalid input");
  return parsed.specs;
};

const nearest = (input: string) =>
  findNearestTemplates(specsOf(input), templates, evaluatorFor).map(({ key }) => key);

const search = (input: string) =>
  findMatchingTemplates(specsOf(input), templates, evaluatorFor).map(({ key }) => key);

const searchMany = (expr: string) =>
  search(`<xpath expr="//div" position="after"/><xpath expr="${expr}" position="after"/>`);

describe("findMatchingTemplates", () => {
  it("finds every template the expression matches", () => {
    expect(search("//footer")).toEqual(["m.layout"]);
    expect(search("//div")).toEqual(["m.page", "m.layout"]);
  });

  it("wants all the specs in the same template", () => {
    expect(searchMany("//footer")).toEqual(["m.layout"]);
    expect(searchMany("//header")).toEqual([]);
  });

  it("finds nothing for an unfinished expression, or for attributes", () => {
    expect(search("//footer[@id=")).toEqual([]);
    expect(search("//footer/@id")).toEqual([]);
    expect(search("")).toEqual([]);
  });
});

describe("findNearestTemplates", () => {
  it("finds where the expression goes the furthest", () => {
    expect(nearest("//footer//nope")).toEqual(["m.layout"]);
    expect(nearest("//div//nope")).toEqual(["m.page", "m.layout"]);
  });

  it("finds nothing when the first step fails everywhere, or for an unfinished expression", () => {
    expect(nearest("//nope//div")).toEqual([]);
    expect(nearest("//footer[@id=")).toEqual([]);
  });
});
