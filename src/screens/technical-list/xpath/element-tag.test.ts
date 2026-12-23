import { describe, expect, it } from "vitest";

import { attributeLabel, branchFrom, locationLabel } from "./element-tag";

const labelOf = (xml: string) =>
  attributeLabel(new DOMParser().parseFromString(xml, "text/xml").documentElement);

describe("attributeLabel", () => {
  it.each([
    [`<group name="sale_header" class="o_group"/>`, { value: "sale_header" }],
    [`<div id="left_panel"/>`, { value: "#left_panel" }],
    [`<form class="o_sale_order"/>`, { value: ".o_sale_order" }],
    [`<div class="o_row mt16  gap-2"/>`, { value: ".o_row", suffix: "+2" }],
    [`<page string="Other Info"/>`, { value: '"Other Info"' }],
    [`<label for="partner_id" string="Customer"/>`, { prefix: "for=", value: "partner_id" }],
    [`<t t-name="card"/>`, { prefix: "t-name=", value: "card" }],
  ])("marks the attribute shown for %s", (xml, label) => {
    expect(labelOf(xml)).toEqual(label);
  });

  it("has none for an element without an identifying attribute", () => {
    expect(labelOf(`<sheet/>`)).toBeNull();
  });
});

describe("branchFrom", () => {
  it("locates an element by the parents it does not share with the reference", () => {
    const form = new DOMParser().parseFromString(
      `<form><sheet><h1><field name="name"/></h1><field name="order_line"><list><field name="name"/></list></field></sheet></form>`,
      "text/xml",
    ).documentElement;
    const [title, line] = form.querySelectorAll('field[name="name"]');

    expect(branchFrom(title, line).map(locationLabel)).toEqual(["order_line", "list"]);
    expect(branchFrom(line, title).map(locationLabel)).toEqual(["h1"]);
  });
});
