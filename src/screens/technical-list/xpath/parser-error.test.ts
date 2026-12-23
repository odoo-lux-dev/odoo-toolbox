import { describe, expect, test } from "vitest";

import { readParserError } from "./parser-error";

const chrome = (line: number, reason: string) =>
  `This page contains the following errors:error on line ${line} at column 12: ${reason}\n` +
  "Below is a rendering of the page up to the first error.";
const firefox = (line: number, reason: string) =>
  `XML Parsing Error: ${reason}\nLocation: https://odoo.test/odoo\nLine Number ${line}, Column 12:<a>\n---^`;

const read = (text: string) => readParserError(text, "x-root");

describe("readParserError", () => {
  test("names the tag left open, at the line that opens it", () => {
    expect(read(chrome(3, "Opening and ending tag mismatch: field line 2 and data"))).toEqual({
      kind: "unclosed",
      tag: "field",
      line: 2,
    });
    expect(read(chrome(1, "Opening and ending tag mismatch: xpath line 1 and x-root"))).toEqual({
      kind: "unclosed",
      tag: "xpath",
      line: 1,
    });
    expect(read(firefox(3, "mismatched tag. Expected: </field>."))).toEqual({
      kind: "unclosed",
      tag: "field",
      line: 3,
    });
  });

  test("never names the wrapper when a closing tag is left over", () => {
    expect(read(chrome(2, "Opening and ending tag mismatch: x-root line 1 and data"))).toEqual({
      kind: "unopened",
      tag: "data",
      line: 2,
    });
    expect(read(firefox(2, "mismatched tag. Expected: </x-root>."))).toEqual({
      kind: "other",
      reason: "mismatched tag",
      line: 2,
    });
  });

  test("keeps only the reason of the other errors", () => {
    expect(read(chrome(1, "AttValue: \" or ' expected"))).toEqual({
      kind: "other",
      reason: "AttValue: \" or ' expected",
      line: 1,
    });
    expect(read(firefox(1, "not well-formed"))).toEqual({
      kind: "other",
      reason: "not well-formed",
      line: 1,
    });
  });

  test("survives an unknown format", () => {
    expect(read("?")).toEqual({ kind: "other", reason: "", line: null });
  });
});
