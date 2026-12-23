import { describe, expect, test } from "vitest";

import { traceXPath, type XPathEvaluator } from "./xpath-trace";

const doc = new DOMParser().parseFromString(
  `<form><sheet><notebook><page name="order_lines"/><page name="other_information"/></notebook></sheet></form>`,
  "text/xml",
);

/** happy-dom has no XPath: answers the prefixes these tests evaluate. */
const fakeEvaluator =
  (answers: Record<string, Node[]>): XPathEvaluator =>
  (expr) => {
    if (!(expr in answers)) throw new Error(`Unexpected ${expr}`);
    return answers[expr];
  };

const pages = [...doc.getElementsByTagName("page")];
const notebook = doc.getElementsByTagName("notebook")[0];

describe("traceXPath", () => {
  test("finds the failing predicate and suggests the closest values", () => {
    const trace = traceXPath(
      "//notebook/page[@name='other_info']",
      fakeEvaluator({
        "//notebook/page[@name='other_info']": [],
        "//notebook": [notebook],
        "//notebook/page": pages,
        "//notebook/page[@name='other_info']/x": [],
      }),
      doc.documentElement,
    );
    expect(trace.parts!.map((part) => part.count)).toEqual([1, 2, 0]);
    expect(trace.failingIndex).toBe(2);
    expect(trace.foundBeforeFailure).toEqual(pages);
    expect(trace.suggestions[0]).toEqual({
      label: "[@name='other_information']",
      expr: "//notebook/page[@name='other_information']",
    });
  });

  test("suggests tags for a failing step and keeps what follows", () => {
    const trace = traceXPath(
      "//notebook/pages[@name='order_lines']",
      fakeEvaluator({
        "//notebook/pages[@name='order_lines']": [],
        "//notebook": [notebook],
        "//notebook/pages": [],
      }),
      doc.documentElement,
    );
    expect(trace.failingIndex).toBe(1);
    expect(trace.suggestions).toEqual([
      { label: "/page", expr: "//notebook/page[@name='order_lines']" },
    ]);
  });

  test("reports evaluation errors on the part that raises", () => {
    const evaluate: XPathEvaluator = (expr) => {
      if (expr.includes("[")) throw new Error("bad");
      return [notebook];
    };
    const trace = traceXPath("//notebook[@=]", evaluate, doc.documentElement);
    expect(trace.error).toBe("bad");
    expect(trace.parts![1].error).toBe("bad");
    expect(trace.suggestions).toEqual([]);
  });
});

test("only proposes tags close to a misspelled step", () => {
  const trace = traceXPath("//notebok", fakeEvaluator({ "//notebok": [] }), doc.documentElement);
  expect(trace.suggestions.map((suggestion) => suggestion.label)).toEqual(["//notebook"]);
});
