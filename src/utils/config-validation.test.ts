import { describe, expect, test } from "vitest";

import { parseConfigFile } from "@/utils/config-validation";
import { getDefaultSettings } from "@/utils/settings-schema";

const validFavorite = {
  name: "my-project",
  display_name: "My Project",
  sequence: 0,
  task_link: "",
};
const validDomain = { id: "1", name: "Mine", domain: "[]", sequence: 0 };

const parse = (file: unknown) => parseConfigFile(file);
const message = (file: unknown) => {
  const result = parse(file);
  return result.valid ? "" : result.message;
};

describe("parseConfigFile", () => {
  test("accepts an export, completing the settings with their defaults", () => {
    const result = parse({
      settings: { enableDebugMode: "1", nostalgiaMode: true },
      favorites: [validFavorite],
      quickDomains: [validDomain],
    });
    expect(result.valid && result.config).toEqual({
      settings: { ...getDefaultSettings(), enableDebugMode: "1", nostalgiaMode: true },
      favorites: [{ name: "my-project", displayName: "My Project" }],
      quickDomains: [validDomain],
    });
  });

  test("accepts http(s) links on favorites only", () => {
    const withLink = (url: string) => ({ name: "a", links: [{ name: "Runbot", url }] });
    const file = { favorites: [withLink("https://runbot.example.com")] };
    const result = parse(file);
    expect(result.valid && result.config).toEqual(file);
    expect(message({ favorites: [{ name: "a" }, withLink("javascript:alert(1)")] })).toContain(
      "index 1: 'links'",
    );
  });

  test("accepts every debug mode the settings allow (assets,tests)", () => {
    expect(parse({ settings: { enableDebugMode: "assets,tests" } }).valid).toBe(true);
  });

  test("rejects files that are not a configuration", () => {
    expect(parse(null).valid).toBe(false);
    expect(parse({}).valid).toBe(false);
    expect(parse({ settings: "nope" }).valid).toBe(false);
    expect(parse({ settings: { color: "red" } }).valid).toBe(false);
  });

  test("names the settings holding an invalid value", () => {
    expect(message({ settings: { extensionMotion: "fast", taskUrl: 1 } })).toContain(
      "taskUrl, extensionMotion",
    );
  });

  test("accepts favorites with custom links and rejects unsafe ones", () => {
    const withLink = (url: string) => ({ ...validFavorite, links: [{ name: "Runbot", url }] });
    expect(parse({ favorites: [withLink("https://runbot.example.com")] }).valid).toBe(true);
    expect(message({ favorites: [validFavorite, withLink("javascript:alert(1)")] })).toContain(
      "index 1: 'links'",
    );
  });

  test("reports the first malformed record with its index", () => {
    expect(message({ favorites: "nope" })).toContain("must be an array");
    expect(message({ favorites: [validFavorite, { display_name: "bad" }] })).toContain("index 1");
    expect(message({ favorites: [{ ...validFavorite, sequence: "0" }] })).toContain("'sequence'");
    expect(message({ favorites: [{ name: "a", taskLink: 1 }] })).toContain("'taskLink'");
    expect(message({ favorites: [], quickDomains: [{ ...validDomain, id: 1 }] })).toContain("'id'");
  });
});
