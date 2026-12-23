import { describe, expect, test } from "vitest";

import { isCustomLink } from "@/utils/custom-links";

describe("isCustomLink", () => {
  test("accepts named http(s) links, local hosts included", () => {
    expect(isCustomLink({ name: "Runbot", url: "https://runbot.example.com/a?b=1" })).toBe(true);
    expect(isCustomLink({ name: "Local", url: "http://localhost:8069" })).toBe(true);
  });

  test("rejects other schemes, unfinished URLs and missing fields", () => {
    expect(isCustomLink({ name: "Script", url: "javascript:alert(1)" })).toBe(false);
    expect(isCustomLink({ name: "Empty", url: "https://" })).toBe(false);
    expect(isCustomLink({ name: "", url: "https://example.com" })).toBe(false);
    expect(isCustomLink({ name: "No URL" })).toBe(false);
    expect(isCustomLink(null)).toBe(false);
  });
});
