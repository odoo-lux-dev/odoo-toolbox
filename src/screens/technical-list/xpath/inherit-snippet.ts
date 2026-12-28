export const POSITIONS = ["after", "before", "inside", "replace", "attributes"] as const;
export type Position = (typeof POSITIONS)[number];

export interface InheritedViewInput {
  inheritRef: string | null;
  model: string;
  viewType: string;
  expr: string;
  position: Position;
}

const INHERIT_REF_PLACEHOLDER = "module.view_xml_id";

const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export const moduleOf = (xmlId: string | false | null) => {
  const dot = xmlId ? xmlId.indexOf(".") : -1;
  return xmlId && dot > 0 ? xmlId.slice(0, dot) : null;
};

const recordId = (inheritRef: string | null, model: string, viewType: string) => {
  const local = inheritRef?.slice(inheritRef.indexOf(".") + 1);
  return `${local || `${model.replace(/\./g, "_")}_${viewType}`}_inherit`;
};

export const buildXPathBlock = (expr: string, position: Position): string =>
  [
    `<xpath expr="${escapeAttribute(expr)}" position="${position}">`,
    position === "attributes" ? '    <attribute name=""></attribute>' : "",
    `</xpath>`,
  ].join("\n");

const buildInheritedTemplate = ({
  inheritRef,
  model,
  viewType,
  expr,
  position,
}: InheritedViewInput) =>
  [
    `<template id="${recordId(inheritRef, model, viewType)}" inherit_id="${inheritRef ?? INHERIT_REF_PLACEHOLDER}">`,
    buildXPathBlock(expr, position).replace(/^(?=.)/gm, " ".repeat(4)),
    `</template>`,
  ].join("\n");

const buildInheritedRecord = (input: InheritedViewInput) =>
  [
    `<record id="${recordId(input.inheritRef, input.model, input.viewType)}" model="ir.ui.view">`,
    `    <field name="name">${input.model}.${input.viewType}.inherit</field>`,
    `    <field name="model">${input.model}</field>`,
    `    <field name="inherit_id" ref="${input.inheritRef ?? INHERIT_REF_PLACEHOLDER}"/>`,
    `    <field name="arch" type="xml">`,
    buildXPathBlock(input.expr, input.position).replace(/^(?=.)/gm, " ".repeat(8)),
    `    </field>`,
    `</record>`,
  ].join("\n");

export const buildInheritedView = (input: InheritedViewInput): string =>
  input.viewType === "qweb" ? buildInheritedTemplate(input) : buildInheritedRecord(input);
