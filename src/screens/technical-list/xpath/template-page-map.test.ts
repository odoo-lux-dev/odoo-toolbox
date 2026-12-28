import { describe, expect, it } from "vitest";

import { mapTemplatesToPage } from "./template-page-map";
import type { PageTemplates } from "./template-source";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

const templatesOf = (archs: Record<string, string>, layouts: string[] = []): PageTemplates => {
  const [root] = Object.keys(archs);
  const byKey = new Map(
    Object.entries(archs).map(([key, arch]) => {
      const doc = new DOMParser().parseFromString(arch, "text/xml");
      const loaded = {
        doc,
        combined: true,
        view: null,
        ownerOf: () => null,
        ownerPathOf: () => null,
      };
      return [key, loaded];
    }),
  );
  return { root, byKey, layouts };
};

const LAYOUT = `<t><html><body><header/><main><t t-out="0"/></main><footer/></body></html></t>`;

const setup = (archs: Record<string, string>, body: string, layouts?: string[]) => {
  const templates = templatesOf(archs, layouts);
  const page = parse(`<html><body><header></header>${body}<footer></footer></body></html>`);
  const map = mapTemplatesToPage(templates, page);
  return {
    pick: (selector: string) => {
      const match = map.closestMatch(page.querySelector(selector)!);
      return match && { arch: match.slot.arch, template: match.slot.template, match };
    },
    arch: (template: string, selector: string) =>
      templates.byKey.get(template)!.doc.querySelector(selector)!,
    page,
    map,
  };
};

describe("mapTemplatesToPage", () => {
  it("follows the called templates and the content given to them", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><p class="intro"/><t t-call="m.card"/></t></t>`,
        "m.layout": LAYOUT,
        "m.card": `<t><section><h2/></section></t>`,
      },
      `<main><p class="intro"></p><section><h2></h2></section></main>`,
    );

    expect(pick("p")?.arch).toBe(arch("m.page", "p"));
    expect(pick("h2")?.arch).toBe(arch("m.card", "h2"));
    expect(pick("footer")?.template).toBe("m.layout");
  });

  it("skips the nodes a condition leaves out", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout">
          <div t-if="a" class="first"/><div t-if="b" class="second"/><div class="third"/>
        </t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><div class="second"></div><div class="third"></div></main>`,
    );

    expect(pick("main div")?.arch).toBe(arch("m.page", ".second"));
  });

  it("repeats the nodes of a loop", () => {
    const { arch, map } = setup(
      {
        "m.page": `<t><t t-call="m.layout">
          <ul><t t-foreach="lines" t-as="line"><li class="a"/><li class="b"/></t></ul>
        </t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><ul>${`<li class="a"></li><li class="b"></li>`.repeat(3)}</ul></main>`,
    );

    expect(map.findPageMatch(arch("m.page", ".b"))).toMatchObject({ kind: "exact" });
    expect(map.findPageMatch(arch("m.page", ".b")).elements).toHaveLength(3);
    expect(map.findPageMatch(arch("m.page", "ul > t"))).toMatchObject({ kind: "inside" });
  });

  it("lists the other nodes that fit as well", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><p t-if="a"/><p t-else=""/></t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><p></p></main>`,
    );

    const picked = pick("p")!;
    expect([picked.arch, ...picked.match.alternatives.map((slot) => slot.arch)]).toEqual([
      arch("m.page", "p[t-if]"),
      arch("m.page", "p[t-else]"),
    ]);
  });

  it("finds a block a report gives to the layout of its company", () => {
    const { pick, arch } = setup(
      {
        "m.report": `<t><t t-call="m.layout">
          <t t-call="{{company.layout}}"><t t-set="address"><address/></t><h1/></t>
        </t></t>`,
        "m.layout": LAYOUT,
        "m.boxed": `<t><div class="address"><t t-out="address or None"/></div><t t-out="0"/></t>`,
      },
      `<main><div class="address"><address>Rue</address></div><h1></h1></main>`,
      ["m.boxed"],
    );

    expect(pick("address")?.arch).toBe(arch("m.report", "address"));
    expect(pick("h1")?.arch).toBe(arch("m.report", "h1"));
    expect(pick("div")?.template).toBe("m.boxed");
  });

  it("follows blocks that output the previous value of their own variable", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout">
          <t t-set="address"><address/></t>
          <t t-set="address"><t t-out="address"/><i/></t>
          <t t-set="address"><t t-out="address"/><b/></t>
          <div><t t-out="address"/></div>
        </t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><div><address></address><i></i><b></b></div></main>`,
    );

    for (const selector of ["address", "i", "b"]) {
      expect(pick(selector)?.arch).toBe(arch("m.page", selector));
      expect(pick(selector)?.match.alternatives).toEqual([]);
    }
  });

  it("tells the nodes the page does not show", () => {
    const { arch, map } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><p/><section t-if="a"/></t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><p></p></main>`,
    );

    expect(map.isRendered(arch("m.page", "p"))).toBe(true);
    expect(map.isRendered(arch("m.page", "section"))).toBe(false);
  });

  it("uses the fixed part of a computed class", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout">
          <div t-attf-class="item {{color}}"/><div t-attf-class="tag {{color}}"/>
        </t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><div class="tag red"></div></main>`,
    );

    expect(pick("main div")?.arch).toBe(arch("m.page", "[t-attf-class^=tag]"));
  });

  it("ignores the tbody added by the browser and what the extension adds", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><table><tr><td/></tr></table></t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><div id="x-odoo-host"></div><table><tr><td></td></tr></table></main>`,
    );

    expect(pick("td")?.arch).toBe(arch("m.page", "td"));
    expect(pick("#x-odoo-host")?.arch).toBe(arch("m.layout", "main"));
  });

  it("leads the content of a field to its node", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><span t-field="doc.partner_id"/></t></t>`,
        "m.layout": LAYOUT,
      },
      `<main><span><b>Azure</b></span></main>`,
    );

    expect(pick("b")?.arch).toBe(arch("m.page", "span"));
  });

  it("finds by its id an element that a script moved", () => {
    const { pick, arch } = setup(
      {
        "m.page": `<t><t t-call="m.layout"><div id="search"><input/></div></t></t>`,
        "m.layout": LAYOUT,
      },
      `<main></main><div class="modal"><div id="search"><input></div></div>`,
    );

    expect(pick("input")?.arch).toBe(arch("m.page", "input"));
  });
});
