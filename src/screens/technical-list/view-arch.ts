import type { ModelField } from "@/services/content-script-rpc-service";

import type { ButtonInfo, FieldInfo, HiddenElements } from "./types";
import { canApply, previewValue, shortType } from "./view-scanner";

export type ExpressionScope = "record" | "column";

export interface ViewArch {
  xmlDoc: Element;
  resModel: string;
  fields: Record<string, ModelField>;
  isTrue: (expression: string, scope: ExpressionScope) => boolean;
  values: Record<string, unknown>;
  recordId?: number;
}

export interface RenderedElements {
  fieldNames: ReadonlySet<string>;
  /** `type:name` of each button. */
  buttonKeys: ReadonlySet<string>;
}

/** Nodes under another field belong to its x2many subview, not to this view. */
const SUBVIEW_TAGS = new Set(["field", "groupby"]);

const isInSubview = (node: Element, root: Element) => {
  for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
    if (SUBVIEW_TAGS.has(el.localName)) return true;
  }
  return false;
};

/** Containers (group, page...) count; the first expression is the one shown on the card. */
const invisibleExpressions = (node: Element, root: Element) => {
  const expressions: { expression: string; scope: ExpressionScope }[] = [];
  const column = node.getAttribute("column_invisible");
  if (canApply(column)) expressions.push({ expression: column!, scope: "column" });
  for (let el: Element | null = node; el; el = el.parentElement) {
    const invisible = el.getAttribute("invisible");
    if (canApply(invisible)) expressions.push({ expression: invisible!, scope: "record" });
    if (el === root) break;
  }
  return expressions;
};

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

export const formatFieldValue = (value: unknown, type: string): string => {
  if (type === "boolean") return String(!!value);
  if (value === null || value === undefined || value === false) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const [id, name] = value;
    return value.length === 2 && typeof id === "number" && typeof name === "string"
      ? name
      : JSON.stringify(value);
  }
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    if (typeof object.display_name === "string") return object.display_name;
    const ids = object.currentIds ?? object.resIds;
    if (Array.isArray(ids)) return JSON.stringify(ids);
    if (typeof object.toISO === "function") return String(object.toISO());
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const X2MANY_TYPES = new Set(["one2many", "many2many"]);

export const readX2many = (
  { fields, values }: Pick<ViewArch, "fields" | "values">,
  name: string,
): { count: number; relation: string } | null => {
  const relation = fields[name]?.relation;
  if (!relation || !X2MANY_TYPES.has(fields[name]?.type ?? "")) return null;
  const list = values[name] as { currentIds?: unknown; resIds?: unknown } | null | undefined;
  const ids = list?.currentIds ?? list?.resIds;
  return Array.isArray(ids) ? { count: ids.length, relation } : null;
};

const fieldModifier = (
  node: Element,
  field: ModelField | undefined,
  attr: "readonly" | "required",
) => node.getAttribute(attr) ?? (field?.[attr] ? "True" : null);

const readHiddenField = (node: Element, invisible: string, arch: ViewArch): FieldInfo => {
  const name = node.getAttribute("name")!;
  const field = arch.fields[name];
  const type = field?.type ?? "";
  const label = node.getAttribute("string") ?? field?.string ?? "";
  const readonly = fieldModifier(node, field, "readonly");
  const required = fieldModifier(node, field, "required");
  return {
    name,
    type: shortType(type),
    label,
    value: previewValue(formatFieldValue(arch.values[name], type)),
    canBeRequired: canApply(required),
    canBeReadonly: canApply(readonly),
    canBeInvisible: true,
    invisibleCondition: invisible,
    hiddenReason: "invisible",
    debugInfo: {
      name,
      label,
      type,
      widget: node.getAttribute("widget"),
      context: node.getAttribute("context"),
      domain: null,
      invisible,
      column_invisible: node.getAttribute("column_invisible"),
      readonly,
      required,
      changeDefault: false,
      relation: field?.relation || null,
      related: field?.related || null,
      store: field?.store ?? null,
      selection: field?.selection || null,
      resModel: arch.resModel,
    },
  };
};

const readHiddenButton = (node: Element, invisible: string): ButtonInfo => {
  const name = node.getAttribute("name")!;
  const type = node.getAttribute("type") as ButtonInfo["type"];
  const label = node.getAttribute("string") ?? "";
  return {
    name,
    type,
    label,
    canBeInvisible: true,
    invisibleCondition: invisible,
    hiddenReason: "invisible",
    debugInfo: {
      name,
      type,
      string: label,
      invisible,
      context: node.getAttribute("context") ?? undefined,
      confirm: node.getAttribute("confirm") ?? undefined,
      help: node.getAttribute("help") ?? undefined,
      icon: node.getAttribute("icon") ?? undefined,
    },
  };
};

export const readHiddenElements = (arch: ViewArch, rendered: RenderedElements): HiddenElements => {
  const results = new Map<string, boolean>();
  const isTrue = (expression: string, scope: ExpressionScope) => {
    const key = `${scope}:${expression}`;
    if (!results.has(key)) results.set(key, arch.isTrue(expression, scope));
    return results.get(key)!;
  };
  const hidingExpression = (node: Element): string | null =>
    invisibleExpressions(node, arch.xmlDoc).find(({ expression, scope }) =>
      isTrue(expression, scope),
    )?.expression ?? null;

  const fields = new Map<string, FieldInfo>();
  const buttons = new Map<string, ButtonInfo>();
  const viewFieldNames = new Set<string>();
  const conditions = { fields: new Map<string, string>(), buttons: new Map<string, string>() };
  for (const node of arch.xmlDoc.querySelectorAll("field, button")) {
    const name = node.getAttribute("name");
    if (!name || isInSubview(node, arch.xmlDoc)) continue;
    const condition = invisibleExpressions(node, arch.xmlDoc)[0]?.expression;
    if (node.localName === "field") {
      viewFieldNames.add(name);
      if (condition && !conditions.fields.has(name)) conditions.fields.set(name, condition);
      if (rendered.fieldNames.has(name) || fields.has(name)) continue;
      const invisible = hidingExpression(node);
      if (invisible) fields.set(name, readHiddenField(node, invisible, arch));
      continue;
    }
    const type = node.getAttribute("type");
    if (type !== "object" && type !== "action") continue;
    const key = `${type}:${name}`;
    if (condition && !conditions.buttons.has(key)) conditions.buttons.set(key, condition);
    if (rendered.buttonKeys.has(key) || buttons.has(key)) continue;
    const invisible = hidingExpression(node);
    if (invisible) buttons.set(key, readHiddenButton(node, invisible));
  }

  return {
    fields: [...fields.values()].sort(byName),
    buttons: [...buttons.values()].sort(byName),
    viewFieldNames: [...viewFieldNames],
    invisibleConditions: conditions,
    recordId: arch.recordId,
  };
};

export const buildOutsideFields = (
  modelFields: Record<string, ModelField>,
  values: Record<string, unknown>,
  viewFieldNames: Iterable<string>,
  resModel: string,
): FieldInfo[] => {
  const inView = new Set(viewFieldNames);
  return Object.entries(modelFields)
    .filter(([name]) => !inView.has(name))
    .map(([name, field]): FieldInfo => {
      const label = field.string ?? "";
      return {
        name,
        type: shortType(field.type),
        label,
        value: previewValue(formatFieldValue(values[name], field.type)),
        canBeRequired: !!field.required,
        canBeReadonly: !!field.readonly,
        canBeInvisible: false,
        hiddenReason: "outside",
        debugInfo: {
          name,
          label,
          type: field.type,
          widget: null,
          context: null,
          domain: null,
          invisible: null,
          column_invisible: null,
          readonly: field.readonly ?? null,
          required: field.required ?? null,
          changeDefault: false,
          relation: field.relation || null,
          related: field.related || null,
          store: field.store ?? null,
          selection: field.selection || null,
          resModel,
        },
      };
    })
    .sort(byName);
};
