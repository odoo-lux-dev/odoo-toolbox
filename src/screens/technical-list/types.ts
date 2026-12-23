/** Odoo modifier as found in the debug tooltips: a boolean, "True"/"1"/..., or a Python expression. */
export type Modifier = boolean | string | null | undefined;

export type ButtonType = "object" | "action";

export interface DebugFieldInfo {
  name: string;
  label: string;
  type: string;
  widget: string | null;
  context: string | null;
  domain: unknown[] | null;
  invisible: Modifier;
  column_invisible: Modifier;
  readonly: Modifier;
  required: Modifier;
  changeDefault: boolean;
  relation: string | null;
  compute?: string | null;
  related?: string | null;
  store?: boolean | null;
  selection?: Array<[string, string]> | null;
  resModel?: string | null;
}

export interface DebugButtonInfo {
  name: string;
  type: ButtonType;
  string?: string;
  invisible?: Modifier;
  context?: unknown;
  confirm?: string;
  help?: string;
  icon?: string;
}

export type HiddenReason = "invisible" | "outside";

export interface FieldInfo {
  name: string;
  type: string;
  label: string;
  value: string;
  canBeRequired: boolean;
  canBeReadonly: boolean;
  canBeInvisible: boolean;
  /** `invisible` expression read in the arch, when the debug tooltip does not give it. */
  invisibleCondition?: string;
  hiddenReason?: HiddenReason;
  debugInfo?: DebugFieldInfo;
  column?: GroupedColumn;
}

/** `<column>` of an Odoo 20 list, which shows several fields in one cell. */
export interface GroupedColumn {
  /** X2many field that shows the list; undefined for the list of the main view. */
  listField?: string;
  fields: FieldInfo[];
}

export interface ButtonInfo {
  name: string;
  type: ButtonType;
  label: string;
  hotkey?: string;
  canBeInvisible: boolean;
  invisibleCondition?: string;
  hiddenReason?: HiddenReason;
  debugInfo?: DebugButtonInfo;
}

export interface HiddenElements {
  fields: FieldInfo[];
  buttons: ButtonInfo[];
  /** Every field of the view, rendered or not. */
  viewFieldNames: string[];
  /** Own or container `invisible` expression, by field name and by `type:name` of button. */
  invisibleConditions: { fields: Map<string, string>; buttons: Map<string, string> };
  /** Record whose values are shown: the form record, or the first row of a list. */
  recordId?: number;
}

export interface WebsiteInfo {
  websiteId: string;
  mainObject: string;
  viewXmlId: string | null;
  viewId: string | null;
  isLogged: boolean;
  language: string | null;
}

export interface ControllerInfo {
  currentModel?: string;
  currentRecordId?: number;
  viewType?: string;
  actionName?: string;
  actionXmlId?: string;
  actionType?: string;
  actionId?: number;
  actionContext?: string;
  actionDomain?: string;
}

export interface ViewInfo extends ControllerInfo {
  technicalFields: FieldInfo[];
  technicalButtons: ButtonInfo[];
  hidden?: HiddenElements;
  websiteInfo?: WebsiteInfo;
}

export type DebugMode = "disabled" | "enabled" | "assets" | "tests";

export interface DatabaseInfo {
  version?: string;
  database?: string;
  serverInfo?: string;
  language?: string;
  debugMode: DebugMode;
}

/** Element of the Odoo page a panel card points at. */
export type ElementTarget =
  | { kind: "field"; name: string; column?: string }
  | { kind: "button"; name: string; type: ButtonType };
