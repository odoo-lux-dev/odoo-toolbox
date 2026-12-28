import { createOdooRpc } from "@/services/create-odoo-rpc";
import { buildActWindowAction } from "@/services/odoo-action";
import { executeOdooAction } from "@/services/owl-runtime";

type Many2one = [number, string] | false;
export type Domain = unknown[];

export interface ViewRecord {
  id: number;
  name: string;
  xml_id: string | false;
  key: string | false;
  priority: number;
  arch_db: string;
}

interface CrudFlags {
  perm_create: boolean;
  perm_read: boolean;
  perm_write: boolean;
  perm_unlink: boolean;
}

export interface ModelAccessRight extends CrudFlags {
  id: number;
  name: string;
  group_id: Many2one;
}

export interface ModelRecordRule extends CrudFlags {
  id: number;
  name: string;
  domain_force: string | false;
  groups: number[];
}

export interface IrAccess {
  id: number;
  name: string;
  group_id: Many2one;
  for_create: boolean;
  for_read: boolean;
  for_write: boolean;
  for_unlink: boolean;
  domain: string | false;
}

export interface FieldDetails {
  id: number;
  name: string;
  field_description: string;
  ttype: string;
  relation: string | false;
  relation_field: string | false;
  required: boolean;
  readonly: boolean;
  store: boolean;
  compute: string | false;
  depends: string | false;
  copied: boolean;
  help: string | false;
  size: string | false;
  translate: boolean;
  index: boolean;
  domain: string | false;
  groups: number[];
  on_delete: string | false;
  related: string | false;
  modules: string | false;
}

const pageContextRpc = createOdooRpc({
  getOrigin: async () => "",
});

const call = <T>(
  model: string,
  method: string,
  args: unknown[],
  kwargs: Record<string, unknown> = {},
): Promise<T> => pageContextRpc.executeRpc({ model, method, args, kwargs }) as Promise<T>;

const searchRead = <T>(
  model: string,
  domain: Domain,
  fields: string[],
  kwargs: Record<string, unknown> = {},
) => call<T[]>(model, "search_read", [domain, fields], kwargs);

const ofModel = (model: string): Domain => [["model_id.model", "=", model]];

export const searchIds = async (model: string, domain: Domain): Promise<number[]> =>
  (await searchRead<{ id: number }>(model, domain, ["id"])).map((record) => record.id);

export interface ModelField {
  type: string;
  string?: string;
  readonly?: boolean;
  required?: boolean;
  related?: string | false;
  store?: boolean;
  relation?: string | false;
  selection?: Array<[string, string]> | false;
}

const MODEL_FIELD_ATTRIBUTES = [
  "type",
  "string",
  "readonly",
  "required",
  "related",
  "store",
  "relation",
  "selection",
];

export const getModelFields = (model: string) =>
  call<Record<string, ModelField>>(model, "fields_get", [], {
    attributes: MODEL_FIELD_ATTRIBUTES,
  });

export const readFieldValues = async (
  model: string,
  id: number,
  fields: string[],
): Promise<Record<string, unknown>> =>
  (await call<Record<string, unknown>[]>(model, "read", [[id], fields]))[0] ?? {};

export const readRecord = async (
  model: string,
  id: number,
): Promise<Record<string, unknown> | null> =>
  (await call<Record<string, unknown>[]>(model, "read", [[id]]))[0] ?? null;

/** Opens the records (by ids or domain) in an Odoo dialog. */
export const openRecords = async (
  model: string,
  records: { ids: number[] } | { domain: Domain },
  title: string,
): Promise<void> => {
  const action = buildActWindowAction({
    model,
    recordIds: "ids" in records ? records.ids : undefined,
    domain: "domain" in records ? records.domain : undefined,
    asPopup: true,
    title,
  });
  await executeOdooAction(window.odoo, { action });
};

export const getModelAccessRights = (model: string) =>
  searchRead<ModelAccessRight>("ir.model.access", ofModel(model), [
    "name",
    "group_id",
    "perm_read",
    "perm_write",
    "perm_create",
    "perm_unlink",
  ]);

export const getModelRecordRules = (model: string) =>
  searchRead<ModelRecordRule>("ir.rule", ofModel(model), [
    "name",
    "groups",
    "domain_force",
    "perm_read",
    "perm_write",
    "perm_create",
    "perm_unlink",
  ]);

export const getIrAccess = (model: string) =>
  searchRead<IrAccess>("ir.access", ofModel(model), [
    "name",
    "group_id",
    "for_read",
    "for_write",
    "for_create",
    "for_unlink",
    "domain",
  ]);

export const getGroupNames = async (groupIds: number[]): Promise<Record<number, string>> => {
  if (groupIds.length === 0) return {};
  const groups = await searchRead<{ id: number; display_name: string }>(
    "res.groups",
    [["id", "in", groupIds]],
    ["display_name"],
  );
  return Object.fromEntries(groups.map((group) => [group.id, group.display_name]));
};

export const getFieldDetails = async (
  model: string,
  fieldName: string,
): Promise<FieldDetails | null> => {
  const [details] = await searchRead<FieldDetails>(
    "ir.model.fields",
    [
      ["model", "=", model],
      ["name", "=", fieldName],
    ],
    [
      "id",
      "name",
      "field_description",
      "ttype",
      "relation",
      "relation_field",
      "required",
      "readonly",
      "store",
      "compute",
      "depends",
      "copied",
      "help",
      "size",
      "translate",
      "index",
      "domain",
      "groups",
      "on_delete",
      "related",
      "modules",
    ],
    { limit: 1 },
  );
  return details ?? null;
};

const VIEW_FIELDS = ["name", "xml_id", "key", "priority", "arch_db"];

export const getBaseView = async (model: string, viewType: string): Promise<ViewRecord | null> => {
  const [view] = await searchRead<ViewRecord>(
    "ir.ui.view",
    [
      ["model", "=", model],
      ["type", "=", viewType],
      ["inherit_id", "=", false],
    ],
    VIEW_FIELDS,
    { limit: 1, order: "priority" },
  );
  return view ?? null;
};

export const getInheritedViews = (parentViewId: number) =>
  searchRead<ViewRecord>("ir.ui.view", [["inherit_id", "=", parentViewId]], VIEW_FIELDS, {
    order: "priority",
  });

export interface ViewSummary {
  id: number;
  name: string;
  xml_id: string | false;
  inherit_id: Many2one;
}

export const getDefaultViewId = async (model: string, viewType: string) => {
  const [view] = await searchRead<{ id: number }>(
    "ir.ui.view",
    [
      ["model", "=", model],
      ["type", "=", viewType],
      ["mode", "=", "primary"],
    ],
    ["id"],
    { limit: 1 },
  );
  return view?.id ?? null;
};

export const getBrandedCombinedArch = (viewId: number, websiteId: number | null = null) =>
  call<string>("ir.ui.view", "get_combined_arch", [[viewId]], {
    // Without the website, Odoo ignores the views that belong to it.
    context: { inherit_branding: true, ...(websiteId ? { website_id: websiteId } : {}) },
  });

export const getViewSummaries = (ids: number[]) =>
  searchRead<ViewSummary>("ir.ui.view", [["id", "in", ids]], ["name", "xml_id", "inherit_id"]);

export interface TemplateRecord {
  id: number;
  key: string | false;
  xml_id: string | false;
  website_id?: Many2one;
}

/** `keys` also takes view ids, as strings. The model has no `website_id` without `website`. */
export const getTemplates = (keys: string[], websiteId: number | null) => {
  const ids = keys.filter((key) => /^\d+$/.test(key)).map(Number);
  const byKey: Domain = ["|", ["key", "in", keys], ["id", "in", ids]];
  return websiteId
    ? searchRead<TemplateRecord>(
        "ir.ui.view",
        [["website_id", "in", [false, websiteId]], ...byKey],
        ["key", "xml_id", "website_id"],
      )
    : searchRead<TemplateRecord>("ir.ui.view", byKey, ["key", "xml_id"]);
};

export const getReportLayoutKeys = async (): Promise<string[]> => {
  const companies = await searchRead<{ external_report_layout_id: Many2one }>(
    "res.company",
    [["external_report_layout_id", "!=", false]],
    ["external_report_layout_id"],
  );
  const ids = companies.map(({ external_report_layout_id: layout }) => String(layout && layout[0]));
  const records = ids.length > 0 ? await getTemplates(ids, null) : [];
  return records.map((record) => record.key).filter((key) => key !== false);
};

/** Arch as the web client receives it: readable by any user, but already processed. */
export const getProcessedArch = async (
  model: string,
  viewId: number | null,
  viewType: string,
): Promise<string> => {
  const result = await call<{ views: Record<string, { arch: string }> }>(model, "get_views", [], {
    views: [[viewId ?? false, viewType]],
  });
  return result.views[viewType].arch;
};

export const getViewArch = async (viewId: number): Promise<string> => {
  const [view] = await searchRead<{ arch: string }>("ir.ui.view", [["id", "=", viewId]], ["arch"]);
  return view?.arch ?? "";
};

export const getRelation = async (model: string, fieldName: string): Promise<string | null> => {
  const fields = await call<Record<string, { relation?: string }>>(
    model,
    "fields_get",
    [[fieldName]],
    { attributes: ["relation"] },
  );
  return fields[fieldName]?.relation ?? null;
};
