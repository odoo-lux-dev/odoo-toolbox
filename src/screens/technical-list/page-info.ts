/** Reads the technical context exposed by the Odoo web client (`window.odoo`). */
import type { ModelField } from "@/services/content-script-rpc-service";
import {
  getOdooInfoFromWindow,
  resolveDoActionFunction,
  retrieveMatchingOwlComponentRecursively,
} from "@/services/owl-runtime";
import type { OwlComponentNode } from "@/types";
import { t } from "@/utils/i18n-page";
import { getCurrentController, isOnSpecificRecordPage } from "@/utils/odoo-page";

import type { ControllerInfo, DatabaseInfo, DebugMode } from "./types";
import type { ViewArch } from "./view-arch";
import type { DisplayedView } from "./xpath/arch-source";

const DEBUG_MODES: Record<string, DebugMode> = {
  "1": "enabled",
  assets: "assets",
  "assets,tests": "tests",
};

const nonEmptyJson = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return value.length > 0 ? JSON.stringify(value) : undefined;
  if (value && typeof value === "object" && Object.keys(value).length > 0) {
    return JSON.stringify(value);
  }
  return undefined;
};

const requireOdoo = () => {
  if (!window.odoo) throw new Error(t("technical_list.errors.odoo_not_found"));
  return window.odoo;
};

export const readControllerInfo = (): ControllerInfo => {
  requireOdoo();
  const controller = getCurrentController();
  const action = controller?.action;
  const localState = isOnSpecificRecordPage() ? controller?.getLocalState?.() : undefined;
  return {
    currentModel: controller?.props?.resModel,
    currentRecordId: localState?.resId || localState?.currentId,
    viewType: controller?.view?.type,
    actionName: action?.name,
    actionXmlId: action?.xml_id,
    actionType: action?.type,
    actionId: action?.id,
    actionDomain: nonEmptyJson(action?.domain),
    actionContext: Array.isArray(action?.context) ? undefined : nonEmptyJson(action?.context),
  };
};

export const readDatabaseInfo = (): DatabaseInfo => {
  const odoo = requireOdoo();
  const { version, database } = getOdooInfoFromWindow(odoo);
  const root = odoo.__WOWL_DEBUG__?.root;
  return {
    version: version === null ? undefined : String(version),
    database,
    serverInfo: (odoo.info || odoo.session_info)?.server_version,
    debugMode: DEBUG_MODES[odoo.debug ?? ""] ?? "disabled",
    language: root?.localization?.code || root?.user?.lang || odoo.session_info?.user_context?.lang,
  };
};

/** Whether the web client can open views (its action service is missing on some pages). */
export const canOpenViews = () => !!resolveDoActionFunction(window.odoo);

type EvalContext = Record<string, unknown>;

interface ViewRecord {
  resId?: number | false;
  data?: Record<string, unknown>;
  evalContext?: EvalContext;
  evalContextWithVirtualIds?: EvalContext;
}

interface ViewController {
  props?: {
    resModel?: string;
    archInfo?: { xmlDoc?: Element };
    fields?: Record<string, ModelField>;
  };
  model?: { root?: ViewRecord & { records?: ViewRecord[] } };
}

type EvaluateBooleanExpr = (expression: string, context: EvalContext) => unknown;

const findViewController = (
  node: OwlComponentNode | undefined,
  model: string,
): ViewController | undefined => {
  if (!node) return undefined;
  const controller = node.component as ViewController | undefined;
  if (
    controller?.props?.resModel === model &&
    controller.props.archInfo?.xmlDoc &&
    controller.model?.root
  ) {
    return controller;
  }
  for (const child of Object.values(node.children ?? {})) {
    const found = findViewController(child, model);
    if (found) return found;
  }
  return undefined;
};

/** Null before Odoo 17, which has no module loader to evaluate expressions. */
export const readViewArch = (model: string | undefined): ViewArch | null => {
  const odoo = window.odoo;
  const evaluate = (
    odoo?.loader?.modules?.get("@web/core/py_js/py") as
      | { evaluateBooleanExpr?: EvaluateBooleanExpr }
      | undefined
  )?.evaluateBooleanExpr;
  if (!model || !evaluate) return null;
  const controller = findViewController(odoo?.__WOWL_DEBUG__?.root?.__owl__, model);
  const xmlDoc = controller?.props?.archInfo?.xmlDoc;
  const root = controller?.model?.root;
  if (!xmlDoc || !root) return null;

  const record = root.records ? root.records[0] : root;
  const contexts = {
    record: record?.evalContextWithVirtualIds ?? record?.evalContext,
    column: root.evalContext,
  };
  return {
    xmlDoc,
    resModel: model,
    fields: controller.props?.fields ?? {},
    isTrue: (expression, scope) => {
      const context = contexts[scope];
      if (!context) return false;
      try {
        return !!evaluate(expression, context);
      } catch {
        return false;
      }
    },
    values: record?.data ?? {},
    recordId: record?.resId || undefined,
  };
};

interface ViewConfig {
  viewId?: number | false;
  viewType?: string;
}

const viewConfigOf = (node: OwlComponentNode): ViewConfig | undefined =>
  (node.component as { env?: { config?: ViewConfig } } | undefined)?.env?.config;

const findViewConfig = (node: OwlComponentNode | undefined): ViewConfig | undefined => {
  if (!node) return undefined;
  if (viewConfigOf(node)?.viewType) return viewConfigOf(node);
  for (const child of Object.values(node.children ?? {})) {
    const config = findViewConfig(child);
    if (config) return config;
  }
  return undefined;
};

export const readDisplayedView = (): DisplayedView | null => {
  const controller = getCurrentController();
  const model = controller?.props?.resModel;
  if (!model) return null;
  const container = retrieveMatchingOwlComponentRecursively(
    window.odoo?.__WOWL_DEBUG__?.root?.__owl__,
    /^ControllerComponent$/,
  ) as OwlComponentNode | undefined;
  const config = findViewConfig(container);
  const viewType = config?.viewType ?? controller?.view?.type;
  if (!viewType) return null;
  return { model, viewType, viewId: config?.viewId || null };
};

const rootElementOf = (node: OwlComponentNode): Element | null => {
  const first = (node.bdom as { firstNode?: () => Node | null } | undefined)?.firstNode?.();
  return first instanceof Element ? first : null;
};

/** Also finds the views of dialogs, such as x2many record forms. */
export const findViewOfElement = (element: Element): DisplayedView | null => {
  let found: DisplayedView | null = null;
  const visit = (node: OwlComponentNode | undefined) => {
    if (!node) return;
    const config = viewConfigOf(node);
    const model = node.props?.resModel;
    if (config?.viewType && typeof model === "string" && rootElementOf(node)?.contains(element)) {
      found = { model, viewType: config.viewType, viewId: config.viewId || null };
    }
    for (const child of Object.values(node.children ?? {})) visit(child);
  };
  visit(window.odoo?.__WOWL_DEBUG__?.root?.__owl__);
  return found;
};
