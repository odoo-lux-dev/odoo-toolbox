---
paths:
  - "src/locales/**"
  - "src/services/i18n-*"
  - "src/utils/i18n-page.ts"
---

# Translations

- Source of truth: `src/locales/en.yml`. Other locales follow the same keys and nesting.
- Two helpers: `t()` from `services/i18n-service.ts` in extension pages (it loads messages from
  the background on demand), and `t()` from `utils/i18n-page.ts` in page-world scripts (the
  translations are injected into the page).
- Adding a locale: see the root `README.md` ("Translations"). `src/locales/locales.test.ts`
  and `services/i18n-locales.test.ts` check the files.
- Every new key must exist in every locale file, with the same placeholders (`$1`, `{model}`).
