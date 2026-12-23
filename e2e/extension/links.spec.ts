import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { expect, test } from "../fixtures";

test("shows the links added in the options in the popup", async ({ extension }) => {
  await extension.waitForInstall();
  await extension.writeStorage("local", "projects", [
    { name: "acme-belgium", displayName: "Acme Belgium" },
    { name: "nordic-retail", displayName: "Nordic Retail" },
  ]);
  const { page: options, errors } = await extension.openPage("options.html");
  const addLink = async (container: ReturnType<typeof options.locator>, name: string) => {
    await container.getByLabel("Name", { exact: true }).fill(name);
    await container.getByLabel("URL", { exact: true }).fill(`https://${name}.example.com`);
    await container.getByRole("button", { name: "Add", exact: true }).click();
    await expect(container.getByRole("listitem").filter({ hasText: name })).toBeVisible();
  };

  const card = options.locator("#popup-links");
  await addLink(card, "psxrunbot");
  await addLink(card, "docs");
  await card.getByRole("button", { name: /^Reorder docs/ }).press("ArrowUp");
  await expect(card.getByRole("listitem").nth(2)).toContainText("docs");

  await options.goto(`${options.url().split("#")[0]}#/favorites`);
  await options.getByRole("button", { name: "Edit the links of Acme Belgium" }).click();
  const editor = options.getByRole("dialog");
  await addLink(editor, "github");

  const taskLink = editor.getByLabel("Task link");
  await taskLink.fill("not a link");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.getByRole("alert")).toBeVisible();
  await taskLink.fill("https://tasks.example.com/{{task_id}}");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor.getByRole("button", { name: "Save" })).toBeDisabled();
  await editor.getByRole("button", { name: "Close" }).first().click();
  await expect(options.getByText("Task link · 1 link")).toBeVisible();

  const { page: popup, errors: popupErrors } = await extension.openPage("popup.html");
  await expect(popup.getByRole("navigation", { name: "Links" }).getByRole("link")).toHaveText([
    "Runbot",
    "Odoo.sh",
    "docs",
    "psxrunbot",
  ]);
  await expect(
    popup.getByRole("group", { name: "Links of Acme Belgium" }).getByRole("link"),
  ).toHaveAttribute("href", "https://github.example.com");
  await expect(popup.getByRole("group", { name: "Links of Nordic Retail" })).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(popupErrors).toEqual([]);
});

test("deletes a link once confirmed", async ({ extension }) => {
  await extension.waitForInstall();
  await extension.writeStorage("local", "projects", [
    {
      name: "acme-belgium",
      displayName: "Acme Belgium",
      links: [{ name: "github", url: "https://github.example.com" }],
    },
  ]);
  const { page: options } = await extension.openPage("options.html#/favorites");
  await options.getByRole("button", { name: "Edit the links of Acme Belgium" }).click();
  const editor = options.getByRole("dialog", { name: "Links of Acme Belgium" });
  const confirmation = options.getByRole("dialog", { name: "Delete link?" });

  await editor.getByRole("button", { name: "Delete github" }).click();
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(editor.getByRole("listitem")).toHaveCount(1);

  await editor.getByRole("button", { name: "Delete github" }).click();
  await confirmation.getByRole("button", { name: "Delete" }).click();
  await expect(editor.getByRole("listitem")).toHaveCount(0);
  await expect(editor).toBeVisible();
});

test("edits a link in its row", async ({ extension }) => {
  await extension.waitForInstall();
  await extension.writeStorage("local", "projects", [
    { name: "acme-belgium", links: [{ name: "github", url: "https://github.example.com" }] },
  ]);
  const { page: options } = await extension.openPage("options.html#/favorites");
  await options.getByRole("button", { name: "Edit the links of acme-belgium" }).click();
  const editor = options.getByRole("dialog");
  const row = editor.getByRole("listitem");
  const edit = row.getByRole("button", { name: "Edit github" });

  await edit.click();
  await row.getByLabel("Name", { exact: true }).fill("dropped");
  await row.getByLabel("Name", { exact: true }).press("Escape");
  await expect(row).toContainText("github");
  await expect(editor).toBeVisible();

  await edit.click();
  await row.getByLabel("Name", { exact: true }).fill("gitlab");
  await row.getByLabel("URL", { exact: true }).fill("nope");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("alert")).toBeVisible();
  await row.getByLabel("URL", { exact: true }).fill("https://gitlab.example.com");
  await row.getByLabel("URL", { exact: true }).press("Enter");
  await expect(row).toContainText("https://gitlab.example.com");
  await expect(editor.getByLabel("Name", { exact: true })).toHaveCount(1);
});

test("starts with the default popup links, which can all be deleted", async ({ extension }) => {
  await extension.waitForInstall();
  const { page: popup } = await extension.openPage("popup.html");
  const links = popup.getByRole("navigation", { name: "Links" });
  await expect(links.getByRole("link")).toHaveText(["Runbot", "Odoo.sh"]);

  const { page: options } = await extension.openPage("options.html");
  for (const name of ["Runbot", "Odoo.sh"]) {
    await options
      .locator("#popup-links")
      .getByRole("button", { name: `Delete ${name}` })
      .click();
    await options.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(links.getByRole("link", { name })).toHaveCount(0);
  }
  await popup.reload();
  await expect(popup.getByRole("banner")).toBeVisible();
  await expect(links).toHaveCount(0);
});

test("opens links in the current tab, or in a new one with Ctrl or the middle button", async ({
  extension,
  context,
}) => {
  const server = createServer((_, response) => response.end()).listen(0, "127.0.0.1");
  await once(server, "listening");
  const urlOf = (name: string) =>
    `http://127.0.0.1:${(server.address() as AddressInfo).port}/${name}`;
  const linkTo = (name: string) => ({ name, url: urlOf(name) });

  await extension.waitForInstall();
  await extension.writeStorage("local", "projects", [
    { name: "acme-belgium", links: [linkTo("github")] },
  ]);
  await extension.setSettings({ popupLinks: [linkTo("docs")] });
  const { page: popup } = await extension.openPage("popup.html");
  await popup.evaluate(() => {
    window.close = () => {};
    browser.tabs.update = (async ({ url }: { url: string }) => {
      document.title = url;
    }) as never;
  });

  for (const name of ["docs", "github"]) {
    const link = popup.getByRole("link", { name, exact: true });
    const newTabClicks: Parameters<typeof link.click>[0][] = [
      { modifiers: ["ControlOrMeta"] },
      { button: "middle" },
    ];
    for (const options of newTabClicks) {
      const [opened] = await Promise.all([context.waitForEvent("page"), link.click(options)]);
      await expect(opened).toHaveURL(urlOf(name));
      await opened.close();
    }
    await expect(popup).not.toHaveTitle(urlOf(name));
    await link.click();
    await expect(popup).toHaveTitle(urlOf(name));
  }
  server.close();
});
