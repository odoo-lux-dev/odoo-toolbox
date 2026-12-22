---
paths:
  - "src/**/*debug-mode*"
  - "src/entries/background/index.ts"
  - "src/entries/background/context-menu.ts"
---

# Debug mode

Debug mode is the feature with the most moving parts. The default is `enableDebugMode`
(`disabled`, `1`, `assets`, `assets,tests`). It is applied in three layers, from the earliest:

1. **Network rules** (`services/debug-mode-rules-service.ts` + `utils/debug-mode-rules.ts`):
   for each host already learned as Odoo, two dynamic `declarativeNetRequest` rules redirect
   backend GET navigations (`/odoo`, `/web`, login) to the same URL with `debug=<mode>` added.
   Service-worker requests (`xmlhttprequest`, `other`) are redirected only on `/odoo` and
   `/web` entry points, so the web client's own calls are not touched. Allow rules (priority 2) skip URLs already carrying `debug=` and the ignored paths. Rules are rebuilt when the
   settings or the host list change. Chrome caps the rules, hence the 200-host limit.
2. **Reload fallback** (`entries/background/index.ts`, `webNavigation.onCommitted`): for a
   backend page whose host is not yet learned, the background reads `window.odoo.debug` in the
   page world, learns the host (`rememberHost`), and navigates to the debug URL when needed.
   It is skipped on Runbot builds when Runbot auto-login is on (the page script applies the mode
   after login).
3. **Page script** (`page-features/debug-mode.ts`, from `odoo-websites.js`): the same check
   runs when the page loads. It reloads only if the URL still needs the mode.

Rules that matter when you change this code:

- `getDebugModeUrl()` returns `null` when no change is needed: not a backend path, an ignored
  path, the URL already has the mode, or the session already renders in that mode.
- Ignored paths (`settings.ignoredDebugPaths`) have scopes `domain`, `path`, `domain_path`.
  The default `/thanks/trial` path cannot be deleted.
- The toggle (`toggleDebugMode`, shortcut and popup) switches between `disabled` and `"1"`:
  it does not restore `assets` or `assets,tests`.
- Context-menu actions (`entries/background/context-menu.ts`) add ignored paths for a domain,
  a path or both.
