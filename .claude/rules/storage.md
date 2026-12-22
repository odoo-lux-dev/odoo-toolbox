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
| Odoo.sh favorites (`starredProjects`)    | `favorites-service.ts`                     | Local + synced, ordered by `sequence`                                                                              |
| DevTools quick domains (`quickDomains`)  | `quick-domains-service.ts`                 | Local + synced, seeded by `sync.init`                                                                              |
| DevTools history (`devtools_history`)    | `history-service.ts`                       | Local only, max 150 entries, pinned entries always kept                                                            |
| Hosts detected as Odoo (`odooHosts`)     | `debug-mode-rules-service.ts`              | Local only, max 200 hosts, most recently visited first                                                             |
| Odoo version per origin (`odooVersions`) | `entries/background/odoo-version-badge.ts` | Local only, max 200 origins, most recently checked first, 30 min TTL (failures included), local hosts never stored |
| Last save to `sync:` (`syncStatus`)      | `configuration-service.ts`                 | Local only, time of the last full save and the last failure                                                        |

Helpers: `createStore` (local), `createSyncedStore` (local mirrored to `sync:`), and the
`bySequence` / `resequence` ordering helpers, all in `services/synced-store.ts`.

## Sync

- Background alarm `persist-local-data` (every minute) copies local data to `sync:`, only the
  parts that changed (every write counts against the browser sync quotas), and records the
  outcome in `syncStatus`. Options shows it next to the backup controls. The browser never says
  when the data reaches the account: the status is about `sync:` only.
- On startup and on a new install, `configurationService.alignLocalDataWithSyncedData()`
  replaces the local data with the synced data, **unless** the sync storage is empty. Local
  edits made while the browser is offline or not signed in can be overwritten by that path.
- On an update, the local data (just migrated) is kept and persisted to `sync:` instead.
- Migrations never override a value already stored: they only fill what is missing
  (`{ newKey: default, ...stored }`).
