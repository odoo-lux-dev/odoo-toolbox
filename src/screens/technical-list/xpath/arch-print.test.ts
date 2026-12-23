import { expect, test } from "vitest";

import { printArch } from "./arch-print";

test("printArch indents the arch and records the lines of each element", () => {
  const doc = new DOMParser().parseFromString(
    `<form string="A &amp; B"><!-- c --><sheet><label>Hi</label><field name="x"/></sheet></form>`,
    "text/xml",
  );
  const { lines, ranges } = printArch(doc.documentElement);
  expect(lines).toEqual([
    `<form string="A &amp; B">`,
    `  <!-- c -->`,
    `  <sheet>`,
    `    <label>Hi</label>`,
    `    <field name="x"/>`,
    `  </sheet>`,
    `</form>`,
  ]);
  expect(ranges.get(doc.getElementsByTagName("sheet")[0])).toEqual({ start: 2, end: 5 });
});
