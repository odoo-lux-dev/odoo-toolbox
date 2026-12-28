import { describe, expect, it } from "vitest";

import { readTemplateSurface } from "./template-surface";

const pageOf = (html: string, pathname = "/", iframes: Document[] = []) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  Object.defineProperty(doc, "location", { value: { pathname } });
  Object.defineProperty(doc, "querySelectorAll", {
    value: () => iframes.map((contentDocument) => ({ contentDocument })),
  });
  return doc;
};

const WEBSITE = `<html data-website-id="2" data-view-xmlid="website.homepage"></html>`;
const REPORT = `<html web-base-url="http://localhost"></html>`;

describe("readTemplateSurface", () => {
  it("reads the template of a website page", () => {
    expect(readTemplateSurface(pageOf(WEBSITE))).toMatchObject({
      kind: "website",
      root: "website.homepage",
      websiteId: 2,
    });
  });

  it("tells when Odoo does not name the template", () => {
    expect(readTemplateSurface(pageOf(`<html data-website-id="1"></html>`))?.root).toBeNull();
  });

  it("reads the report in the URL, on an Odoo page only", () => {
    const path = "/report/html/sale.report_saleorder/1";
    expect(readTemplateSurface(pageOf(REPORT, path))).toMatchObject({
      kind: "report",
      root: "sale.report_saleorder",
      websiteId: null,
    });
    expect(readTemplateSurface(pageOf("<html></html>", path))).toBeNull();
  });

  it("looks in the iframes, past the placeholder of the website preview", () => {
    const placeholder = pageOf(WEBSITE, "/website/iframefallback");
    const preview = pageOf(WEBSITE, "/contactus");
    const surface = readTemplateSurface(pageOf("<html></html>", "/odoo", [placeholder, preview]));
    expect(surface?.doc).toBe(preview);
  });
});
