import { expect, test } from "vitest";

import { readBranding } from "./arch-branding";

const parse = (arch: string) => new DOMParser().parseFromString(arch, "text/xml");

test("readBranding strips the marks and finds each node in the arch of its view", () => {
  const doc = new DOMParser().parseFromString(
    `<form data-oe-id="1" data-oe-model="ir.ui.view" data-oe-field="arch">
      <sheet>
        <group><field name="a"/></group>
        <group data-oe-id="2" data-oe-xpath="/data/xpath/group" data-oe-model="ir.ui.view" data-oe-field="arch">
          <field name="b"/>
        </group>
        <group><field name="c"/></group>
      </sheet>
    </form>`,
    "text/xml",
  );
  const branding = readBranding(doc);
  const [groupA, added, groupC] = [...doc.getElementsByTagName("group")];
  const fieldB = added.firstElementChild!;

  expect(doc.querySelector("[data-oe-id], [data-oe-xpath]")).toBeNull();
  expect([...branding.viewIds]).toEqual([1, 2]);
  expect(branding.ownerIdOf(fieldB)).toBe(2);
  expect(branding.ownerIdOf(groupC.firstElementChild!)).toBe(1);
  expect(branding.ownerPathOf(fieldB)).toBe("/data/xpath/group/field[1]");
  expect(branding.ownerPathOf(groupA)).toBe("/form/sheet[1]/group[1]");
  expect(branding.ownerPathOf(groupC.firstElementChild!)).toBe("/form/sheet[1]/group[2]/field[1]");
});

test("counts the nodes a view replaced, and removes the marks Odoo leaves for them", () => {
  const doc = parse(
    `<form data-oe-id="1"><group><?apply-inheritance-specs-node-removal field?><label data-oe-id="2" data-oe-xpath="/data/field/label"/><field name="b"/><button name="c"/></group><p>a<?apply-inheritance-specs-node-removal i?>b</p></form>`,
  );
  const { ownerPathOf } = readBranding(doc);

  expect(ownerPathOf(doc.querySelector("field")!)).toBe("/form/group[1]/field[2]");
  expect(ownerPathOf(doc.querySelector("button")!)).toBe("/form/group[1]/button[1]");
  expect(new XMLSerializer().serializeToString(doc)).not.toContain("node-removal");
  expect(doc.querySelector("p")!.childNodes).toHaveLength(1);
});

test("skips the siblings inserted elsewhere by the same view or without an owner", () => {
  const doc = parse(
    `<form data-oe-id="1"><group data-oe-id="2" data-oe-xpath="/data/xpath[1]/group"><field name="late" data-oe-id="2" data-oe-xpath="/data/xpath[2]/field"/><field name="a"/></group><span t-field="o.x" data-oe-xpath="/data/xpath[3]/span"/><span name="b"/></form>`,
  );
  const { ownerPathOf } = readBranding(doc);

  expect(ownerPathOf(doc.querySelector("[name=a]")!)).toBe("/data/xpath[1]/group/field[1]");
  expect(ownerPathOf(doc.querySelector("[name=b]")!)).toBe("/form/span[1]");
});

test("restarts from the root of a view that another one wraps", () => {
  const doc = parse(
    `<div data-oe-id="2" data-oe-xpath="/data/xpath/div"><t data-oe-id="1"><p/></t></div>`,
  );
  const { ownerIdOf, ownerPathOf } = readBranding(doc);

  expect(ownerIdOf(doc.querySelector("p")!)).toBe(1);
  expect(ownerPathOf(doc.querySelector("p")!)).toBe("/t/p[1]");
});
