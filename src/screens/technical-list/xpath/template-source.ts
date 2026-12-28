import {
  getReportLayoutKeys,
  getTemplates,
  type TemplateRecord,
} from "@/services/content-script-rpc-service";
import { Logger } from "@/services/logger";

import {
  describeArchs,
  fetchCombinedArch,
  type CombinedArch,
  type DisplayedView,
  type LoadedArch,
} from "./arch-source";
import type { TemplateSurface } from "./template-surface";

export interface PageTemplates {
  root: string;
  /** By key, which is what `t-call` names. */
  byKey: ReadonlyMap<string, LoadedArch>;
  /** Report layouts chosen by the companies: their `t-call` is an expression. */
  layouts: string[];
}

const MAX_TEMPLATES = 150;

export const templateView = (key: string): DisplayedView => ({
  model: key,
  viewType: "qweb",
  viewId: null,
});

export const calledTemplate = (element: Element) =>
  element.getAttribute("t-call") ?? element.getAttribute("t-snippet-call");

export const isDynamicCall = (key: string) => key.includes("{");

const staticCalls = (doc: XMLDocument) =>
  [...doc.querySelectorAll("[t-call], [t-snippet-call]")]
    .map((element) => calledTemplate(element)!)
    .filter((key) => !isDynamicCall(key));

/** The copy of a website shares the key of the generic template, which holds the XML ID. */
export const pickRecord = (records: TemplateRecord[], key: string) => {
  const candidates = records.filter(
    (record) => record.key === key || record.xml_id === key || String(record.id) === key,
  );
  return (
    candidates.find((record) => record.website_id) ??
    candidates.find((record) => record.xml_id === key) ??
    candidates[0]
  );
};

export const loadPageTemplates = async (surface: TemplateSurface): Promise<PageTemplates> => {
  const root = surface.root!;
  const layouts = surface.kind === "report" ? await getReportLayoutKeys() : [];
  const archs = new Map<string, CombinedArch>();
  const fetchArch = async (records: TemplateRecord[], key: string) => {
    const record = pickRecord(records, key);
    if (!record) return null;
    try {
      return await fetchCombinedArch(record.id, surface.websiteId);
    } catch (error) {
      if (key === root) throw error;
      Logger.warn(`Template skipped, its arch could not be read: ${key}`, error);
      return null;
    }
  };
  const seen = new Set([root, ...layouts]);
  let pending = [...seen];
  while (pending.length > 0 && archs.size < MAX_TEMPLATES) {
    const records = await getTemplates(pending, surface.websiteId);
    const fetched = await Promise.all(pending.map((key) => fetchArch(records, key)));
    const called = new Set<string>();
    fetched.forEach((arch, index) => {
      if (!arch) return;
      archs.set(pending[index], arch);
      for (const key of staticCalls(arch.doc)) called.add(key);
    });
    pending = [...called].filter((key) => !seen.has(key));
    for (const key of pending) seen.add(key);
  }
  if (!archs.has(root)) throw new Error(`Template not found: ${root}`);
  const described = await describeArchs([...archs.values()]);
  const byKey = new Map([...archs.keys()].map((key, index) => [key, described[index]]));
  return { root, byKey, layouts: layouts.filter((key) => byKey.has(key)) };
};
