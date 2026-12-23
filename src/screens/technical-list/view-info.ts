import { getModelFields, readFieldValues } from "@/services/content-script-rpc-service";
import { t } from "@/utils/i18n-page";

import { readControllerInfo, readViewArch } from "./page-info";
import type { ButtonInfo, ControllerInfo, FieldInfo, ViewInfo } from "./types";
import {
  buildOutsideFields,
  describeColumn,
  readHiddenElements,
  readX2many,
  type ViewArch,
} from "./view-arch";
import {
  readPickedElement,
  readWebsiteInfo,
  scanElements,
  type PickedElement,
} from "./view-scanner";

const withX2manyValue = (field: FieldInfo, arch: ViewArch | null): FieldInfo => {
  const x2many = arch && readX2many(arch, field.name);
  if (!x2many) return field;
  const value = t("technical_list.field_item.record_count", [
    String(x2many.count),
    x2many.relation,
  ]);
  return { ...field, value };
};

export const readPickedInfo = (element: Element): PickedElement | null => {
  const picked = readPickedElement(element);
  if (!picked || !("field" in picked)) return picked;
  const { currentModel, viewType } = readControllerInfo();
  if (picked.field.column) {
    const arch = readViewArch(currentModel);
    return { field: arch ? describeColumn(picked.field, arch) : picked.field };
  }
  const isInMainRecord =
    viewType === "form" && !element.parentElement?.closest(".o_field_widget, .modal");
  return isInMainRecord
    ? { field: withX2manyValue(picked.field, readViewArch(currentModel)) }
    : picked;
};

const withColumnFields = (fields: FieldInfo[]) =>
  fields.flatMap((field) => [field, ...(field.column?.fields ?? [])]);

export const readViewInfo = (): ViewInfo => {
  const controllerInfo = readControllerInfo();
  const scanned = scanElements();
  const arch = readViewArch(controllerInfo.currentModel);
  const hidden =
    arch &&
    readHiddenElements(arch, {
      fieldNames: new Set(withColumnFields(scanned.technicalFields).map((field) => field.name)),
      buttonKeys: new Set(
        scanned.technicalButtons.map((button) => `${button.type}:${button.name}`),
      ),
    });
  const conditions = hidden?.invisibleConditions;
  const withCondition = <T extends FieldInfo | ButtonInfo>(item: T, condition?: string): T =>
    condition && !item.canBeInvisible
      ? { ...item, canBeInvisible: true, invisibleCondition: condition }
      : item;
  return {
    ...controllerInfo,
    technicalFields: scanned.technicalFields.map((field) =>
      field.column
        ? arch
          ? describeColumn(field, arch)
          : field
        : withX2manyValue(withCondition(field, conditions?.fields.get(field.name)), arch),
    ),
    technicalButtons: scanned.technicalButtons.map((button) =>
      withCondition(button, conditions?.buttons.get(`${button.type}:${button.name}`)),
    ),
    hidden: hidden ?? undefined,
    websiteInfo: readWebsiteInfo() ?? undefined,
  };
};

export const outsideFieldsKey = (info: ViewInfo | null) =>
  info?.currentModel
    ? `${info.currentModel}:${info.viewType}:${info.hidden?.recordId ?? info.currentRecordId ?? ""}`
    : null;

export const loadOutsideFields = async (
  info: ViewInfo & Required<Pick<ControllerInfo, "currentModel">>,
) => {
  const model = info.currentModel;
  const modelFields = await getModelFields(model);
  const viewFieldNames =
    info.hidden?.viewFieldNames ??
    withColumnFields(info.technicalFields).map((field) => field.name);
  const outside = buildOutsideFields(modelFields, {}, viewFieldNames, model);
  const recordId = info.hidden?.recordId ?? info.currentRecordId;
  if (!recordId) return { fields: outside };
  // Binary fields would load whole files.
  const names = outside
    .filter((field) => modelFields[field.name]!.type !== "binary")
    .map((field) => field.name);
  // One field failing to compute or to access fails the whole read.
  try {
    const values = await readFieldValues(model, recordId, names);
    return { fields: buildOutsideFields(modelFields, values, viewFieldNames, model) };
  } catch (valuesError) {
    return { fields: outside, valuesError };
  }
};
