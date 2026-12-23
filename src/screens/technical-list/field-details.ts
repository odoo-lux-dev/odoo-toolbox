import { getFieldDetails, getGroupNames } from "@/services/content-script-rpc-service";
import { t } from "@/utils/i18n-page";

export interface FieldDetailsTarget {
  model: string;
  fieldName: string;
}

export const loadFieldDetails = async ({ model, fieldName }: FieldDetailsTarget) => {
  const details = await getFieldDetails(model, fieldName);
  if (!details) throw new Error(t("technical_list.field_details.not_found"));
  return { details, groupNames: await getGroupNames(details.groups) };
};
