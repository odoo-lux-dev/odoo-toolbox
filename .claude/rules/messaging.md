---
paths:
  - "src/services/extension-messages.ts"
  - "src/services/odoo-rpc-service.ts"
  - "src/entries/background/**"
  - "src/entries/*.content/**"
---

# Messaging

All message types and their payloads are in `src/services/extension-messages.ts`:

- `I18N_GET_MESSAGES`: extension pages and content scripts ask the background for the
  translations of a locale (`entries/background/i18n.ts`).
- `DEVTOOLS_PAGE_SCRIPT`: the DevTools panel asks the background to run a page helper
  (`GET_ODOO_INFO`, `GET_CURRENT_PAGE_INFO`, `EXECUTE_ODOO_ACTION`) in the inspected tab
  (`entries/background/devtools.ts`, called from `services/odoo-rpc-service.ts`).
- `ODOOSH_ROUTE_CHANGED`: sent by the background on `webNavigation.onHistoryStateUpdated`
  to Odoo.sh tabs, because the Odoo.sh SPA navigates with the History API.
- `ODOO_VERSION_DETECTED`: the global content script forwards the `server_version_info` that
  `odoo-websites.js` dispatches as the `ODOO_VERSION_EVENT` DOM event; the background shows it
  on the toolbar badge of the tab (`entries/background/odoo-version-badge.ts`). A page is Odoo
  when it defines `window.odoo` (or `window.openerp`, its old name). The version is null when
  the page hides it (logged out): the background then reads the per-origin cache, or asks
  `/web/webclient/version_info` (again after 30 minutes, failures included). Local
  hosts are never cached, as one local server can change version at each restart.
- `onMessageExternal`: accepts only the public extension ID of the legacy "Odoo.sh"
  extension (per browser) and imports its configuration (`importConfiguration`).

Errors cross contexts through `serializeError` / `deserializeError`, so they keep their data.
