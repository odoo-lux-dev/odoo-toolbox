import { describe, expect, test } from "vitest";

import type { DisplayedView } from "./arch-source";
import { findInInlineForms, locateInViews, type ViewLocator } from "./locate-view";

const parse = (xml: string) => new DOMParser().parseFromString(xml, "text/xml");

const ARCHS: Record<string, XMLDocument> = {
  "sale.order/form": parse(
    `<form><field name="order_line"><list><field name="product_id"/></list></field>` +
      `<field name="picking_ids"/>` +
      `<field name="tag_ids"><form><field name="color"/></form></field></form>`,
  ),
  "stock.picking/list": parse(`<list><field name="scheduled_date"/></list>`),
};

const locator: ViewLocator = {
  archOf: async (view: DisplayedView) => ({ doc: ARCHS[`${view.model}/${view.viewType}`] }),
  relationOf: async (model, field) =>
    model === "sale.order" && field === "picking_ids" ? "stock.picking" : null,
  listViewType: "list",
};
const main: DisplayedView = { model: "sale.order", viewType: "form", viewId: 1 };

describe("locateInViews", () => {
  test("finds a node of an inline sub-view in the main arch", async () => {
    const located = await locateInViews(
      main,
      { tag: "field", name: "product_id", fieldPath: ["order_line"], subview: "list" },
      locator,
    );
    expect(located?.view).toBe(main);
    expect(located?.element.getAttribute("name")).toBe("product_id");
  });

  test("goes on in the comodel's default view when the sub-view is not inline", async () => {
    const located = await locateInViews(
      main,
      { tag: "field", name: "scheduled_date", fieldPath: ["picking_ids"], subview: "list" },
      locator,
    );
    expect(located?.view).toEqual({ model: "stock.picking", viewType: "list", viewId: null });
  });

  test("gives up when the node is nowhere", async () => {
    expect(
      await locateInViews(main, { tag: "field", name: "x", fieldPath: [] }, locator),
    ).toBeNull();
  });
});

test("findInInlineForms finds a node of an inline x2many form", () => {
  expect(
    findInInlineForms(ARCHS["sale.order/form"], { tag: "field", name: "color", fieldPath: [] })
      ?.parentElement?.tagName,
  ).toBe("form");
});
