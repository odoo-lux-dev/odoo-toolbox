import { describe, expect, test } from "vitest";

import { parseSpecs } from "./inheritance-spec";

describe("parseSpecs", () => {
  test("reads a bare expression", () => {
    expect(parseSpecs("  //field[@name='a'] ")).toEqual({
      specs: [
        {
          kind: "expression",
          tagIndex: -1,
          expr: "//field[@name='a']",
          position: null,
          source: "//field[@name='a']",
        },
      ],
      inheritRef: null,
    });
  });

  test("converts node specs the way Odoo's locate_node matches them", () => {
    const parsed = parseSpecs(
      `<field name="partner_id" position="after"/><div class="oe_title" name="t" position="inside"/>`,
    );
    expect("specs" in parsed && parsed.specs.map((spec) => spec.expr)).toEqual([
      "//field[@name='partner_id']",
      "//div[@class='oe_title' and @name='t']",
    ]);
  });

  test("reads the specs and the parent of a whole record, moved nodes included", () => {
    const parsed = parseSpecs(`<?xml version="1.0"?>
      <odoo><record id="x" model="ir.ui.view">
        <field name="inherit_id" ref="sale.view_order_form"/>
        <field name="arch" type="xml">
          <data>
            <xpath expr="//group[@name='sale_info']" position="after">
              <field name="user_id" position="move"/>
            </xpath>
          </data>
        </field>
      </record></odoo>`);
    expect(parsed).toEqual({
      specs: [
        {
          kind: "xpath",
          tagIndex: 5,
          expr: "//group[@name='sale_info']",
          position: "after",
          source: `<xpath expr="//group[@name='sale_info']" position="after">`,
        },
        {
          kind: "node",
          tagIndex: 6,
          expr: "//field[@name='user_id']",
          position: "move",
          source: `<field name="user_id" position="move">`,
        },
      ],
      inheritRef: "sale.view_order_form",
    });
  });

  test("reports invalid XML", () => {
    expect("error" in parseSpecs("<xpath expr='//a'>")).toBe(true);
  });

  test("reads the specs of an inherited template", () => {
    expect(
      parseSpecs(
        `<template id="x" inherit_id="website.layout"><xpath expr="//footer" position="inside"/></template>`,
      ),
    ).toMatchObject({ inheritRef: "website.layout", specs: [{ expr: "//footer" }] });
  });
});
