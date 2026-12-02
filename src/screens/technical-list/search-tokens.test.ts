import { describe, expect, test } from "vitest";

import { DEFAULT_FILTERS, type ElementFilters } from "./filter-elements";
import { activeTokens, applySearchToken, searchSuggestions } from "./search-tokens";

describe("applySearchToken", () => {
  const apply = (word: string) => applySearchToken(DEFAULT_FILTERS, word, ["char", "m2o"]);

  test("turns is: tokens into modifier and kind filters", () => {
    expect(apply("is:required")).toMatchObject({ required: "only" });
    expect(apply("-is:readonly")).toMatchObject({ readonly: "exclude" });
    expect(apply("is:invisible")).toMatchObject({ invisible: "only" });
    expect(apply("-is:invisible")).toMatchObject({ invisible: "exclude" });
    expect(apply("is:button")).toMatchObject({ kind: "buttons" });
    expect(apply("-is:button")).toMatchObject({ kind: "fields" });
  });

  test("turns show: tokens into the switches, which can't be negated", () => {
    expect(apply("show:hidden")).toMatchObject({ showHidden: true });
    expect(apply("show:outside")).toMatchObject({ showOutside: true });
    expect(apply("-show:hidden")).toBeNull();
  });

  test("accepts the field types of the view only", () => {
    expect(apply("type:m2o")).toMatchObject({ fieldType: "m2o" });
    expect(apply("type:float")).toBeNull();
  });

  test("rejects unknown tokens", () => {
    expect(apply("is:unknown")).toBeNull();
    expect(apply("is:constructor")).toBeNull();
    expect(apply("partner")).toBeNull();
  });
});

describe("activeTokens", () => {
  test("lists no tag without filter", () => {
    expect(activeTokens(DEFAULT_FILTERS)).toEqual([]);
  });

  test("writes each active filter as the token that sets it, with its reset", () => {
    const tokens = activeTokens({
      ...DEFAULT_FILTERS,
      kind: "fields",
      required: "only",
      readonly: "exclude",
      fieldType: "m2o",
      showHidden: true,
      showOutside: true,
    });

    expect(tokens.map((token) => token.token)).toEqual([
      "is:field",
      "is:required",
      "-is:readonly",
      "type:m2o",
      "show:hidden",
      "show:outside",
    ]);
    expect(tokens[2]).toEqual({ token: "-is:readonly", exclude: true, reset: { readonly: "any" } });
  });

  test("each token, typed again, gives back its filter", () => {
    const filters: ElementFilters = { ...DEFAULT_FILTERS, kind: "buttons", invisible: "exclude" };
    const retyped = activeTokens(filters).reduce<ElementFilters>(
      (current, { token }) => applySearchToken(current, token, [])!,
      DEFAULT_FILTERS,
    );

    expect(retyped).toEqual(filters);
  });
});

describe("searchSuggestions", () => {
  const tokens = (word: string) => searchSuggestions(word, ["char", "m2o"]).map((s) => s.token);

  test("waits for the start of a token", () => {
    expect(tokens("par")).toEqual([]);
    expect(tokens("")).toEqual([]);
  });

  test("completes is:, show: and type: tokens", () => {
    expect(tokens("is:in")).toEqual(["is:invisible"]);
    expect(tokens("sh")).toEqual(["show:hidden", "show:outside"]);
    expect(tokens("ty")).toEqual(["type:char", "type:m2o"]);
  });

  test("offers only is: tokens after -", () => {
    expect(tokens("-is:")).toEqual([
      "-is:required",
      "-is:readonly",
      "-is:invisible",
      "-is:field",
      "-is:button",
    ]);
    expect(tokens("-sh")).toEqual([]);
  });
});
