export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const toBox = ({ left, top, right, bottom }: Box): Box => ({ left, top, right, bottom });

export const union = (boxes: Box[]): Box | null =>
  boxes.length === 0
    ? null
    : {
        left: Math.min(...boxes.map((box) => box.left)),
        top: Math.min(...boxes.map((box) => box.top)),
        right: Math.max(...boxes.map((box) => box.right)),
        bottom: Math.max(...boxes.map((box) => box.bottom)),
      };

export const intersect = (a: Box, b: Box): Box | null => {
  const box = {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
  return box.left < box.right && box.top < box.bottom ? box : null;
};

export const inflate = (box: Box, by: number): Box => ({
  left: box.left - by,
  top: box.top - by,
  right: box.right + by,
  bottom: box.bottom + by,
});

// `display: contents` elements have no area of their own.
export const boxOf = (element: Element): Box | null => {
  const rect = element.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) return toBox(rect);
  return union(Array.from(element.children, boxOf).filter((box) => box !== null));
};

export const clippingAncestors = (element: Element): Element[] => {
  const ancestors: Element[] = [];
  let { position } = getComputedStyle(element);
  for (
    let node = element.parentElement;
    node && node !== element.ownerDocument.body && position !== "fixed";
    node = node.parentElement
  ) {
    const style = getComputedStyle(node);
    // An absolute element ignores the overflow of the static ancestors it is not placed against.
    if (position === "absolute" && style.position === "static") continue;
    position = style.position;
    if (style.overflow !== "visible" && !["inline", "contents"].includes(style.display)) {
      ancestors.push(node);
    }
  }
  return ancestors;
};

export const frameOf = (element: Element): Element | null =>
  element.ownerDocument === document
    ? null
    : (element.ownerDocument.defaultView?.frameElement ?? null);

export const outOfFrame = (box: Box, iframe: Element): Box | null => {
  const { left, top } = iframe.getBoundingClientRect();
  const x = left + iframe.clientLeft;
  const y = top + iframe.clientTop;
  return intersect(
    { left: box.left + x, top: box.top + y, right: box.right + x, bottom: box.bottom + y },
    { left: x, top: y, right: x + iframe.clientWidth, bottom: y + iframe.clientHeight },
  );
};
