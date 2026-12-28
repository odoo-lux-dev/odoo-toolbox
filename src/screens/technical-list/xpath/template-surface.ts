export interface TemplateSurface {
  kind: "website" | "report";
  doc: Document;
  /** Null when Odoo does not tell: it only names the template to website editors. */
  root: string | null;
  websiteId: number | null;
}

const REPORT_PATH = /\/report\/html\/([^/?#]+)/;

/** What the website preview shows while the real page loads, in an iframe of its own. */
const PREVIEW_PLACEHOLDER = "/website/iframefallback";

const readSurface = (doc: Document): TemplateSurface | null => {
  if (doc.location?.pathname === PREVIEW_PLACEHOLDER) return null;
  const html = doc.documentElement;
  const websiteId = Number(html.getAttribute("data-website-id")) || null;
  if (websiteId) {
    const root = html.getAttribute("data-view-xmlid") || html.getAttribute("data-viewid");
    return { kind: "website", doc, root, websiteId };
  }
  const report = doc.location?.pathname.match(REPORT_PATH);
  return report && html.hasAttribute("web-base-url")
    ? { kind: "report", doc, root: decodeURIComponent(report[1]), websiteId: null }
    : null;
};

export const readTemplateSurface = (doc: Document = document): TemplateSurface | null => {
  const own = readSurface(doc);
  if (own) return own;
  for (const iframe of doc.querySelectorAll("iframe")) {
    // Null for a cross-origin iframe.
    const surface = iframe.contentDocument && readSurface(iframe.contentDocument);
    if (surface) return surface;
  }
  return null;
};
