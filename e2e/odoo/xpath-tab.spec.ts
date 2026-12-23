import type { Locator, Page } from "@playwright/test";

import { expect, openFirstRecord, test } from "../fixtures";

const panel = (page: Page) => page.getByRole("dialog", { name: "Technical List" });
const xpathInput = (page: Page) =>
  panel(page).getByRole("textbox", { name: "XPath expression or inheritance spec" });

const card = (page: Page, name: string) =>
  panel(page)
    .locator("div.rounded-box")
    .filter({
      has: page.getByTitle("Click to copy field name").filter({ hasText: new RegExp(`^${name}$`) }),
    });
const cardAction = (page: Page, name: string, action: string) =>
  card(page, name).getByRole("button", { name: action, exact: true });

const openPanel = async (page: Page) => {
  await page.getByRole("button", { name: "Show technical information" }).click();
  await expect(panel(page)).toBeVisible();
};

const openXPathTab = async (page: Page) => {
  await openPanel(page);
  await panel(page).getByRole("tab", { name: "XPath" }).click();
};

const showHiddenElements = async (page: Page) => {
  await panel(page)
    .getByRole("button", { name: /^Off-page elements/ })
    .click();
  await panel(page)
    .getByRole("switch", { name: /^Not displayed/ })
    .check();
};

const trackViewReads = (page: Page) => {
  const reads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/ir.ui.view/")) reads.push(request.url());
  });
  return reads;
};

const highlightedLines = (dialog: Locator) => dialog.locator("[data-line].bg-accent-soft");

test.beforeEach(async ({ extension, odoo }) => {
  await odoo.login();
  await extension.setSettings({ showTechnicalList: true });
});

test("generates the xpath of a card and copies it with a position", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);

  await cardAction(page, "partner_id", "XPath").click();

  await expect(xpathInput(page)).toHaveValue("//field[@name='partner_id']");
  await expect(
    panel(page).getByText("Added by sale.view_order_form", { exact: true }),
  ).toBeVisible();

  const copyAs = panel(page).getByRole("button", { name: "Copy as" });
  const pasteInInput = async () => {
    await xpathInput(page).fill("");
    await xpathInput(page).press("ControlOrMeta+V");
  };

  await copyAs.click();
  await panel(page).getByRole("button", { name: "before: XPath" }).click();
  await expect(copyAs).toHaveAttribute("aria-expanded", "false");
  await expect(copyAs).toBeFocused();
  await pasteInInput();
  await expect(xpathInput(page)).toHaveValue(
    `<xpath expr="//field[@name='partner_id']" position="before">\n\n</xpath>`,
  );
  await expect(copyAs).toBeHidden();

  await xpathInput(page).fill("//field[@name='partner_id']");
  await copyAs.click();
  await page.keyboard.press("Escape");
  await expect(copyAs).toHaveAttribute("aria-expanded", "false");
  await expect(panel(page)).toBeVisible();

  await copyAs.click();
  await panel(page).getByRole("button", { name: "replace: Whole view" }).click();
  await pasteInInput();
  await expect(xpathInput(page)).toHaveValue(
    /ref="sale\.view_order_form"[^]*<xpath expr="\/\/field\[@name='partner_id'\]" position="replace">/,
  );
});

test("shows the step that fails and applies a suggestion", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);

  await xpathInput(page).fill("//page/field[@name='order_lin']");
  await expect(panel(page).getByText("Not found", { exact: true })).toBeVisible();
  await expect(
    panel(page).getByRole("row", { name: "[@name='order_lin'] 0", exact: true }),
  ).toBeVisible();
  await expect(panel(page).getByText('<field name="order_line">', { exact: true })).toBeVisible();
  await panel(page).getByRole("button", { name: "[@name='order_line']" }).click();

  await expect(xpathInput(page)).toHaveValue("//page/field[@name='order_line']");
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();

  const steps = panel(page).getByRole("table", { name: "How the expression narrows down" });
  await expect(steps).toBeHidden();
  await panel(page).getByRole("button", { name: "How the expression narrows down" }).click();
  await expect(
    steps.getByRole("row", { name: "[@name='order_line'] 1", exact: true }),
  ).toBeVisible();
});

test("targets a parent of the match, then the match again", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);
  await xpathInput(page).fill("//field[@name='partner_id']");
  const parent = panel(page).getByRole("button", { name: '<group name="partner_details">' });
  const field = panel(page).getByRole("button", { name: '<field name="partner_id">' });

  await parent.click();
  await expect(xpathInput(page)).toHaveValue("//group[@name='partner_details']");
  await expect(parent).toHaveAttribute("aria-current", "true");

  await field.click();
  await expect(xpathInput(page)).toHaveValue("//field[@name='partner_id']");

  await xpathInput(page).fill(
    `<xpath expr="//field[@name='partner_id']" position="after"><field name="ref"/></xpath>`,
  );
  await parent.click();
  await expect(xpathInput(page)).toHaveValue(
    `<xpath expr="//group[@name='partner_details']" position="after"><field name="ref"/></xpath>`,
  );
});

test("folds each spec of an inherited view", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);
  await xpathInput(page).fill(`<data>
    <xpath expr="//sheet//field[@name='name']" position="inside"/>
    <field name="partner_id" position="after"/>
    <xpath expr="//page[@name='order_lin']" position="inside"/>
  </data>`);
  const header = (expr: string) => panel(page).getByRole("button", { name: expr });
  const first = header("//sheet//field[@name='name']");
  const second = header("//field[@name='partner_id']");

  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(second).toHaveAttribute("aria-expanded", "false");
  await expect(header("//page[@name='order_lin']")).toHaveAttribute("aria-expanded", "true");

  await first.click();
  const inLineList = panel(page)
    .getByText(/order_line › /)
    .first();
  await expect(inLineList).toBeHidden();
  await panel(page)
    .getByRole("button", { name: /other match\(es\), ignored by Odoo$/ })
    .click();
  await expect(inLineList).toBeVisible();

  await second.click();
  await expect(
    panel(page).getByRole("button", { name: '<field name="partner_id">' }),
  ).toBeVisible();

  await panel(page).getByRole("button", { name: "[@name='order_lines']" }).click();
  await expect(xpathInput(page)).toHaveValue(`<data>
    <xpath expr="//sheet//field[@name='name']" position="inside"/>
    <field name="partner_id" position="after"/>
    <xpath expr="//page[@name='order_lines']" position="inside"/>
  </data>`);
  await expect(header("//page[@name='order_lines']")).toHaveAttribute("aria-expanded", "true");
});

test("opens the closed notebook tab that holds the match", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);
  await xpathInput(page).fill("//page[@name='other_information']//field[@name='user_id']");
  const tab = page.locator(".o_notebook_headers [name='other_information']");
  const openTab = panel(page).getByRole("button", { name: "Open “Other Info” tab" });
  await expect(openTab).toHaveAttribute("title", "This element is in another tab: Other Info");

  await openTab.hover();
  await expect(tab).toHaveClass(/x-odoo-field-highlighted/);

  await openTab.click();
  await expect(page.locator(".o_form_view .o_field_widget[name='user_id']")).toHaveClass(
    /x-odoo-field-highlighted/,
  );
  await expect(tab).not.toHaveClass(/x-odoo-field-highlighted/);
  await expect(openTab).toBeHidden();
});

test("shows a column that groups several fields", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  const cells = page.locator(".o_field_cell[name='product_and_description']");
  await expect(page.locator(".o_field_x2many .o_data_row").first()).toBeVisible();
  test.skip((await cells.count()) === 0, "This Odoo version has no grouped columns");
  await openPanel(page);
  const column = panel(page)
    .locator("div.rounded-box")
    .filter({ has: page.getByText("product_and_description", { exact: true }) });

  await expect(column.getByText("Fields in this column")).toBeVisible();
  await expect(column.getByText("sale.order.line", { exact: true }).first()).toBeVisible();

  const groupedField = cells.locator("[data-field-name]").first();
  const name = await groupedField.getAttribute("data-field-name");
  await column.getByText(name!, { exact: true }).hover();
  await expect(groupedField).toHaveClass(/x-odoo-field-highlighted/);

  await column.getByRole("button", { name: "XPath", exact: true }).last().click();
  await expect(xpathInput(page)).toHaveValue(/column\[@name='product_and_description'\]$/);
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();
});

test("picks a cell of the order lines", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);

  await panel(page).getByRole("button", { name: "Select element" }).click();
  await page.locator(".o_field_x2many .o_data_row .o_data_cell[name^='product']").first().click();

  await expect(xpathInput(page)).toHaveValue(
    /\/\/field\[@name='(product_(template_)?id|label)'\]$/,
  );
  await expect(panel(page).getByText(/^\d+ match\(es\)$/)).toBeVisible();
});

test("explains invalid XML without the browser's error page", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openXPathTab(page);

  await xpathInput(page).fill('<data>\n  <xpath expr="//sheet">\n</data>');
  await expect(
    panel(page).getByText("Invalid XML, line 2: <xpath> is not closed", { exact: true }),
  ).toBeVisible();

  await xpathInput(page).fill('<field name="a" position="after"/>\n</data>');
  await expect(
    panel(page).getByText("Invalid XML, line 2: </data> closes nothing", { exact: true }),
  ).toBeVisible();

  await xpathInput(page).fill('<field name="a>');
  await expect(panel(page).getByText(/^Invalid XML, line 1: /)).toBeVisible();
  await expect(panel(page).getByText(/This page contains|x-root/)).toHaveCount(0);
});

test("waits for a click before it reads another view", async ({ page, odoo }) => {
  const reads = trackViewReads(page);
  await page.goto(odoo.url("/odoo/sales"));
  await expect(page.locator(".o_list_view .o_data_row").first()).toBeVisible();
  await openXPathTab(page);
  await expect(xpathInput(page)).toBeVisible();
  const readsOfTheList = reads.length;
  expect(readsOfTheList).toBeGreaterThan(0);

  await page.locator(".o_data_row td.o_data_cell").first().click();
  await expect(page.locator(".o_form_view")).toBeVisible();
  const loadButton = panel(page).getByRole("button", { name: "Load the arch" });
  await expect(loadButton).toBeVisible();
  expect(reads).toHaveLength(readsOfTheList);

  await loadButton.click();
  await expect(panel(page).getByText("sale.view_order_form", { exact: true })).toBeVisible();
  expect(reads.length).toBeGreaterThan(readsOfTheList);
});

test("shows the view that adds a field", async ({ page, odoo }) => {
  await openFirstRecord(page, odoo, "/odoo/sales");
  await openPanel(page);
  await showHiddenElements(page);

  await cardAction(page, "quotation_document_ids", "View").click();

  const dialog = page.getByRole("dialog", { name: "Views that add quotation_document_ids" });
  await expect(highlightedLines(dialog).first()).toContainText('name="quotation_document_ids"');
  await expect(highlightedLines(dialog).first()).toBeInViewport();
  await expect(
    dialog
      .getByText("sale_pdf_quote_builder.sale_order_form_inherit_sale_pdf_quote_builder", {
        exact: true,
      })
      .first(),
  ).toBeInViewport();

  await dialog.getByRole("button", { name: "Close" }).click();
  await cardAction(page, "currency_id", "View").click();
  const hiddenField = page.getByRole("dialog", { name: "Views that add currency_id" });
  await expect(
    hiddenField.getByText("sale.view_order_form", { exact: true }).first(),
  ).toBeVisible();
});
