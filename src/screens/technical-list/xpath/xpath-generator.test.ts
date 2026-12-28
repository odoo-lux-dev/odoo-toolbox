import { describe, expect, test } from "vitest";

import { archFieldPath, findArchElement, findArchTwins, generateXPath } from "./xpath-generator";

const doc = new DOMParser().parseFromString(
  `<form>
    <sheet>
      <div class="oe_title"><h1><field name="name"/></h1></div>
      <group name="main"><field name="partner_id"/></group>
      <group><field name="date"/></group>
      <group><field name="date_end"/></group>
      <notebook>
        <page name="lines">
          <field name="line_ids">
            <list><field name="name"/><field name="product_id"/></list>
          </field>
        </page>
      </notebook>
    </sheet>
  </form>`,
  "text/xml",
);

const field = (name: string, fieldPath: string[] = []) =>
  findArchElement(doc, { tag: "field", name, fieldPath })!;

describe("generateXPath", () => {
  test("uses the name alone when it is unique", () => {
    expect(generateXPath(field("partner_id"))).toEqual({
      expr: "//field[@name='partner_id']",
      count: 1,
    });
  });

  test("adds the closest identifying ancestor to tell same-name fields apart", () => {
    expect(generateXPath(field("name", ["line_ids"]))).toEqual({
      expr: "//field[@name='line_ids']//list//field[@name='name']",
      count: 1,
    });
    expect(generateXPath(field("name"))).toEqual({
      expr: "//div[hasclass('oe_title')]//field[@name='name']",
      count: 1,
    });
  });

  test("falls back to a position for anonymous elements", () => {
    const group = field("date_end").parentElement!;
    expect(generateXPath(group)).toEqual({ expr: "//group[3]", count: 1 });
  });
});

test("archFieldPath lists the enclosing x2many fields", () => {
  expect(archFieldPath(field("product_id", ["line_ids"]))).toEqual(["line_ids"]);
});

test("findArchElement prefers the sub-view the element was picked in", () => {
  const subviews = new DOMParser().parseFromString(
    `<form><field name="line_ids"><form><field name="qty"/></form><list><field name="qty"/></list></field></form>`,
    "text/xml",
  );
  const picked = findArchElement(subviews, {
    tag: "field",
    name: "qty",
    fieldPath: ["line_ids"],
    subview: "list",
  });
  expect(picked?.parentElement?.tagName).toBe("list");
  expect(generateXPath(picked!).expr).toBe("//field[@name='line_ids']//list//field[@name='qty']");
});

test("findArchTwins finds the same field elsewhere in the view, not in another sub-view", () => {
  const twins = new DOMParser().parseFromString(
    `<form><field name="qty"/><group><field name="qty"/></group><field name="line_ids"><list><field name="qty"/></list></field></form>`,
    "text/xml",
  );
  const [first, second, inLines] = twins.querySelectorAll("[name=qty]");
  expect(findArchTwins(second)).toEqual([first, second]);
  expect(findArchTwins(inLines)).toEqual([inLines]);
});

test("findArchElement finds a column without a name by its first field", () => {
  const doc = new DOMParser().parseFromString(
    `<list><column><field name="product_id"/><field name="name"/></column></list>`,
    "text/xml",
  );
  const target = { tag: "column" as const, name: "product_id", fieldPath: [] };
  expect(findArchElement(doc, target)?.tagName).toBe("column");
});

test("generateXPath names the nodes of a template by what they are about", () => {
  const template = new DOMParser().parseFromString(
    `<t><t t-call="web.external_layout"><span t-field="doc.name" class="h1"/><t t-if="doc.note"/><t t-elif="doc.ref"/></t>
     <div class="row"><p/></div><p/></t>`,
    "text/xml",
  );
  const exprOf = (selector: string) => generateXPath(template.querySelector(selector)!).expr;
  expect(exprOf("[t-call]")).toBe("//t[@t-call='web.external_layout']");
  expect(exprOf("span")).toBe("//span[@t-field='doc.name']");
  expect(exprOf("[t-if]")).toBe("//t[@t-if='doc.note']");
  expect(exprOf("[t-elif]")).toBe("//t[@t-elif='doc.ref']");
  expect(exprOf("p")).toBe("//div[hasclass('row')]//p");
});
