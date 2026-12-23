import { describe, expect, it } from "vitest";

import { parseSpecs } from "./inheritance-spec";
import { replaceSpecExpression } from "./spec-rewrite";

const rewrite = (input: string, index: number, expr: string) => {
  const parsed = parseSpecs(input);
  if ("error" in parsed) throw new Error("invalid test XML");
  return replaceSpecExpression(input, parsed.specs[index], expr);
};

describe("replaceSpecExpression", () => {
  it("replaces a bare expression", () => {
    expect(rewrite("//sheeet", 0, "//sheet")).toBe("//sheet");
  });

  it("changes only the attribute of a node spec", () => {
    const input = `<data>
  <xpath expr="//sheet" position="inside"/>
  <field name="partner_id" position="after"/>
  <field name='order_lines' position="after"><field name="order_lines"/></field>
</data>`;
    expect(rewrite(input, 2, "//field[@name='order_line']")).toBe(
      input.replace("name='order_lines'", "name='order_line'"),
    );
  });

  it("leaves an earlier spec with the same text alone", () => {
    const input = `<data><!-- <a> --><xpath expr="//field[@name='a']" position="after"/><xpath expr="//field" position="after"/></data>`;
    expect(rewrite(input, 1, "//page")).toBe(input.replace(`"//field"`, `"//page"`));
  });

  it("escapes the expression for the quotes of the attribute", () => {
    expect(rewrite(`<xpath expr='//a' position="after"/>`, 0, `//a[@b='1 & 2']`)).toBe(
      `<xpath expr='//a[@b=&apos;1 &amp; 2&apos;]' position="after"/>`,
    );
  });

  it("turns a node spec into an xpath when its attributes cannot express the target", () => {
    expect(
      rewrite(
        `<odoo><notebok position="inside"><page><notebok/></page></notebok></odoo>`,
        0,
        "//notebook",
      ),
    ).toBe(
      `<odoo><xpath expr="//notebook" position="inside"><page><notebok/></page></xpath></odoo>`,
    );
    expect(rewrite(`<div class="a" id="b" position="after"/>`, 0, `//div[@class='c']`)).toBe(
      `<xpath expr="//div[@class='c']" position="after"/>`,
    );
  });
});
