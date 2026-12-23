---
paths:
  - "src/services/**"
  - "src/utils/settings-schema.ts"
  - "src/screens/options/**"
---

# Settings and storage

## Settings

- The schema is `src/utils/settings-schema.ts`: **the single source of truth** for type,
  default, validation and the page dataset mirror of each setting. It has no extension API
  dependency, so page-world scripts import it too.
- Adding a setting: add one entry to `SETTINGS` (`bool`, `oneOf`, `text`, `listOf`), its
  translations in every locale, the UI in `screens/options/`, and the feature code. Missing keys
  are filled with defaults by `sanitizeSettings()`, so a new key needs no migration.
- `settingsService` (`services/settings-service.ts`) wraps a synced store (`local:settings`
  version 9, mirrored in `sync:settings` version 19). Keep versions moving forward and add
  a migration when a stored shape changes (see `migrateDefaultDarkMode`).
- Page scripts read the mirror with `readDatasetSetting` / `readDatasetSettings`
  (`utils/settings-schema.ts`). Only settings with a `dataset` name are mirrored.

## Other stores (all in `services/`)

| Data                                     | Store                                      | Notes                                                                                                              |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Settings                                 | `settings-service.ts`                      | Local + synced, see above                                                                                          |
| Odoo.sh favorites (`projects`)           | `favorites-service.ts`                     | Local + synced, ordered list, see below                                                                            |
| DevTools quick domains (`quickDomains`)  | `quick-domains-service.ts`                 | Local + synced, with two default domains                                                                           |
| DevTools history (`devtools_history`)    | `history-service.ts`                       | Local only, max 150 entries, pinned entries always kept                                                            |
| Hosts detected as Odoo (`odooHosts`)     | `debug-mode-rules-service.ts`              | Local only, max 200 hosts, most recently visited first                                                             |
| Odoo version per origin (`odooVersions`) | `entries/background/odoo-version-badge.ts` | Local only, max 200 origins, most recently checked first, 30 min TTL (failures included), local hosts never stored |
| Last sync (`syncStatus`)                 | `configuration-service.ts`                 | Local only, time of the last full sync and the last failure                                                        |

Helpers: `createStore` (local), `createSyncedStore` (local store merged with `sync:`),
and `createSyncItem` (value kept as one `sync:` item), in `services/synced-store.ts`; `bySequence`
and `resequence` in `utils/ordering.ts`; the merges in `utils/three-way-merge.ts`.

## Favorites

- `local:projects` is the ordered list of `{ name, displayName?, taskLink?, links? }`. Read the
  name to show with `favoriteLabel()`. Empty fields are not stored.
- In `sync:`, each project has its item, `project:<name>` (`{}` when nothing is customized), and
  `projectOrder` lists the names (`services/synced-favorites.ts`). The limits are 8 kB per
  project, 100 kB and 512 items in all.
- The copy is incomplete when `projectOrder` is missing or lists a project without its item.
  Nothing is then applied nor written; after 10 minutes in that state, it is rebuilt from the
  local list and the projects received. A project with an item but absent from the order is kept.
- Additions and edits are written in one `set()` with the order: all of it is stored, or nothing.
  Removals are written first (order, then items), as they can free the space needed.
- `starredProjects` (local and `sync:`, versions up to 1.9.7) is read by `parseFavorites()`,
  and never written nor removed: browsers not updated yet use it. The local one counts until
  `local:projects` exists. The synced one is merged once, unless the new format is already in
  `sync:`. The same function reads the old backups.

## Sync

- `configurationService.syncData()` runs on startup, install, update, after an import, and every
  minute (alarm `persist-local-data`). It works in both directions, and records the outcome in
  `syncStatus`, which Options shows next to the backup controls. The browser never says when the
  data reaches the account: the status is about `sync:` only.
- Each part is merged with its last synced value (`local:<key>SyncBase`), which tells the side
  that changed: only `sync:` changed → applied locally; only the local data changed → written;
  both → merged by setting, quick domain or project, and the local value wins on the same field.
  A removal never wins over an edit.
- Without a last synced value (new browser, or first run after an update from 1.9.7 or older), the
  defaults take its place: values changed locally are kept, the others come from `sync:`, and
  lists are united. For a project on both sides, the new format in `sync:` wins.
- An empty `sync:` never clears the local data, and the defaults are never written to it.
- When Chrome starts syncing, shortly after the browser starts, it replaces `sync:` with the
  account data. The first write of a session therefore waits 2 minutes (`session:firstSyncAt`);
  reads do not, and Options shows the changes as pending meanwhile. A value replaced later, when
  the user turns sync on, is taken as changed by another browser.
- A setting missing from the synced copy is unchanged: older versions drop those they do not know.
- Every `sync:` write counts against the browser quotas: only write what changed.
- Migrations never override a value already stored: they only fill what is missing
  (`{ newKey: default, ...stored }`).
