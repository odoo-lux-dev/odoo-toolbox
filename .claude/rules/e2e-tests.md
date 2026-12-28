---
paths:
  - "e2e/**"
  - "scripts/e2e.sh"
  - "playwright.config.ts"
  - ".github/workflows/*e2e*"
---

# End-to-end tests

- End-to-end tests (`e2e/`, `bun run test:e2e`) load the built `dist/chrome-mv3` in Playwright's
  Chromium (Firefox cannot load extensions there). `e2e/fixtures.ts` gives each test a fresh
  profile and helpers that write the extension storage through the service worker.
- `e2e/extension/` needs no Odoo: popup, options, install and update. `e2e/odoo/` runs once per
  Odoo version (projects `odoo-18.0`, `odoo-19.0`, `odoo-20.0`) against the official Docker
  images started by `e2e/odoo/docker-compose.yml` (setup project `odoo-setup`): `sale_management`
  with demo data, admin `admin`/`admin`. The database lives in memory. `scripts/e2e.sh` (behind
  both scripts) stops the containers when the run ends, on Ctrl+C or when the terminal closes;
  extra arguments go to Playwright (`bun run test:e2e --project=odoo-19.0`). Version
  `XX` answers on `odooXX.test:80XX`, a host the browser maps to 127.0.0.1. Supporting a new
  Odoo version: add its service, its entry in `e2e/odoo/versions.ts` and its matrix entry in
  both E2E workflows. `E2E_ODOO_VERSIONS=19.0` limits a run to some versions and their
  containers: each CI job (Extension, Odoo 18.0...) runs one project this way.
- With `E2E_ODOO_SOURCES=<dir>` (`<dir>/18.0`, `<dir>/19.0`... being checkouts of Odoo's
  branches), `e2e/odoo/docker-compose.source.yml` runs Odoo from those checkouts; the images
  only provide the dependencies. The weekly CI workflow (`e2e-odoo-branches.yml`, Tuesday) clones the heads of the stable
  branches this way, to catch a change of Odoo's standard code; pull requests use the images.
- `E2E_ODOO_WEBSITE=1` also installs `website`: the website tests of `xpath-templates.spec.ts` are
  skipped without it. CI does not set it.
- The setup project also warms each Odoo up (bundles, templates): a cold Odoo answering the
  parallel tests first would make them wait past their timeout.
- UI mode (`bun run test:e2e:ui`) runs the setup project first, as the UI does not run project
  dependencies; it then shows only the `extension` project: tick the `odoo-*` projects in its
  "Projects" filter. `E2E_SLOW_MO=<ms>` slows every browser action down (off by default).
- Most page features only enhance what Odoo renders after the page script is injected: open a
  form through the web client (`openFirstRecord`), not by loading its URL.
- Playwright cannot open the browser's DevTools: `e2e/odoo/devtools.spec.ts` opens
  `devtools-panel.html` in a tab and stubs `devtools` (on `chrome` and `browser`) to point at
  the Odoo tab.
- Use e2e tests for what crosses contexts or needs the real browser (injection, network rules,
  badge), not for logic a unit test covers.
- An extension update is tested by loading the extension through the DevTools protocol
  (`Extensions.loadUnpacked`), then loading it again: Chromium never updates an extension
  given by `--load-extension`, it installs it again at each launch.
