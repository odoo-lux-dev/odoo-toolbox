import { expect, test } from "vitest";

import { readBranding } from "./arch-branding";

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
