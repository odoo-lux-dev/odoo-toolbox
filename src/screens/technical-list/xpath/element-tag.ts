const IDENTIFYING_ATTRIBUTES = [
  "name",
  "id",
  "for",
  "t-name",
  "class",
  "string",
  "t-field",
  "t-call",
  "t-snippet-call",
  "t-set",
  "t-foreach",
  "t-out",
  "t-esc",
  "t-if",
  "t-elif",
];

export const openingTag = (element: Element) =>
  `<${element.tagName}${[...element.attributes]
    .map((attr) => ` ${attr.name}="${attr.value}"`)
    .join("")}${element.children.length > 0 ? ">" : "/>"}`;

const identifyingAttribute = (element: Element) => {
  const name = IDENTIFYING_ATTRIBUTES.find((attribute) => element.getAttribute(attribute));
  return name ? { name, value: element.getAttribute(name)! } : null;
};

export const shortTag = (element: Element) => {
  const attribute = identifyingAttribute(element);
  return attribute
    ? `<${element.tagName} ${attribute.name}="${attribute.value}">`
    : `<${element.tagName}>`;
};

/** `prefix` and `suffix` are secondary: `for=` before a value, `+2` after the first class. */
export interface AttributeLabel {
  prefix?: string;
  value: string;
  suffix?: string;
}

export const attributeLabel = (element: Element): AttributeLabel | null => {
  const attribute = identifyingAttribute(element);
  if (!attribute) return null;
  const { name, value } = attribute;
  switch (name) {
    case "name":
      return { value };
    case "id":
      return { value: `#${value}` };
    case "string":
      return { value: `"${value}"` };
    case "class": {
      const [first, ...others] = value.trim().split(/\s+/);
      return { value: `.${first}`, suffix: others.length > 0 ? `+${others.length}` : undefined };
    }
    default:
      return { prefix: `${name}=`, value };
  }
};

export const pathTo = (element: Element) => {
  const path: Element[] = [];
  for (let node: Element | null = element; node; node = node.parentElement) path.unshift(node);
  return path;
};

export const branchFrom = (reference: Element, element: Element) =>
  pathTo(element)
    .slice(0, -1)
    .filter((parent) => !parent.contains(reference));

export const locationLabel = (element: Element) => element.getAttribute("name") || element.tagName;
