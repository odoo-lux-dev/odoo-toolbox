import { describe, expect, test } from "vitest";

import { splitXPath, toStandardXPath, xpathLiteral } from "./xpath-expression";

describe("splitXPath", () => {
  test("splits steps and predicates, keeping the text of each part", () => {
    const expr = "//form/sheet//page[@name='other_info']/group[2]";
    const parts = splitXPath(expr)!;
    expect(parts).toEqual([
      { text: "//form", kind: "step" },
      { text: "/sheet", kind: "step" },
      { text: "//page", kind: "step" },
      { text: "[@name='other_info']", kind: "predicate" },
      { text: "/group", kind: "step" },
      { text: "[2]", kind: "predicate" },
    ]);
    expect(parts.map((part) => part.text).join("")).toBe(expr);
  });

  test("ignores slashes and brackets inside strings and nested predicates", () => {
    expect(splitXPath("//div[@class='a/b]'][contains(@x, '[')]")!.map((p) => p.text)).toEqual([
      "//div",
      "[@class='a/b]']",
      "[contains(@x, '[')]",
    ]);
  });

  test("keeps axes and function steps", () => {
    expect(splitXPath("//field[@name='a']/following-sibling::field/text()")!.length).toBe(4);
  });

  test("returns null for unions, filter expressions and unbalanced input", () => {
    expect(splitXPath("//a | //b")).toBeNull();
    expect(splitXPath("(//field)[1]")).toBeNull();
    expect(splitXPath("//field[@name='a'")).toBeNull();
  });
});

describe("toStandardXPath", () => {
  test("rewrites hasclass() with one or several classes", () => {
    expect(toStandardXPath("//div[hasclass('oe_title', \"x\")]")).toBe(
      "//div[(contains(concat(' ', normalize-space(@class), ' '), concat(' ', 'oe_title', ' ')) and contains(concat(' ', normalize-space(@class), ' '), concat(' ', \"x\", ' ')))]",
    );
  });

  test("leaves other expressions alone", () => {
    expect(toStandardXPath("//field[@name='hasclass']")).toBe("//field[@name='hasclass']");
  });
});

test("xpathLiteral quotes any string", () => {
  expect(xpathLiteral("a")).toBe("'a'");
  expect(xpathLiteral("it's")).toBe('"it\'s"');
  expect(xpathLiteral(`a'b"c`)).toBe(`concat('a', "'", 'b"c')`);
});
