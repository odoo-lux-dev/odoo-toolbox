---
paths:
  - "src/page-features/**"
  - "src/entries/odoo-*.ts"
  - "src/utils/odoo-*.ts"
---

# Odoo versions and host detection

- Versions are parsed from `server_version_info` (`utils/odoo-page.ts`, `getOdooVersion`).
  Odoo 14 and below are not supported by the UI observer (`observeOdooUi` in `odoo-websites.ts`
  does nothing for them); the other page features still run, so check each one's own version gate.
- Breakpoints in the code: print options 15+, technical model names 17.0+, new `/odoo/...`
  URLs 17.2+ (`hasNewOdooURL`), Odoo 19+ does not expose the user singleton (`getOdooContextFromWindow`
  asks the server instead).
- Odoo.sh detection (`utils/odoo-hosts.ts`, `isOdooShHosted`): the page is fetched and its
  `Server: Odoo.sh` header is read. Local, Runbot and `localhost` hosts are excluded.
- Runbot hosts: frontend `runbot*.odoo.com`, build `<build>.runbot*.odoo.com`.
