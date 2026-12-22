---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "tests/**"
  - "vitest.config.ts"
---

# Unit tests

- `bun run test` runs Vitest with WXT's `WxtVitest()` plugin (`vitest.config.ts`), as the
  [WXT guide](https://wxt.dev/guide/essentials/unit-testing) recommends. `bun test` would
  start Bun's own runner instead: always go through the script.
- `browser` is WXT's in-memory fake (`fakeBrowser` from `wxt/testing/fake-browser`), so
  `wxt/utils/storage` runs for real. `tests/setup.ts` calls `fakeBrowser.reset()` before each
  test, which also drops the listeners registered earlier.
- Mock a browser API the fake does not implement with
  `vi.spyOn(fakeBrowser.<api>, "<method>")`, never by replacing the `browser` global. Spies are
  restored after each test (`restoreMocks`).
- WXT runs a storage item's migrations once, when the item is defined: to test one, store the
  old value with `storeAtVersion()` (`tests/storage.ts`), then `vi.resetModules()` and import
  the service again.
- Tests sit next to their code. Prefer pure helpers (`utils/`, `screens/*/**.ts`) for logic.
- Notable suites: `src/theme/*.test.ts` (theme contract, no hardcoded styles),
  `services/settings-service.test.ts` (migrations), `utils/debug-mode-rules.test.ts` and
  `utils/debug-mode-url.test.ts` (debug mode), `page-features/*.test.ts`.
- `tests/page-world-imports.test.ts` checks which modules the page-world bundles may import.
