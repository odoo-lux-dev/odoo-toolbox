import { expect, test } from "../fixtures";

test("renders without errors", async ({ extension }) => {
  const { page, errors } = await extension.openPage("popup.html");

  await expect(page.getByRole("heading", { name: /^Projects/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open extension's options" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("switches the extension color scheme", async ({ extension }) => {
  await extension.waitForInstall();
  const { page } = await extension.openPage("popup.html");
  const html = page.locator("html");
  const isDark = (await html.getAttribute("data-color-scheme")) === "dark";
  const next = isDark ? "light" : "dark";

  const toggle = page.getByRole("checkbox", { name: `Switch to ${next} theme` });
  await page.locator("label").filter({ has: toggle }).click();

  await expect(html).toHaveAttribute("data-color-scheme", next);
  expect(await extension.getSetting("extensionTheme")).toBe(next);
});

test("shows up at once with the saved theme and its fonts", async ({ extension }) => {
  await extension.waitForInstall();
  const { page } = await extension.openPage("options.html");
  await page.getByRole("radio", { name: /^Console/ }).click();
  await expect.poll(() => extension.getSetting("extensionUiTheme")).toBe("console");

  await page.addInitScript(() => {
    const recordFirstVisibleFrame = () => {
      const isVisible =
        document.body?.childElementCount && getComputedStyle(document.body).opacity === "1";
      if (!isVisible) return requestAnimationFrame(recordFirstVisibleFrame);
      Object.assign(window, {
        firstFrame: {
          theme: document.documentElement.dataset.uiTheme,
          fonts: document.fonts.status,
        },
      });
    };
    requestAnimationFrame(recordFirstVisibleFrame);
  });
  await page.goto(page.url().replace(/options\.html.*/, "popup.html"));

  const firstFrame = await page.waitForFunction(() => Reflect.get(window, "firstFrame"));
  expect(await firstFrame.jsonValue()).toEqual({ theme: "console", fonts: "loaded" });
  await expect(page.locator("body")).toHaveCSS("opacity", "1");
});
