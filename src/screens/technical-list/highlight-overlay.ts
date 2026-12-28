import {
  type Box,
  boxOf,
  clippingAncestors,
  frameOf,
  inflate,
  intersect,
  outOfFrame,
} from "./highlight-geometry";

export const OVERLAY_ID = "x-odoo-technical-list-highlight-overlay";
export const FRAME_ATTRIBUTE = "data-x-odoo-highlight";
const FRAME_MARGIN = 3;

interface Frame {
  element: Element;
  clips: Element[];
  iframe: Element | null;
  iframeClips: Element[];
  margin: number;
  node: HTMLElement;
  drawn: string;
}

const frames = new Set<Frame>();
let animationFrame = 0;

const overlay = () => {
  let layer = document.getElementById(OVERLAY_ID);
  if (!layer) {
    layer = document.createElement("div");
    layer.id = OVERLAY_ID;
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
};

const isBehindDialog = (element: Element, box: Box) => {
  const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
  const dialog = hit?.closest(".modal");
  return !!dialog && !dialog.contains(element);
};

const measure = (frame: Frame, clipBox: (clip: Element) => Box, hasDialog: boolean) => {
  let box = boxOf(frame.element);
  for (const clip of frame.clips) box = box && intersect(box, clipBox(clip));
  if (box && frame.iframe) box = outOfFrame(box, frame.iframe);
  for (const clip of frame.iframeClips) box = box && intersect(box, clipBox(clip));
  if (!box || (hasDialog && isBehindDialog(frame.iframe ?? frame.element, box))) return null;
  // Added after the clipping: a frame around an element as tall as its scroll container stays whole.
  return inflate(box, frame.margin);
};

const place = (frame: Frame, box: Box | null) => {
  const { node } = frame;
  const drawn = box ? [box.left, box.top, box.right, box.bottom].join() : "";
  if (drawn === frame.drawn) return;
  frame.drawn = drawn;
  node.hidden = !box;
  if (!box) return;
  node.style.left = `${box.left}px`;
  node.style.top = `${box.top}px`;
  node.style.width = `${box.right - box.left}px`;
  node.style.height = `${box.bottom - box.top}px`;
};

const draw = () => {
  const clipBoxes = new Map<Element, Box>();
  const clipBox = (clip: Element) => {
    const box = clipBoxes.get(clip) ?? clip.getBoundingClientRect();
    clipBoxes.set(clip, box);
    return box;
  };
  const hasDialog = document.querySelector(".modal") !== null;
  // Mixing reads and writes would force a layout per frame.
  const boxes = Array.from(frames, (frame) => [frame, measure(frame, clipBox, hasDialog)] as const);
  for (const [frame, box] of boxes) place(frame, box);
};

// No event covers inner scrolls, layout transitions and Odoo re-renders together.
const follow = () => {
  draw();
  animationFrame = requestAnimationFrame(follow);
};

const createFrame = (element: Element, kind: string): Frame => {
  const node = document.createElement("div");
  node.setAttribute(FRAME_ATTRIBUTE, kind);
  node.hidden = true;
  const iframe = frameOf(element);
  return {
    element,
    clips: clippingAncestors(element),
    iframe,
    iframeClips: iframe ? clippingAncestors(iframe) : [],
    // Cells touch each other: their frames must not overlap.
    margin: element.classList.contains("o_field_cell") ? 0 : FRAME_MARGIN,
    node,
    drawn: "",
  };
};

export const drawFrames = (elements: Element[], kind: string): (() => void) => {
  const added = elements.map((element) => createFrame(element, kind));
  if (added.length === 0) return () => {};
  for (const frame of added) frames.add(frame);
  overlay().append(...added.map((frame) => frame.node));
  cancelAnimationFrame(animationFrame);
  follow();

  return () => {
    for (const frame of added) {
      frames.delete(frame);
      frame.node.remove();
    }
    if (frames.size > 0) return;
    cancelAnimationFrame(animationFrame);
    document.getElementById(OVERLAY_ID)?.remove();
  };
};
