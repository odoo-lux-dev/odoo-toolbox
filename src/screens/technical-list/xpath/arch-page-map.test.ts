import { beforeEach, describe, expect, test } from "vitest";

import {
  closedTabOf,
  findPageMatch,
  findXPathPickTarget,
  readPickedArchTarget,
} from "./arch-page-map";

const arch = new DOMParser().parseFromString(
  `<form><sheet>
    <field name="name"/>
    <notebook>
      <page name="lines"><field name="line_ids"><list><field name="name"/></list></field></page>
      <page name="other"><group><field name="note"/></group></page>
    </notebook>
  </sheet></form>`,
  "text/xml",
);
const archField = (index: number) => arch.getElementsByTagName("field")[index];

beforeEach(() => {
  document.body.innerHTML = `
    <div class="o_field_widget" name="name" id="main-name"></div>
    <div class="o_notebook_headers"><a name="lines"></a><a name="other" id="other-tab"></a></div>
    <div class="o_field_widget o_field_one2many" name="line_ids" id="lines">
      <table><tr><td class="o_data_cell o_field_cell" name="name" id="line-name"></td></tr></table>
    </div>`;
});

describe("findPageMatch", () => {
  test("matches a field only inside the same x2many sub-view", () => {
    expect(findPageMatch(archField(0)).elements.map((el) => el.id)).toEqual(["main-name"]);
    expect(findPageMatch(archField(2)).elements.map((el) => el.id)).toEqual(["line-name"]);
  });

  test("falls back to the notebook tab of a page that is not open", () => {
    expect(findPageMatch(archField(3))).toEqual({
      kind: "near",
      elements: [document.getElementById("other-tab")!],
    });
  });

  test("uses the rendered elements inside a node that is not rendered itself", () => {
    const match = findPageMatch(arch.getElementsByTagName("sheet")[0]);
    expect(match.kind).toBe("inside");
  });
});

test("closedTabOf ignores the open tab, whose missing elements are hidden", () => {
  const tab = document.getElementById("other-tab")!;
  expect(closedTabOf(findPageMatch(archField(3)))).toBe(tab);
  tab.classList.add("active");
  expect(closedTabOf(findPageMatch(archField(3)))).toBeNull();
});

test("finds the notebook tabs of Odoo 20, which are buttons", () => {
  document.querySelector(".o_notebook_headers")!.innerHTML =
    `<button name="lines"></button><button name="other" id="other-tab"></button>`;
  const tab = document.getElementById("other-tab")!;

  expect(findPageMatch(archField(3))).toEqual({ kind: "near", elements: [tab] });
  expect(findXPathPickTarget(tab)).toBe(tab);
  expect(readPickedArchTarget(tab)).toEqual({ tag: "page", name: "other", fieldPath: [] });
});

test("reads the fields of a list column that groups several", () => {
  document.querySelector("tr")!.innerHTML = `<td class="o_data_cell o_field_cell" name="group">
      <div class="o_column_group_field" data-field-name="name" id="grouped"><span>Desk</span></div>
    </td>`;
  const grouped = document.getElementById("grouped")!;
  const target = { tag: "field", name: "name", fieldPath: ["line_ids"] };

  expect(findPageMatch(archField(2))).toEqual({ kind: "exact", elements: [grouped] });
  expect(findXPathPickTarget(grouped.querySelector("span")!)).toBe(grouped);
  expect(readPickedArchTarget(grouped)).toEqual(target);
  expect(readPickedArchTarget(document.querySelector("td")!)).toEqual({
    tag: "column",
    name: "group",
    fieldPath: ["line_ids"],
  });
});

test("readPickedArchTarget reads the x2many path of a picked cell", () => {
  expect(readPickedArchTarget(document.getElementById("line-name")!)).toEqual({
    tag: "field",
    name: "name",
    fieldPath: ["line_ids"],
  });
  expect(readPickedArchTarget(document.getElementById("other-tab")!)).toEqual({
    tag: "page",
    name: "other",
    fieldPath: [],
  });
});
