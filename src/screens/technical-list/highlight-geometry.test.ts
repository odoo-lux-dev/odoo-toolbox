import { describe, expect, test, vi } from "vitest";

import { boxOf, clippingAncestors, intersect, outOfFrame } from "./highlight-geometry";

const mount = (html: string) => {
  document.body.innerHTML = html;
  return (id: string) => document.getElementById(id)!;
};

const place = (element: Element, left: number, top: number, width: number, height: number) =>
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(left, top, width, height));

describe("boxOf", () => {
  test("takes the area of the children of an element that has none", () => {
    const get = mount(`<div id="a"><i id="b"></i><i id="c"><b id="d"></b></i><i id="e"></i></div>`);
    place(get("b"), 10, 10, 20, 20);
    place(get("d"), 50, 5, 10, 10);
    expect(boxOf(get("a"))).toEqual({ left: 10, top: 5, right: 60, bottom: 30 });
  });

  test("is null for an element that is not rendered", () => {
    expect(boxOf(mount(`<div id="a"><i></i></div>`)("a"))).toBeNull();
  });
});

describe("intersect", () => {
  const container = { left: 0, top: 0, right: 100, bottom: 100 };

  test("keeps the visible part", () => {
    expect(intersect({ left: 50, top: -20, right: 150, bottom: 40 }, container)).toEqual({
      left: 50,
      top: 0,
      right: 100,
      bottom: 40,
    });
  });

  test("is null once scrolled out", () => {
    expect(intersect({ left: 0, top: 100, right: 50, bottom: 140 }, container)).toBeNull();
  });
});

describe("clippingAncestors", () => {
  const nested = (position: string) => {
    const get = mount(`
      <div id="outer" style="overflow: hidden; position: relative">
        <div id="inner" style="overflow: auto; position: static">
          <i id="target" style="position: ${position}"></i>
        </div>
      </div>`);
    return clippingAncestors(get("target")).map((element) => element.id);
  };

  test("lists the scroll containers of an element in the flow", () => {
    expect(nested("static")).toEqual(["inner", "outer"]);
  });

  test("skips the containers an absolute or fixed element escapes", () => {
    expect(nested("absolute")).toEqual(["outer"]);
    expect(nested("fixed")).toEqual([]);
  });
});

test("outOfFrame places a box of an iframe on the page and cuts what is scrolled out", () => {
  const iframe = mount(`<div id="f"></div>`)("f");
  place(iframe, 100, 50, 300, 200);
  Object.defineProperties(iframe, { clientWidth: { value: 300 }, clientHeight: { value: 200 } });
  expect(outOfFrame({ left: 10, top: -20, right: 60, bottom: 30 }, iframe)).toEqual({
    left: 110,
    top: 50,
    right: 160,
    bottom: 80,
  });
});
