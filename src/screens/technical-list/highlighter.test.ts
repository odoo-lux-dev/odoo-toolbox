import { describe, expect, test } from "vitest";

import { FRAME_ATTRIBUTE, OVERLAY_ID } from "./highlight-overlay";
import { createHighlighter } from "./highlighter";

describe("createHighlighter", () => {
  test("highlights only the last shown elements, until cleared", () => {
    document.body.innerHTML = `<i id="a"></i><i id="b"></i>`;
    const [a, b] = [document.getElementById("a")!, document.getElementById("b")!];
    const highlighter = createHighlighter("hl");

    highlighter.show([a]);
    highlighter.show([b]);
    expect([a.classList.contains("hl"), b.classList.contains("hl")]).toEqual([false, true]);

    highlighter.clear();
    expect(b.classList.contains("hl")).toBe(false);
  });

  test("draws its frames in one shared layer, removed with the last one", () => {
    document.body.innerHTML = `<i id="a"></i><i id="b"></i>`;
    const card = createHighlighter("card");
    const selected = createHighlighter("selected");
    const kinds = () =>
      Array.from(document.querySelectorAll(`#${OVERLAY_ID} > *`), (node) =>
        node.getAttribute(FRAME_ATTRIBUTE),
      );

    card.show([...document.querySelectorAll("i")]);
    selected.show([document.getElementById("a")!]);
    expect(kinds()).toEqual(["card", "card", "selected"]);

    card.clear();
    expect(kinds()).toEqual(["selected"]);

    selected.clear();
    expect(document.getElementById(OVERLAY_ID)).toBeNull();
  });
});
