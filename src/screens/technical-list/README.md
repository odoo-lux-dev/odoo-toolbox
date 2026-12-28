# Technical sidebar

The floating button and side panel that show the technical context of the current Odoo page:
fields, buttons, record and view information, database and website metadata. Read
[`AGENTS.md`](../../../AGENTS.md) ("Execution contexts") first.

## Lifecycle

1. The global content script injects `odoo-technical-list.js` only when `showTechnicalList` is
   on. Position (`technicalListPosition`: left or right) and theme come from the page dataset.
2. `page-features/technical-list/index.tsx` (`initTechnicalList`) stops if there is no
   `window.odoo` (except on a standalone HTML report, which has none), if the page is a Sign document viewer (`o_sign_document_body`), or if the
   host already exists.
3. It creates the host element `x-odoo-technical-list-shadow-host` with an open shadow root.
   The Tailwind and component CSS is adopted as a `CSSStyleSheet`. The `@property` rules are
   also registered on the document, because the browser ignores them inside shadow trees.
4. The theme is applied to the app root (`applyTheme`). With the "system" scheme it follows the
   OS, and the highlight palette follows the theme.
5. `render(() => <TechnicalSidebar />)` mounts the Solid app.

## Keyboard commands

`toggle-technical-list` opens or closes the panel. `toggle-technical-list-selection` opens the
panel if needed and toggles the selection mode, under the same condition as the "Select
element" button (`canSelect`).

The page-world sidebar cannot receive extension messages: the background runs a function in
the MAIN world of the active tab that dispatches `TECHNICAL_LIST_COMMAND_EVENT` on `document`,
and `sidebar-store.tsx` listens to it.

## Structure

| File                                                      | Role                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `view-scanner.ts`                                         | Reads the page DOM: fields (`.o_field_widget`, `.o_field_cell` with `name`), buttons (`button[type="object"                                                                                                                                                            | "action"]`), website info. Pure DOM, no Solid, no `window.odoo`. Also finds the element under a click (`findPickTarget`, limited depth). An Odoo 20 `<column>`is one field with its grouped fields in`column` |
| `page-info.ts`                                            | Reads `window.odoo` through `owl-runtime`: controller, model, view type, database and debug mode. `readViewArch` finds the view controller in the Owl tree (Odoo 17+) for its arch, fields and record                                                                  |
| `view-arch.ts`                                            | Pure: `invisible` condition of each arch element (own or container, `column_invisible`), elements hidden right now (evaluated on the form record or the first list row), the grouped fields of a list column (`describeColumn`), and the model fields outside the view |
| `filter-elements.ts`                                      | Filters the elements (search, kind, required/readonly/invisible only or excluded, field type) and adds the hidden and outside ones                                                                                                                                     |
| `search-tokens.ts`                                        | Search query language: parses the tokens (`is:invisible`, `-is:readonly`, `show:hidden`, `type:m2o`...), lists the active ones and suggests completions                                                                                                                |
| `view-info.ts`                                            | Builds the view info from the page (scan, controller, arch) and loads the fields outside the view                                                                                                                                                                      |
| `highlighter.ts`, `highlight-*.ts`                        | Highlights Odoo elements: card hover, pointer hover, selection (`HIGHLIGHT_CLASSES`). The frames are drawn in a fixed layer that follows them. The palette is in the theme                                                                                             |
| `panel-layout.ts`                                         | Pads the Odoo body on the panel side while the panel is open (desktop), and moves the floating button. On narrow screens the panel covers the page                                                                                                                     |
| `sidebar-store.tsx`                                       | Solid context: scanned elements, filters, selection, expanded state, scroll into view                                                                                                                                                                                  |
| `components/`                                             | Sidebar, floating button, cards, field and button items, record info, database and website info, field details modal, access modal (ACLs, record rules), view modal, record data viewer, XML formatting, XPath tab and arch viewer                                     |
| `xpath/`                                                  | XPath tab: loads the arch, traces an expression step by step, generates one from a picked element (see below)                                                                                                                                                          |
| `types.ts`                                                | Element and info types                                                                                                                                                                                                                                                 |
| `technical-list.css` (in `page-features/technical-list/`) | Styles of the shadow root                                                                                                                                                                                                                                              |

## Rules

- The scanner must keep working on every supported Odoo version. Add a selector only with a
  reason, and keep the fallbacks (`name` and `data-name`).
- The scan runs again when relevant nodes are added or removed (`SCANNED_NODE_SELECTOR`), so
  keep the scanner cheap and free of side effects.
- Highlight classes are added to Odoo's own elements as markers only, never in an iframe (the
  website editor would save them): never style them (Odoo's
  `overflow` and layout would cut or move the frame). Remove them and their frames on clear, and
  never leave one behind when the sidebar unmounts.
- The sidebar lives in a shadow root, so it cannot use the extension's fonts. The theme
  falls back to the system font stacks (see `src/theme/README.md`).
- Keep the panel accessible: keyboard use, focus and announcements come from the shared
  components (`Modal`, `Tabs`, `LiveRegion`).
- `modal-loader.ts`: a modal that needs data opens once it is loaded (or on the error); until then
  its button shows "Loading...". Closing the panel or leaving the tab cancels the opening.
- `page-info.ts` and `sidebar-store.tsx` may read `window.odoo`, because they run in the page
  world. `view-scanner.ts` and `view-arch.ts` must not depend on Odoo's JS API.
- The sidebar never calls the server on its own: each call follows a click (model actions,
  "Outside view" filter...). Invisible elements come from the arch the web client already holds.
  The XPath tab waits for a click on each view it has not read yet.
- "Required", "Readonly" and "Invisible" are three-state filters (only, excluded, off) on what
  the element can be. "Invisible" also uses the `invisible` expressions of the arch, so it
  works without debug mode. The "Off-page elements" switches (collapsed section) add the elements the
  page does not render: hidden right now, or outside the view.
- Every active filter shows as a tag in the search box, written as the token that sets it
  (`activeTokens`): typing that token again gives the same filter.

## XPath tab

Odoo applies an inheritance spec to the combined **arch**, not to the rendered page, so the
tab works on the arch:

- `arch-source.ts`: the displayed view is `env.config.viewId` of the main controller (16+),
  else the default primary view. Its arch comes from `ir.ui.view.get_combined_arch()` with
  `inherit_branding`, which marks each node with the view that added it (`data-oe-id`). The
  marks are removed before any evaluation. Reading `ir.ui.view` needs the Settings rights:
  other users get the processed arch of `get_views`, without the owner views.
- `arch-branding.ts`: reads the marks, then removes them. A node's path in the arch of its own
  view lets the arch viewer show that view with the node highlighted.
- `locate-view.ts`: finds the arch node of a picked element. Dialogs are found through the
  Owl tree (`findViewOfElement`); an x2many without an inline sub-view renders its comodel's
  default view, which the tab then loads instead of the main view.
- `xpath-expression.ts`: splits an expression into steps and predicates, and rewrites
  Odoo's `hasclass()` (an lxml extension) into XPath 1.0 for `document.evaluate`.
- `inheritance-spec.ts`: reads a bare expression, specs, a whole view or `<record>`. A spec
  that is not an `<xpath>` is turned into the expression `locate_node` would match.
- `spec-rewrite.ts`: applies a suggestion or a parent to one spec of the pasted text and leaves the
  rest as typed.
- `parser-error.ts`: line and cause of invalid XML, from the browser's own error page.
- `xpath-trace.ts`: evaluates each prefix, stops at the first part that matches nothing,
  and proposes close tags or attribute values found by the previous part.
- `xpath-generator.ts`: expression of a picked field, button or notebook page: its name, then
  named ancestors (`//field[@name='x']//list`), then classes, then a position.
- `arch-page-map.ts`: arch node to page elements and back, by name inside the same x2many
  sub-view; nodes that are not rendered fall back to what is rendered inside or around them.
- `components/arch-trail.tsx`: the path to the match, in one line that does not move: a click on a
  parent targets it, inside the pasted spec when it holds an expression, and dashes the path down to
  the element it was reached from. `element-tag.ts` picks the
  attribute of a label: the name as is, `#id`, `.class`, `"string"`, or `for=` written out.
- `arch-print.ts`: the arch viewer's indented lines, with the line range of each element.

### Website pages and HTML reports

These pages are rendered on the server by QWeb templates that call each other: an inheritance spec
applies to one of them, not to the page. The tab therefore has a template menu, and a picked element
selects both its template and its node. PDF reports are not covered: open the HTML version.

- `template-surface.ts`: finds the page (this one, or a same-origin iframe of the web client) and the
  template it starts from. Reports have it in their URL. Website pages have it in `data-view-xmlid`,
  which Odoo only writes for website designers.
- `template-source.ts`: loads the combined arch of that template and of those it calls, with the
  website in the context so that its own copies of the views are used.
- `template-search.ts`: a typed expression is searched in all these templates, without a request. The
  tab moves to one that matches (the chosen one first, then one displayed on the page) and lists the
  others. When none matches, it moves to the one where the expression goes the furthest.
- `template-slots.ts`: walks the templates as QWeb does (`t-call`, `t-out="0"`, `t-set` blocks,
  loops) without evaluating anything: it lists the nodes that may render at some place.
- `template-align.ts`: Odoo leaves few links from the page to the templates, so the elements are
  aligned with those nodes, in order, by tag, classes, attributes, text and children. When other
  nodes fit as well, they are offered as candidates: the match is a guess.
- `template-page-map.ts`: runs the alignment on the whole page and answers in both directions. The
  content of a field widget (an address...) leads to the node of the field.
- `template-tool.ts`: state of the above for the tab.

A selected element follows the switch to the XPath tab, and the field and button cards have an
"XPath" action that opens the tab on their element. Their "View" action
(`components/view-finder-modal.tsx`) lists the views that add the element, wherever it appears on
the page, and shows it highlighted in their XML. An element the view hides is searched by name in
the main view; fields outside the view have no such action.

## Tests

`view-scanner.test.ts`, `view-arch.test.ts`, `filter-elements.test.ts`, `search-tokens.test.ts`, `highlighter.test.ts`, `highlight-geometry.test.ts`,
`highlight-styles.test.ts`, `components/xml-format.test.ts` and `xpath/*.test.ts` cover the pure parts
(happy-dom has no XPath: the trace tests answer the evaluated prefixes themselves). The sidebar
itself is checked in a loaded extension on an Odoo page: `e2e/odoo/technical-sidebar.spec.ts`,
`e2e/odoo/xpath-tab.spec.ts` and `e2e/odoo/xpath-templates.spec.ts`.
