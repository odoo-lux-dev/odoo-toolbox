import { describe, expect, it } from "vitest";

import { buildInheritedView, buildXPathBlock } from "./inherit-snippet";

describe("buildXPathBlock", () => {
  it("escapes the expression", () => {
    expect(buildXPathBlock(`//a[@b="1 & 2"]`, "after")).toBe(
      `<xpath expr="//a[@b=&quot;1 &amp; 2&quot;]" position="after">\n\n</xpath>`,
    );
  });

  it("starts an attribute to change", () => {
    expect(buildXPathBlock("//sheet", "attributes")).toBe(
      `<xpath expr="//sheet" position="attributes">\n    <attribute name=""></attribute>\n</xpath>`,
    );
  });
});

describe("buildInheritedView", () => {
  const input = {
    model: "sale.order",
    viewType: "form",
    expr: "//sheet",
    position: "inside",
  } as const;

  it("wraps the block in a view that inherits the displayed one", () => {
    expect(buildInheritedView({ ...input, inheritRef: "sale.view_order_form" })).toBe(
      `<record id="view_order_form_inherit" model="ir.ui.view">
    <field name="name">sale.order.form.inherit</field>
    <field name="model">sale.order</field>
    <field name="inherit_id" ref="sale.view_order_form"/>
    <field name="arch" type="xml">
        <xpath expr="//sheet" position="inside">

        </xpath>
    </field>
</record>`,
    );
  });

  it("leaves a reference to fill in when the XML ID is unknown", () => {
    expect(buildInheritedView({ ...input, inheritRef: null })).toContain(
      `ref="module.view_xml_id"`,
    );
  });

  it("extends a template with a <template> tag", () => {
    expect(
      buildInheritedView({
        inheritRef: "website.layout",
        model: "website.layout",
        viewType: "qweb",
        expr: "//footer",
        position: "inside",
      }),
    ).toBe(
      [
        `<template id="layout_inherit" inherit_id="website.layout">`,
        `    <xpath expr="//footer" position="inside">`,
        ``,
        `    </xpath>`,
        `</template>`,
      ].join("\n"),
    );
  });
});
