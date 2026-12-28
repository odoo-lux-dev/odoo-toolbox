import { beforeEach, describe, expect, it, vi } from "vitest";

import * as rpc from "@/services/content-script-rpc-service";

import { loadPageTemplates, pickRecord } from "./template-source";

vi.mock("@/services/content-script-rpc-service");

const KEYS = ["m.page", "m.slow", "m.fast"];
const ARCHS = [`<t><t t-call="m.slow"/><t t-call="m.fast"/></t>`, `<t><p/></t>`, `<t><i/></t>`];

const load = () =>
  loadPageTemplates({ kind: "website", doc: document, root: "m.page", websiteId: 1 });

const answerInReverseOrder = (failing?: string) =>
  vi.mocked(rpc.getBrandedCombinedArch).mockImplementation(async (id) => {
    await new Promise((resolve) => setTimeout(resolve, 10 - id * 3));
    if (KEYS[id] === failing) throw new Error("Broken view");
    return ARCHS[id];
  });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.mocked(rpc.getTemplates).mockImplementation(async (keys) =>
    keys.map((key) => ({ id: KEYS.indexOf(key), key, xml_id: key })),
  );
  vi.mocked(rpc.getViewSummaries).mockResolvedValue([]);
});

describe("loadPageTemplates", () => {
  it("keeps the order of the calls, whichever answer comes first", async () => {
    answerInReverseOrder();
    expect([...(await load()).byKey.keys()]).toEqual(KEYS);
  });

  it("leaves out a called template that cannot be read", async () => {
    answerInReverseOrder("m.slow");
    expect([...(await load()).byKey.keys()]).toEqual(["m.page", "m.fast"]);
  });

  it("fails when the template of the page cannot be read", async () => {
    answerInReverseOrder("m.page");
    await expect(load()).rejects.toThrow("Broken view");
  });
});

describe("pickRecord", () => {
  it("prefers the copy of the website", () => {
    const generic = { id: 1, key: "m.page", xml_id: "m.page", website_id: false as const };
    const copy = { ...generic, id: 2, xml_id: false as const, website_id: [1, "Site"] as never };
    expect(pickRecord([generic, copy], "m.page")).toBe(copy);
    expect(pickRecord([generic], "m.other")).toBeUndefined();
  });
});
