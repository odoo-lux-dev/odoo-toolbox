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

const loadCombined = async (viewId: number): Promise<LoadedArch> => {
  const doc = parseArch(await getBrandedCombinedArch(viewId));
  const branding = readBranding(doc);
  const summaries = await getViewSummaries([...new Set([viewId, ...branding.viewIds])]);
  const byId = new Map(summaries.map((summary) => [summary.id, summary]));
  return {
    doc,
    combined: true,
    view: byId.get(viewId) ?? null,
    ownerOf: (element) => byId.get(branding.ownerIdOf(element) ?? -1) ?? null,
    ownerPathOf: branding.ownerPathOf,
  };
};

export const loadArch = async (displayed: DisplayedView): Promise<LoadedArch> => {
  try {
    const viewId =
      displayed.viewId ?? (await getDefaultViewId(displayed.model, displayed.viewType));
    if (viewId) return await loadCombined(viewId);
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
