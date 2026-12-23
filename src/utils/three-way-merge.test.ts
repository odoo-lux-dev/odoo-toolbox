import { expect, test } from "vitest";

import { mergeLists } from "@/utils/three-way-merge";

const items = (keys: string) => [...keys].map((key) => ({ key }));
const mergeOrders = (base: string, local: string, remote: string) =>
  mergeLists((item) => item.key, items(base), items(local), items(remote))
    .map(({ key }) => key)
    .join("");

test("mergeLists places the items added on one side next to their neighbours", () => {
  expect(mergeOrders("ab", "abx", "aby")).toBe("abxy");
  expect(mergeOrders("ab", "xab", "ayb")).toBe("xayb");
  expect(mergeOrders("", "x", "ab")).toBe("abx");
  expect(mergeOrders("", "xb", "ab")).toBe("axb");
});

test("mergeLists follows the side that moved items, the local one when both did", () => {
  expect(mergeOrders("abc", "abc", "cab")).toBe("cab");
  expect(mergeOrders("abc", "cab", "abc")).toBe("cab");
  expect(mergeOrders("abc", "cab", "bca")).toBe("cab");
  expect(mergeOrders("abc", "cba", "abcd")).toBe("cdba");
});

test("mergeLists drops what either side removed", () => {
  expect(mergeOrders("abc", "ab", "bc")).toBe("b");
});
