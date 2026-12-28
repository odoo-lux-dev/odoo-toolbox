import type { FrameLocator, Page } from "@playwright/test";

import { expect, openFirstRecord, type OdooInstance, test } from "../fixtures";

const panel = (page: Page) => page.getByRole("dialog", { name: "Technical List" });
const xpathInput = (page: Page) =>
  panel(page).getByRole("textbox", { name: "XPath expression or inheritance spec" });
const templateSelect = (page: Page) =>
  panel(page).getByRole("combobox", { name: "Template to test" });

const openXPathTab = async (page: Page) => {
  await page.getByRole("button", { name: "Show technical information" }).click();
  await panel(page).getByRole("tab", { name: "XPath" }).click();
  await expect(templateSelect(page)).toBeVisible();
};

const pick = async (page: Page, content: Page | FrameLocator, selector: string) => {
  await panel(page).getByRole("button", { name: "Select element" }).click();
  await content.locator(selector).first().hover();
  await expect(page.locator("[data-x-odoo-highlight]:visible")).toHaveCount(1);
  await content.locator(selector).first().click();
};

const reportUrl = async (odoo: OdooInstance) => {
  const [id] = await odoo.call<number[]>("sale.order", "search", [[["order_line", "!=", false]]], {
    limit: 1,
  });
  return odoo.url(`/report/html/sale.report_saleorder/${id}`);
};

test.beforeEach(async ({ extension, odoo }) => {
  await odoo.login();
  await extension.setSettings({ showTechnicalList: true });
});

test("generates the xpath of an element of an HTML report", async ({ page, odoo }) => {
  await page.goto(await reportUrl(odoo));
  await openXPathTab(page);
  await expect(templateSelect(page)).toHaveValue("sale.report_saleorder");

  await pick(page, page, "th[name=th_description]");

  await expect(templateSelect(page)).toHaveValue("sale.report_saleorder_document");
  await expect(xpathInput(page)).toHaveValue("//th[@name='th_description']");
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();

  await panel(page).getByRole("button", { name: "Copy as" }).click();
  await panel(page).getByRole("button", { name: "after: Whole view" }).click();
  await templateSelect(page).selectOption("web.external_layout");
  await xpathInput(page).fill("");
  await xpathInput(page).press("ControlOrMeta+V");
  await expect(xpathInput(page)).toHaveValue(
    /^<template id="report_saleorder_document_inherit" inherit_id="sale.report_saleorder_document">/,
  );
  await expect(templateSelect(page)).toHaveValue("sale.report_saleorder_document");
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();
});

test("finds the template of a typed expression", async ({ page, odoo }) => {
  await page.goto(await reportUrl(odoo));
  await openXPathTab(page);

  await xpathInput(page).fill("//th[@name='th_description']");
  await expect(templateSelect(page)).toHaveValue("sale.report_saleorder_document");
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();

  await templateSelect(page).selectOption("sale.report_saleorder");
  await expect(panel(page).getByText("Not found")).toBeVisible();
  await expect(templateSelect(page)).toHaveValue("sale.report_saleorder");
  await panel(page).getByRole("button", { name: "1 other matching view(s)" }).click();
  await panel(page).getByRole("button", { name: "sale.report_saleorder_document" }).click();
  await expect(panel(page).getByText("1 match(es)")).toBeVisible();
});

test("picks in a report shown by the web client", async ({ page, odoo }) => {
  const id = await openFirstRecord(page, odoo, "/odoo/sales");
  await page.evaluate(
    (orderId) =>
      (window as any).odoo.__WOWL_DEBUG__.root.actionService.doAction({
        type: "ir.actions.report",
        report_type: "qweb-html",
        report_name: "sale.report_saleorder",
        report_file: "sale.report_saleorder",
        context: { active_ids: [orderId] },
      }),
    id,
  );
  const report = page.frameLocator("iframe");
  await expect(report.locator("th[name=th_description]")).toBeVisible();
  await openXPathTab(page);

  await pick(page, report, "th[name=th_description]");

  await expect(xpathInput(page)).toHaveValue("//th[@name='th_description']");
});

test.describe("website", () => {
  test.skip(!process.env.E2E_ODOO_WEBSITE, "needs E2E_ODOO_WEBSITE=1");

  test("tells the layout from the page", async ({ page, odoo }) => {
    await page.goto(odoo.url("/contactus"));
    await openXPathTab(page);
    await expect(templateSelect(page)).toHaveValue("website.contactus");

    await pick(page, page, "#wrap h1");
    await expect(templateSelect(page)).toHaveValue("website.contactus");
    await expect(xpathInput(page)).toHaveValue(/^\/\/h1/);

    await pick(page, page, "footer h5");
    await expect(templateSelect(page)).toHaveValue("website.layout");
  });

  test("finds the template of a typed expression, then comes back", async ({ page, odoo }) => {
    await page.goto(odoo.url("/contactus"));
    await openXPathTab(page);

    await xpathInput(page).pressSequentially("//footer");
    await expect(templateSelect(page)).toHaveValue("website.layout");
    await expect(panel(page).getByText("1 match(es)")).toBeVisible();

    await xpathInput(page).fill("");
    await expect(templateSelect(page)).toHaveValue("website.contactus");

    await xpathInput(page).fill("//footer/div[@id='foter']");
    await expect(templateSelect(page)).toHaveValue("website.layout");
    await panel(page).getByRole("button", { name: "[@id='footer']" }).click();
    await expect(panel(page).getByText("1 match(es)")).toBeVisible();
  });

  test("picks in the preview of the website app", async ({ page, odoo }) => {
    await page.goto(odoo.url("/odoo/action-website.website_preview?path=/contactus"));
    const website = page.frameLocator("iframe:not(.o_ignore_in_tour)");
    await expect(website.locator("#wrap h1")).toBeVisible();
    await openXPathTab(page);

    await pick(page, website, "#wrap h1");

    await expect(templateSelect(page)).toHaveValue("website.contactus");
    await expect(website.locator("[class*=x-odoo-]")).toHaveCount(0);
  });
});
