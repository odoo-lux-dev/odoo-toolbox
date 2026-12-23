import { describe, expect, test } from "vitest";

import {
  buildOutsideFields,
  describeColumn,
  formatFieldValue,
  readHiddenElements,
  readX2many,
  type ExpressionScope,
  type ViewArch,
} from "./view-arch";

const parseArch = (xml: string) => new DOMParser().parseFromString(xml, "text/xml").documentElement;

/** Evaluates `name == value` and the True/1 constants, enough for these archs. */
const isTrue =
  (values: Record<string, unknown>) => (expression: string, _scope: ExpressionScope) => {
    if (expression === "True" || expression === "1") return true;
    const [name, value] = expression.split(" == ");
    return name !== undefined && value !== undefined && String(values[name]) === value;
  };

const archOf = (xml: string, values: Record<string, unknown> = {}): ViewArch => ({
  xmlDoc: parseArch(xml),
  resModel: "sale.order",
  fields: {
    state: { type: "selection", string: "Status" },
    company_id: { type: "many2one", string: "Company", required: true, relation: "res.company" },
    currency_id: { type: "many2one", string: "Currency", readonly: true },
    note: { type: "html", string: "Note" },
    order_line: { type: "one2many", string: "Lines" },
    locked: { type: "boolean", string: "Locked" },
  },
  isTrue: isTrue(values),
  values,
  recordId: 7,
});

const nothingRendered = { fieldNames: new Set<string>(), buttonKeys: new Set<string>() };

describe("readHiddenElements", () => {
  test("lists the fields whose own expression or a container's is true", () => {
    const arch = archOf(
      `<form>
        <field name="state"/>
        <field name="company_id" invisible="1"/>
        <group invisible="state == draft"><field name="currency_id"/></group>
        <group invisible="state == sale"><field name="note"/></group>
      </form>`,
      { state: "draft", company_id: { id: 1, display_name: "My Company" } },
    );

    const hidden = readHiddenElements(arch, nothingRendered);

    expect(hidden.fields.map((field) => field.name)).toEqual(["company_id", "currency_id"]);
    expect(hidden.fields[0]).toMatchObject({
      type: "m2o",
      label: "Company",
      value: "My Company",
      canBeRequired: true,
      canBeInvisible: true,
      invisibleCondition: "1",
      hiddenReason: "invisible",
    });
    expect(hidden.fields[1]!.debugInfo?.invisible).toBe("state == draft");
    expect(hidden.fields[1]!.canBeReadonly).toBe(true);
    expect(hidden.viewFieldNames).toEqual(["state", "company_id", "currency_id", "note"]);
    expect(hidden.recordId).toBe(7);
  });

  test("keeps the invisible condition of every element, rendered or not", () => {
    const arch = archOf(
      `<form>
        <header><button name="action_confirm" type="object" invisible="state == sale"/></header>
        <field name="state" invisible="0"/>
        <group invisible="state == sale"><field name="note"/></group>
        <field name="locked" column_invisible="True" invisible="state == draft"/>
      </form>`,
      { state: "draft" },
    );
    const rendered = {
      fieldNames: new Set(["state", "note"]),
      buttonKeys: new Set(["object:action_confirm"]),
    };

    const { invisibleConditions } = readHiddenElements(arch, rendered);

    expect(Object.fromEntries(invisibleConditions.fields)).toEqual({
      note: "state == sale",
      locked: "True",
    });
    expect(Object.fromEntries(invisibleConditions.buttons)).toEqual({
      "object:action_confirm": "state == sale",
    });
  });

  test("skips the fields the page renders, even when another node is invisible", () => {
    const arch = archOf(`<form><field name="state"/><field name="state" invisible="1"/></form>`);
    const rendered = { fieldNames: new Set(["state"]), buttonKeys: new Set<string>() };

    expect(readHiddenElements(arch, rendered).fields).toEqual([]);
  });

  test("ignores the fields of x2many subviews", () => {
    const arch = archOf(
      `<form><field name="order_line"><list><field name="note" invisible="1"/></list></field></form>`,
    );

    const hidden = readHiddenElements(arch, nothingRendered);

    expect(hidden.fields).toEqual([]);
    expect(hidden.viewFieldNames).toEqual(["order_line"]);
  });

  test("reads column_invisible with the list scope", () => {
    const scopes: ExpressionScope[] = [];
    const arch = {
      ...archOf(`<list><field name="currency_id" column_invisible="True"/></list>`),
      isTrue: (_expression: string, scope: ExpressionScope) => {
        scopes.push(scope);
        return scope === "column";
      },
    };

    expect(readHiddenElements(arch, nothingRendered).fields.map((f) => f.name)).toEqual([
      "currency_id",
    ]);
    expect(scopes).toEqual(["column"]);
  });

  test("lists invisible object and action buttons, not the rendered ones", () => {
    const arch = archOf(
      `<form><header>
        <button name="action_confirm" type="object" string="Confirm" invisible="state == sale"/>
        <button name="action_cancel" type="object" string="Cancel" invisible="1"/>
        <button name="%(sale.wizard)d" type="action" invisible="1"/>
        <button special="cancel" invisible="1"/>
      </header></form>`,
      { state: "sale" },
    );
    const rendered = {
      fieldNames: new Set<string>(),
      buttonKeys: new Set(["object:action_confirm"]),
    };

    const hidden = readHiddenElements(arch, rendered);

    expect(hidden.buttons.map((b) => `${b.type}:${b.name}`)).toEqual([
      "action:%(sale.wizard)d",
      "object:action_cancel",
    ]);
    expect(hidden.buttons[1]).toMatchObject({ label: "Cancel", hiddenReason: "invisible" });
  });

  test("evaluates an expression once per scope", () => {
    let calls = 0;
    const arch = {
      ...archOf(
        `<form><group invisible="1"><field name="note"/><field name="locked"/></group></form>`,
      ),
      isTrue: () => {
        calls++;
        return true;
      },
    };

    readHiddenElements(arch, nothingRendered);

    expect(calls).toBe(1);
  });
});

describe("formatFieldValue", () => {
  test("shows the name of many2one values, whatever their shape", () => {
    expect(formatFieldValue([3, "Azure Interior"], "many2one")).toBe("Azure Interior");
    expect(formatFieldValue({ id: 3, display_name: "Azure Interior" }, "many2one")).toBe(
      "Azure Interior",
    );
  });

  test("shows the ids of x2many lists", () => {
    expect(formatFieldValue({ currentIds: [1, 2] }, "one2many")).toBe("[1,2]");
    expect(formatFieldValue([1, 2, 3], "many2many")).toBe("[1,2,3]");
  });

  test("keeps false for booleans only", () => {
    expect(formatFieldValue(false, "boolean")).toBe("false");
    expect(formatFieldValue(false, "char")).toBe("");
    expect(formatFieldValue(null, "date")).toBe("");
  });

  test("serializes dates and other values", () => {
    expect(formatFieldValue({ toISO: () => "2026-12-01T10:00:00" }, "datetime")).toBe(
      "2026-12-01T10:00:00",
    );
    expect(formatFieldValue(12.5, "float")).toBe("12.5");
    expect(formatFieldValue({ a: 1 }, "json")).toBe('{"a":1}');
  });
});

describe("readX2many", () => {
  const fields = {
    line_ids: { type: "one2many", relation: "sale.order.line" },
    name: { type: "char" },
  };

  test("counts the lines of a list, unsaved ones included", () => {
    expect(
      readX2many({ fields, values: { line_ids: { currentIds: [1, "virtual_2"] } } }, "line_ids"),
    ).toEqual({ count: 2, relation: "sale.order.line" });
    expect(readX2many({ fields, values: { line_ids: { currentIds: [] } } }, "line_ids")).toEqual({
      count: 0,
      relation: "sale.order.line",
    });
  });

  test("is unknown for other types and for fields the record does not hold", () => {
    expect(readX2many({ fields, values: { name: "S0001" } }, "name")).toBeNull();
    expect(readX2many({ fields, values: {} }, "line_ids")).toBeNull();
  });
});

test("describeColumn reads the fields in the model of the list that shows the column", () => {
  const grouped = (name: string) => ({
    name,
    type: "",
    label: "",
    value: "Desk",
    canBeRequired: false,
    canBeReadonly: false,
    canBeInvisible: false,
  });
  const arch = archOf(
    `<form><field name="note"/><field name="order_line"><list><column name="product">
      <field name="product_id" string="Product" required="not display_type" invisible="display_type"/>
    </column></list></field></form>`,
    {
      order_line: {
        resModel: "sale.order.line",
        fields: {
          product_id: { type: "many2one", string: "Variant", relation: "product.product" },
        },
      },
    },
  );
  const column = {
    ...grouped("product"),
    column: { listField: "order_line", fields: [grouped("product_id")] },
  };

  expect(describeColumn(column, arch).column?.fields[0]).toMatchObject({
    type: "m2o",
    label: "Product",
    value: "Desk",
    canBeRequired: true,
    canBeInvisible: true,
    debugInfo: { resModel: "sale.order.line", relation: "product.product" },
  });
});

test("buildOutsideFields keeps the model fields absent from the view", () => {
  const fields = buildOutsideFields(
    {
      access_token: { type: "char", string: "Security Token" },
      state: { type: "selection", string: "Status" },
      create_uid: { type: "many2one", string: "Created by", readonly: true },
    },
    { access_token: "abc", create_uid: [2, "Mitchell Admin"] },
    ["state"],
    "sale.order",
  );

  expect(fields.map((f) => f.name)).toEqual(["access_token", "create_uid"]);
  expect(fields[1]).toMatchObject({
    type: "m2o",
    label: "Created by",
    value: "Mitchell Admin",
    canBeReadonly: true,
    hiddenReason: "outside",
  });
  expect(fields[1]!.debugInfo?.resModel).toBe("sale.order");
});
