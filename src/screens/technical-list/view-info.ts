import { getModelFields, readFieldValues } from "@/services/content-script-rpc-service";

import { readControllerInfo, readViewArch } from "./page-info";
import type { ButtonInfo, ControllerInfo, FieldInfo, ViewInfo } from "./types";
import { buildOutsideFields, readHiddenElements } from "./view-arch";
import { readWebsiteInfo, scanElements } from "./view-scanner";

export const readViewInfo = (): ViewInfo => {
  const controllerInfo = readControllerInfo();
  const scanned = scanElements();
  const arch = readViewArch(controllerInfo.currentModel);
  const hidden =
    arch &&
    readHiddenElements(arch, {
      fieldNames: new Set(scanned.technicalFields.map((field) => field.name)),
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
      withCondition(field, conditions?.fields.get(field.name)),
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
    info.hidden?.viewFieldNames ?? info.technicalFields.map((field) => field.name);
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
