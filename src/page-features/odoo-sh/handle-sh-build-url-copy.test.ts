import { beforeEach, expect, test, vi } from "vitest";

import * as clipboard from "@/utils/clipboard";

import { getBuildUrl, syncBuildUrlCopyButtons } from "./handle-sh-build-url-copy";

const CONNECT_URL = "https://my-branch-12345678.dev.odoo.com/_odoo/paas/connect";

const connectGroup = (color: string) =>
  `<div class="btn-group btn-group-sm ms-3"><a title="Connect" href="${CONNECT_URL}" class="btn btn-sm ${color} o_build_connect">CONNECT</a><button class="btn btn-sm ${color} o-dropdown-caret dropdown-toggle"></button></div>`;

const copyButtons = () => document.querySelectorAll<HTMLButtonElement>(".x-odoo-sh-copy-build-url");

beforeEach(() => {
  document.body.innerHTML = "";
});

test("getBuildUrl keeps the origin, or the whole Connect link", () => {
  expect(getBuildUrl(CONNECT_URL, false)).toBe("https://my-branch-12345678.dev.odoo.com");
  expect(getBuildUrl(CONNECT_URL, true)).toBe(CONNECT_URL);
});

test("adds one copy button between Connect and the caret, in the build color", () => {
  document.body.innerHTML = connectGroup("btn-success");

  syncBuildUrlCopyButtons(document);
  syncBuildUrlCopyButtons(document);

  const buttons = copyButtons();
  expect(buttons).toHaveLength(1);
  expect(buttons[0].previousElementSibling?.classList.contains("o_build_connect")).toBe(true);
  expect(buttons[0].nextElementSibling?.classList.contains("o-dropdown-caret")).toBe(true);
  expect(buttons[0].className).toBe(
    "btn btn-sm btn-success ms-0 border-start-0 x-odoo-sh-copy-build-url",
  );
});

test("follows the color of the Connect link when the build status changes", () => {
  document.body.innerHTML = connectGroup("btn-secondary");
  syncBuildUrlCopyButtons(document);

  document.querySelector(".o_build_connect")!.className = "btn btn-sm btn-success o_build_connect";
  syncBuildUrlCopyButtons(document);

  expect(copyButtons()[0].classList.contains("btn-success")).toBe(true);
  expect(copyButtons()[0].classList.contains("btn-secondary")).toBe(false);
});

test("skips dropped builds and removes the button once Connect is gone", () => {
  document.body.innerHTML = `${connectGroup("btn-success")}<div><a class="btn btn-sm btn-light ms-3 disabled"> DROPPED </a></div>`;
  syncBuildUrlCopyButtons(document);
  expect(copyButtons()).toHaveLength(1);

  document.querySelector(".o_build_connect")!.remove();
  syncBuildUrlCopyButtons(document);

  expect(copyButtons()).toHaveLength(0);
});

test("copies the origin on click and the Connect link on Shift+click", () => {
  const copy = vi.spyOn(clipboard, "copyWithFeedback").mockResolvedValue();
  document.body.innerHTML = connectGroup("btn-success");
  syncBuildUrlCopyButtons(document);
  const button = copyButtons()[0];

  button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  button.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));

  expect(copy).toHaveBeenNthCalledWith(1, "https://my-branch-12345678.dev.odoo.com", button);
  expect(copy).toHaveBeenNthCalledWith(2, CONNECT_URL, button);
});
