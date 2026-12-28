import {
  getBrandedCombinedArch,
  getDefaultViewId,
  getProcessedArch,
  getViewSummaries,
  type ViewSummary,
} from "@/services/content-script-rpc-service";
import { Logger } from "@/services/logger";

import { readBranding } from "./arch-branding";

export interface DisplayedView {
  /** The key of the template when `viewType` is "qweb". */
  model: string;
  viewType: string;
  viewId: number | null;
}

export interface LoadedArch {
  doc: XMLDocument;
  /** False when the user cannot read `ir.ui.view`: the arch comes from `get_views`. */
  combined: boolean;
  view: ViewSummary | null;
  ownerOf: (element: Element) => ViewSummary | null;
  ownerPathOf: (element: Element) => string | null;
}

const parseArch = (arch: string): XMLDocument => {
  const doc = new DOMParser().parseFromString(arch, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("Invalid arch");
  return doc;
};

export interface CombinedArch {
  viewId: number;
  doc: XMLDocument;
  branding: ReturnType<typeof readBranding>;
}

export const fetchCombinedArch = async (
  viewId: number,
  websiteId: number | null = null,
): Promise<CombinedArch> => {
  const doc = parseArch(await getBrandedCombinedArch(viewId, websiteId));
  return { viewId, doc, branding: readBranding(doc) };
};

/** Takes all the archs of a page at once, to read the views they come from in one request. */
export const describeArchs = async (archs: CombinedArch[]): Promise<LoadedArch[]> => {
  const viewIds = new Set(archs.flatMap(({ viewId, branding }) => [viewId, ...branding.viewIds]));
  const summaries = await getViewSummaries([...viewIds]);
  const byId = new Map(summaries.map((summary) => [summary.id, summary]));
  return archs.map(({ viewId, doc, branding }) => ({
    doc,
    combined: true,
    view: byId.get(viewId) ?? null,
    ownerOf: (element) => byId.get(branding.ownerIdOf(element) ?? -1) ?? null,
    ownerPathOf: branding.ownerPathOf,
  }));
};

export const loadArch = async (displayed: DisplayedView): Promise<LoadedArch> => {
  try {
    const viewId =
      displayed.viewId ?? (await getDefaultViewId(displayed.model, displayed.viewType));
    if (viewId) return (await describeArchs([await fetchCombinedArch(viewId)]))[0];
  } catch (error) {
    Logger.debug("Combined arch unavailable, falling back to get_views:", error);
  }
  return {
    doc: parseArch(await getProcessedArch(displayed.model, displayed.viewId, displayed.viewType)),
    combined: false,
    view: null,
    ownerOf: () => null,
    ownerPathOf: () => null,
  };
};
