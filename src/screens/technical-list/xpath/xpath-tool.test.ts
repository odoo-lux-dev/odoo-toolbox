import { createRoot } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as rpc from "@/services/content-script-rpc-service";

import { createXPathTool } from "./xpath-tool";

vi.mock("@/services/content-script-rpc-service");
// happy-dom has no XPath: answers the `//tag` expressions of these tests.
vi.mock("./xpath-expression", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./xpath-expression")>()),
  evaluatorFor: (doc: XMLDocument) => (expr: string) => [...doc.querySelectorAll(expr.slice(2))],
}));

const ARCHS: Record<string, string> = {
  "m.page": `<t><t t-call="m.layout"><p t-if="a"/><p t-else=""/>
    <t t-if="b" t-call="m.hidden"/><t t-call="m.shown"/></t></t>`,
  "m.other": `<t><t t-call="m.layout"><h1/></t></t>`,
  "m.layout": `<t><html><body><main><t t-out="0"/></main><footer/></body></html></t>`,
  "m.hidden": `<t><section class="hidden"><h2/></section></t>`,
  "m.shown": `<t><section class="shown"><h2/></section></t>`,
};
const KEYS = Object.keys(ARCHS);

const showPage = (root: string, main: string) => {
  document.documentElement.dataset.websiteId = "1";
  document.documentElement.dataset.viewXmlid = root;
  document.body.innerHTML = `<main>${main}</main><footer></footer>`;
};

const setup = async () => {
  showPage("m.page", `<p></p><section class="shown"><h2></h2></section>`);
  const { tool, dispose } = createRoot((disposeRoot) => ({
    tool: createXPathTool(),
    dispose: disposeRoot,
  }));
  cleanups.push(dispose);
  const isLoaded = () => vi.waitFor(() => expect(tool.loaded()).toBeDefined());
  tool.refreshView();
  tool.load();
  await isLoaded();
  return { tool, isLoaded };
};

const cleanups: (() => void)[] = [];

beforeEach(() => {
  vi.mocked(rpc.getTemplates).mockImplementation(async (keys) =>
    keys.map((key) => ({ id: KEYS.indexOf(key), key, xml_id: key })),
  );
  vi.mocked(rpc.getBrandedCombinedArch).mockImplementation(async (id) => ARCHS[KEYS[id]]);
  vi.mocked(rpc.getViewSummaries).mockResolvedValue([]);
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  delete document.documentElement.dataset.websiteId;
  delete document.documentElement.dataset.viewXmlid;
  document.body.innerHTML = "";
});

describe("createXPathTool on a website page", () => {
  it("prefers a matching template the page shows", async () => {
    const { tool } = await setup();
    tool.setInput("//h2");
    expect(tool.current()?.model).toBe("m.shown");
    expect(tool.otherTemplates().map(({ key }) => key)).toEqual(["m.hidden"]);
  });

  it("forgets the candidates of a pick on reload", async () => {
    const { tool, isLoaded } = await setup();
    tool.pick(document.querySelector("p")!);
    await vi.waitFor(() => expect(tool.pickCandidates()).toHaveLength(2));
    tool.reload();
    expect(tool.pickCandidates()).toEqual([]);
    await isLoaded();
  });

  it("forgets the candidates and searches the typed expression again on another page", async () => {
    const { tool, isLoaded } = await setup();
    tool.pick(document.querySelector("p")!);
    await vi.waitFor(() => expect(tool.pickCandidates()).toHaveLength(2));
    showPage("m.other", "<h1></h1>");
    tool.refreshView();
    expect(tool.pickCandidates()).toEqual([]);

    tool.load();
    await isLoaded();
    tool.setInput("//footer");
    expect(tool.current()?.model).toBe("m.layout");
    showPage("m.page", "<p></p>");
    tool.refreshView();
    expect(tool.current()?.model).toBe("m.page");
    tool.load();
    await vi.waitFor(() => expect(tool.current()?.model).toBe("m.layout"));
  });

  it("keeps the template chosen by hand on reload", async () => {
    const { tool, isLoaded } = await setup();
    tool.setInput("//footer");
    tool.selectTemplate("m.shown");
    tool.reload();
    await isLoaded();
    expect(tool.current()?.model).toBe("m.shown");
  });
});
