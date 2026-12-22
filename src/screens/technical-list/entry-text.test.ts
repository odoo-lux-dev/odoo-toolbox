import { describe, expect, test } from "vitest";

import { entryText } from "./entry-text";

describe("entryText", () => {
  test("shows expressions as written, without JSON quotes", () => {
    expect(entryText("{'show_vat': True}")).toBe("{'show_vat': True}");
  });

  test("serializes structured values", () => {
    expect(entryText([["draft", "Quotation"]])).toBe('[["draft","Quotation"]]');
  });

  test.each([null, undefined, false, "", "{}", "[]", {}, []])("is empty for %j", (value) => {
    expect(entryText(value)).toBe("");
  });
});
