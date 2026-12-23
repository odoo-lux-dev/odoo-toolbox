import { describe, expect, test } from "vitest";

import {
  DEFAULT_FILTERS,
  fieldTypesOf,
  filterElements,
  type ElementFilters,
} from "./filter-elements";
import type { ButtonInfo, FieldInfo } from "./types";

const field = (name: string, extra: Partial<FieldInfo> = {}): FieldInfo => ({
  name,
  type: "char",
  label: "",
  value: "",
  canBeRequired: false,
  canBeReadonly: false,
  canBeInvisible: false,
  ...extra,
});
const button = (name: string, extra: Partial<ButtonInfo> = {}): ButtonInfo => ({
  name,
  type: "object",
  label: "",
  canBeInvisible: false,
  ...extra,
});

const info = {
  technicalFields: [
    field("partner_id", { canBeRequired: true, label: "Customer", type: "m2o" }),
    field("amount_total", { canBeReadonly: true, canBeInvisible: true }),
    field("note"),
  ],
  technicalButtons: [button("action_confirm", { canBeInvisible: true }), button("action_draft")],
  hidden: {
    fields: [
      field("invoice_status", {
        canBeReadonly: true,
        canBeInvisible: true,
        hiddenReason: "invisible",
      }),
      field("company_id", { type: "m2o", canBeInvisible: true, hiddenReason: "invisible" }),
    ],
    buttons: [button("action_cancel", { canBeInvisible: true, hiddenReason: "invisible" })],
    viewFieldNames: [],
    invisibleConditions: { fields: new Map(), buttons: new Map() },
  },
};
const outside = [field("access_token", { hiddenReason: "outside" })];

const names = (filters: Partial<ElementFilters>) => {
  const result = filterElements(info, outside, { ...DEFAULT_FILTERS, ...filters });
  return [...result.fields, ...result.buttons].map((item) => item.name);
};

describe("filterElements", () => {
  test("shows the elements of the page by default", () => {
    expect(names({})).toEqual([
      "partner_id",
      "amount_total",
      "note",
      "action_confirm",
      "action_draft",
    ]);
  });

  test("searches names and labels, every word must match", () => {
    expect(names({ searchTerm: "custom" })).toEqual(["partner_id"]);
    expect(names({ searchTerm: "partner custom" })).toEqual(["partner_id"]);
    expect(names({ searchTerm: "partner note" })).toEqual([]);
  });

  test("ignores filter tokens still being typed", () => {
    expect(names({ searchTerm: "note is:" })).toEqual(["note"]);
  });

  test("keeps only the selected kind", () => {
    expect(names({ kind: "fields" })).toEqual(["partner_id", "amount_total", "note"]);
    expect(names({ kind: "buttons" })).toEqual(["action_confirm", "action_draft"]);
  });

  test("required or readonly only hides buttons, which can't be either", () => {
    expect(names({ required: "only" })).toEqual(["partner_id"]);
    expect(names({ readonly: "only" })).toEqual(["amount_total"]);
  });

  test("excluding a modifier keeps the other fields and the buttons", () => {
    expect(names({ readonly: "exclude" })).toEqual([
      "partner_id",
      "note",
      "action_confirm",
      "action_draft",
    ]);
  });

  test("invisible keeps the elements of the page that can be invisible, like readonly", () => {
    expect(names({ invisible: "only" })).toEqual(["amount_total", "action_confirm"]);
    expect(names({ invisible: "exclude" })).toEqual(["partner_id", "note", "action_draft"]);
  });

  test("hidden elements are added to the page elements", () => {
    expect(names({ showHidden: true, kind: "fields" })).toEqual([
      "partner_id",
      "amount_total",
      "note",
      "invoice_status",
      "company_id",
    ]);
    expect(names({ showHidden: true, invisible: "only", readonly: "only" })).toEqual([
      "amount_total",
      "invoice_status",
    ]);
  });

  test("fields outside the view are added to the page fields", () => {
    expect(names({ showOutside: true, kind: "fields" })).toEqual([
      "partner_id",
      "amount_total",
      "note",
      "access_token",
    ]);
  });

  test("a field type keeps the fields of that type only", () => {
    expect(names({ fieldType: "m2o" })).toEqual(["partner_id"]);
    expect(names({ fieldType: "m2o", showHidden: true })).toEqual(["partner_id", "company_id"]);
  });

  test("lists nothing without view info", () => {
    expect(filterElements(null, [], DEFAULT_FILTERS)).toEqual({ fields: [], buttons: [] });
  });
});

test("keeps a column when one of its fields matches", () => {
  const column = field("product", {
    type: "column",
    column: { fields: [field("product_id", { type: "m2o", canBeRequired: true })] },
  });
  const columnInfo = { technicalFields: [column, field("note")], technicalButtons: [] };
  const names = (patch: Partial<ElementFilters>) =>
    filterElements(columnInfo, [], { ...DEFAULT_FILTERS, ...patch }).fields.map(({ name }) => name);

  expect(names({ searchTerm: "product_id" })).toEqual(["product"]);
  expect(names({ fieldType: "m2o", required: "only" })).toEqual(["product"]);
  expect(names({ fieldType: "m2o", required: "exclude" })).toEqual([]);
  expect(fieldTypesOf(columnInfo, [])).toEqual(["char", "column", "m2o"]);
});

test("fieldTypesOf lists the distinct types of every group", () => {
  expect(fieldTypesOf(info, [field("token", { type: "text" })])).toEqual(["char", "m2o", "text"]);
});
