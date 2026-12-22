# Odoo Toolbox: guide for agents

Browser extension (Chrome MV3, Firefox MV2) that adds developer and Odoo.sh tools to Odoo
pages: a DevTools panel for RPC and data exploration, a technical sidebar, debug mode
handling, Odoo.sh enhancements, Runbot shortcuts and UI themes.

When the code and this file disagree, trust the code and fix this file.

## Commands

- Solid.js + TypeScript, built with WXT (`wxt.config.ts`, sources in `src/`, entries in
  `src/entries/`), Tailwind CSS 4 + DaisyUI 5, Bun as package manager, Vitest as
  test runner.
- Commands (run from the repo root, with Bun):

| Command                           | Purpose                                                 |
| --------------------------------- | ------------------------------------------------------- |
| `bun install`                     | Install dependencies (`postinstall` runs `wxt prepare`) |
| `bun dev` / `bun dev:firefox`     | Watch build with auto-reload                            |
| `bun build` / `bun build:firefox` | Production build into `dist/`                           |
| `bun zip` / `bun zip:firefox`     | Store-ready zip                                         |
| `bun run test`                    | Unit tests (Vitest, happy-dom)                          |
| `bun run test:e2e`                | Build, then end-to-end tests (Playwright, Docker Odoo)  |
| `bun run test:e2e:ui`             | Same, in Playwright's UI mode on `127.0.0.1:9323`       |
| `bun run compile`                 | `tsc --noEmit`                                          |
| `bun lint` / `bun lint:fix`       | `oxlint` (type-aware through `oxlint-tsgolint`)         |
| `bun format` / `bun format:check` | `oxfmt`                                                 |
| `bun run check:comments`          | List the comment lines added since `HEAD`               |

Run `bun run test`, `bun run compile`, `bun lint` and `bun run check:comments` before
reporting a change as done.
`dist/` is git-ignored.

## Execution contexts

Code runs in several isolated contexts. Know which one you are in before you call an API.

| Context                                                                   | Entry (`src/entries/`)                         | Runs                                                                                                                           | Can use `browser.*` | Sees `window.odoo` |
| ------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------ |
| Background service worker / event page                                    | `background/index.ts`                          | Listeners, alarms, commands, context menus, DNR rules, reload fallback, external messages                                      | Yes (all)           | No                 |
| Global content script (isolated world, every `*://*/*`)                   | `global.content/index.ts`                      | Initialises i18n, writes settings to `document.body.dataset`, injects the page scripts below                                   | Yes (limited)       | No                 |
| `odoo-websites.js` (page world, injected by global content)               | `odoo-websites.ts`                             | Odoo UI enhancements: login buttons, debug mode, default color scheme, technical model names, print options, Runbot auto-login | No                  | Yes                |
| `odoo-technical-list.js` (page world, only if `showTechnicalList`)        | `odoo-technical-list.ts`                       | Mounts the technical sidebar in a shadow root                                                                                  | No                  | Yes                |
| `odoo-page-runtime.js` (page world, injected on demand by the background) | `odoo-page-runtime.ts`                         | Exposes `runPageScript` for DevTools page helpers                                                                              | No                  | Yes                |
| Odoo.sh content script (`*.odoo.sh/project*`, `/paas/*`)                  | `odoosh.content/index.ts`                      | Odoo.sh project list and project page features, log download                                                                   | Yes (limited)       | No                 |
| DevTools panel (`devtools-panel.html`)                                    | `devtools-panel/` (screen: `screens/devtools`) | RPC client, query UI, history                                                                                                  | Yes (limited)       | Via messages only  |
| Popup, options, update page                                               | `popup/`, `options/`, `update/`                | Extension UIs                                                                                                                  | Yes                 | No                 |

Consequences:

- Page-world scripts (`odoo-*.js`) cannot call extension APIs. They read settings from
  `document.body.dataset` (written by the global content script) and talk to the background
  only through DOM events or the messages the content script forwards.
- `window.odoo` is only visible in the page world. Code that reads it must run there, or be
  injected there with `scripting.executeScript({ world: "MAIN" })`.
- `background/devtools.ts` injects `func` into the inspected tab. Such a function must be
  self-contained (no closure, no import), like `callPageRuntime`.

## Read before you change

Claude Code loads the matching `.claude/rules/` file by itself. Other agents: open the one for
the area you change.

| Area                                                     | Guide                                                |
| -------------------------------------------------------- | ---------------------------------------------------- |
| Debug mode (network rules, reload fallback, page script) | [`debug-mode.md`](.claude/rules/debug-mode.md)       |
| Messages between contexts                                | [`messaging.md`](.claude/rules/messaging.md)         |
| Settings, stores and sync                                | [`storage.md`](.claude/rules/storage.md)             |
| Components, styles and themes                            | [`themes.md`](.claude/rules/themes.md)               |
| Odoo version gates, Odoo.sh and Runbot detection         | [`odoo-versions.md`](.claude/rules/odoo-versions.md) |
| Translations                                             | [`translations.md`](.claude/rules/translations.md)   |
| Permissions, shortcuts, browser targets                  | [`manifest.md`](.claude/rules/manifest.md)           |
| Unit tests                                               | [`unit-tests.md`](.claude/rules/unit-tests.md)       |
| End-to-end tests                                         | [`e2e-tests.md`](.claude/rules/e2e-tests.md)         |

Each surface also has a README:

| Surface                                                                | README                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| UI themes and tokens                                                   | [`src/theme/README.md`](src/theme/README.md)                                   |
| Background service worker (listeners, alarms, network rules, messages) | [`src/entries/background/README.md`](src/entries/background/README.md)         |
| In-page features on Odoo pages                                         | [`src/page-features/README.md`](src/page-features/README.md)                   |
| DevTools panel                                                         | [`src/screens/devtools/README.md`](src/screens/devtools/README.md)             |
| Technical sidebar                                                      | [`src/screens/technical-list/README.md`](src/screens/technical-list/README.md) |
| Bundled Odoo code (LGPLv3)                                             | [`src/utils/odoo-py_js/README.md`](src/utils/odoo-py_js/README.md)             |
| Onchange research notes                                                | [`docs/onchange-mechanism.md`](docs/onchange-mechanism.md)                     |

## Comments

Write no comment by default. Add one only when a reader of the code alone would get it wrong:
a non-obvious why, a constraint, a browser or Odoo quirk, a workaround. The criterion is
usefulness, not length: judge each sentence, and cut any that restates the code, even next to
one that is worth keeping.

- Do not restate a name (`/** Start-side rail of a tab */`) or a condition
  (`// One database says nothing` above `count > 1`). Rename the thing instead.
- No commented-out code, changelog comments ("was X", "now Y") or notes to the reviewer.
- `bun run check:comments` lists the comment lines the diff adds: delete those that fail this test.

## Conventions

- Keep to the essentials: no speculative options, helpers or abstractions for a single caller.
- Keep the code readable: small functions with one job, explicit data flow, no tangled
  control flow or hidden shared state between modules. If a change makes a function hard to
  follow, split it or simplify it before going on.
- Keep the page-world bundles small and self-contained. Do not import Solid or the extension
  services into `odoo-websites.ts` or `odoo-page-runtime.ts`; use `utils/` and `schema` modules.
- Every page feature must be idempotent: the MutationObserver and the SPA navigation call the
  same handlers many times. Mark what you have already enhanced (see the existing features).
- Odoo.sh features are re-run on each SPA route change (`ODOOSH_ROUTE_CHANGED`). Dispose what
  you start, and guard against races (`navigationId` in `odoosh.content/index.ts`).
- Do not hardcode Odoo DOM assumptions without a version check. Odoo's markup changes between
  versions: prefer `data-*`, `name` attributes and `o_` classes that already appear in the code.
- Do not edit `src/utils/odoo-py_js/` (LGPLv3, unmodified copy of Odoo).
- Use Chrome i18n locale codes (`pt_BR`, not `pt`).
- Use `browser.*` (WXT global) rather than `chrome.*`, so the code runs on both targets.
- For Firefox, `declarativeNetRequest` may be missing: the code checks `browser.declarativeNetRequest`
  and falls back to the reload path.
- Any new permission must be justified in the root `README.md` ("Extension Permissions" table).

## Commit messages

`[TAG] area: short sentence describing the change`, then a body that says why. Tags, areas and
examples: [`commit-message`](.claude/skills/commit-message/SKILL.md).
