import type { Page } from "@playwright/test";

import { expect, openFirstRecord, test } from "../fixtures";

const panel = (page: Page) => page.getByRole("dialog", { name: "Technical List" });

const fieldNames = (page: Page) => panel(page).getByTitle("Click to copy field name");
const fieldName = (page: Page, name: string) =>
  fieldNames(page).filter({ hasText: new RegExp(`^${name}$`) });

const openPanel = async (page: Page) => {
  await page.getByRole("button", { name: "Show technical information" }).click();
  await expect(panel(page)).toBeVisible();
};

const expandOffPage = (page: Page) =>
  panel(page)
    .getByRole("button", { name: /^Off-page elements/ })
    .click();

test.beforeEach(async ({ extension, odoo }) => {
  await odoo.login();
  await extension.setSettings({ showTechnicalList: true });
});

test("shows the record, its fields and its buttons", async ({ page, odoo }) => {
  const recordId = await openFirstRecord(page, odoo, "/odoo/sales");

  await openPanel(page);
  await panel(page)
    .getByRole("button", { name: /^Record\s*\d/ })
    .click();

  await expect(panel(page).getByText("sale.order", { exact: true }).first()).toBeVisible();
  await expect(panel(page).getByText(String(recordId), { exact: true }).first()).toBeVisible();
  await expect(
    panel(page)
      .getByTitle("Click to copy field name")
      .filter({ hasText: /^partner_id$/ }),
  ).toBeVisible();
  await expect(panel(page).getByTitle("Click to copy button name").first()).toBeVisible();

  await panel(page).getByRole("button", { name: "Close panel" }).click();
  await expect(panel(page)).toBeHidden();
});

test("filters the fields by name", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await expect(fieldNames(page).first()).toBeVisible();

  await panel(page)
    .getByRole("combobox", { name: "Search fields and buttons..." })
    .fill("partner_id");

  await expect(fieldName(page, "partner_id")).toBeVisible();
  for (const name of await fieldNames(page).allTextContents()) expect(name).toContain("partner_id");
});

test("keeps the elements that can be invisible, like the readonly filter", async ({
  page,
  odoo,
}) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await expect(fieldName(page, "partner_id")).toBeVisible();

  await panel(page).getByRole("button", { name: "Invisible", exact: true }).click();

  await expect(panel(page).getByRole("button", { name: "Invisible: only" })).toBeVisible();
  await expect(fieldName(page, "partner_id")).toBeHidden();
  await expect(
    panel(page)
      .getByText(/^Invisible\*?$/)
      .first(),
  ).toBeVisible();
  await expect(fieldName(page, "currency_id")).toBeHidden();
});

test("adds the hidden elements to the page elements", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await expect(fieldName(page, "currency_id")).toBeHidden();

  await expandOffPage(page);
  await panel(page)
    .getByRole("switch", { name: /^Not displayed/ })
    .check();

  await expect(fieldName(page, "currency_id")).toBeVisible();
  await expect(fieldName(page, "partner_id")).toBeVisible();
});

test("applies a filter typed in the search", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  const search = panel(page).getByRole("combobox", { name: "Search fields and buttons..." });

  await search.fill("is:invis");
  await expect(panel(page).getByRole("option", { name: /is:invisible/ })).toBeVisible();
  await search.press("Enter");

  await expect(search).toHaveValue("");
  await expect(panel(page).getByRole("button", { name: "Remove is:invisible" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Invisible: only" })).toBeVisible();
  await expect(fieldName(page, "partner_id")).toBeHidden();

  await search.press("Backspace");

  await expect(panel(page).getByRole("button", { name: "Remove is:invisible" })).toBeHidden();
  await expect(fieldName(page, "partner_id")).toBeVisible();
});

test("shows the active filters as tags in the search", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);

  await panel(page).getByRole("button", { name: "Readonly", exact: true }).click();
  await panel(page).getByRole("button", { name: "Readonly: only" }).click();
  const tag = panel(page).getByRole("button", { name: "Remove -is:readonly" });
  await expect(tag).toBeVisible();

  await tag.click();

  await expect(tag).toBeHidden();
  await expect(panel(page).getByRole("button", { name: "Readonly", exact: true })).toBeVisible();
});

test("clears the search text and the filters at once", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  const search = panel(page).getByRole("combobox", { name: "Search fields and buttons..." });
  await panel(page).getByRole("button", { name: "Invisible", exact: true }).click();
  await search.fill("partner");

  await panel(page).getByRole("button", { name: "Clear the search and filters" }).click();

  await expect(search).toHaveValue("");
  await expect(panel(page).getByRole("button", { name: "Remove is:invisible" })).toBeHidden();
  await expect(panel(page).getByRole("button", { name: "Invisible", exact: true })).toBeVisible();
});

test("loads the fields outside the view only when asked", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await expect(fieldName(page, "access_token")).toBeHidden();

  await expandOffPage(page);
  await panel(page)
    .getByRole("switch", { name: /^Outside view/ })
    .check();

  await expect(fieldName(page, "access_token")).toBeVisible();
  await expect(fieldName(page, "partner_id")).toBeVisible();
  await expect(panel(page).getByText("Outside view", { exact: true }).nth(1)).toBeVisible();
});

test("selects a field by clicking it in the form", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);

  await panel(page).getByRole("button", { name: "Select element" }).click();
  await page.locator('.o_form_view .o_field_widget[name="partner_id"]').click();

  await expect(panel(page).getByText("Selected Field")).toBeVisible();
  await expect(panel(page).getByText("partner_id").first()).toBeVisible();
  await expect(page).toHaveURL(/\/odoo\/sales\/\d+/);
});

test("frames the whole field of the hovered card", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await page.locator('.o_notebook_headers [name="other_information"]').click();
  await openPanel(page);
  await panel(page).getByRole("combobox", { name: "Search fields and buttons..." }).fill("user_id");

  await fieldName(page, "user_id").hover();

  const field = page.locator('.o_form_view .o_field_widget[name="user_id"]');
  const frame = page.locator("#x-odoo-technical-list-highlight-overlay > *");
  await expect(field).toHaveClass(/x-odoo-field-highlighted/);
  await expect(async () => {
    // A card crossed by the pointer may have started a scroll to another field.
    await field.scrollIntoViewIfNeeded();
    const [inner, outer] = [await field.boundingBox(), await frame.boundingBox()];
    expect(outer!.x).toBeCloseTo(inner!.x - 3, 0);
    expect(outer!.y).toBeCloseTo(inner!.y - 3, 0);
    expect(outer!.width).toBeCloseTo(inner!.width + 6, 0);
    expect(outer!.height).toBeCloseTo(inner!.height + 6, 0);
  }).toPass({ timeout: 5_000 });

  await panel(page).getByRole("button", { name: "Close panel" }).click();
  await expect(frame).toHaveCount(0);
  await expect(field).not.toHaveClass(/x-odoo-field-highlighted/);
});

test("shows how many records an x2many field holds", async ({ page, odoo }) => {
  const recordId = await openFirstRecord(page, odoo, "/odoo/sales");
  const count = await odoo.call("sale.order.line", "search_count", [[["order_id", "=", recordId]]]);
  const value = panel(page).getByText(`${count} sale.order.line record(s)`, { exact: true });
  await openPanel(page);

  await panel(page)
    .getByRole("combobox", { name: "Search fields and buttons..." })
    .fill("order_line");
  await expect(fieldName(page, "order_line")).toBeVisible();
  await expect(value).toBeVisible();

  await panel(page).getByRole("button", { name: "Select element" }).click();
  await page.locator('.o_field_widget[name="order_line"]').click({ position: { x: 5, y: 5 } });
  await expect(panel(page).getByText("Selected field")).toBeVisible();
  await expect(value).toBeVisible();
});

test("opens a modal only once its data is loaded", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await panel(page)
    .getByRole("button", { name: /^Record\s*\d/ })
    .click();

  const openings = [
    { name: "View", request: "**/ir.ui.view/**" },
    { name: "Access", request: "**/ir.*access/**" },
    { name: "Data", request: "**/sale.order/read*" },
    { name: "Details", request: "**/ir.model.fields/**" },
  ];
  for (const { name, request } of openings) {
    const { promise: released, resolve: release } = Promise.withResolvers<void>();
    await page.route(request, async (route) => {
      await released;
      await route.continue();
    });
    const button = panel(page).getByRole("button", { name, exact: true }).first();
    const openModal = page.locator("dialog[open]");

    await button.click();
    const loading = panel(page).getByRole("button", { name: "Loading..." });
    await expect(loading).toHaveAttribute("aria-busy", "true");
    await expect(openModal).toHaveCount(0);

    release();
    await expect(openModal).toBeVisible();
    await expect(loading).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(openModal).toHaveCount(0);
    await expect(button).toBeFocused();
    await page.unroute(request);
  }
});
