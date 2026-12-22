---
paths:
  - "src/theme/**"
  - "src/components/**"
  - "src/screens/**"
  - "src/**/*.css"
  - "src/**/*.scss"
---

# Themes and UI

Read `src/theme/README.md` before touching any style. Summary:

- Five UI themes (`classic` default, `odoo-native`, `access`, `console`, `toybox`), each with light and
  dark variants. Components use only the shared token contract and DaisyUI classes.
- Hardcoded hex colors, font families, font sizes (`text-[11px]`), line heights and radii
  are forbidden in components: `src/theme/no-hardcoded-styles.test.ts` fails on them.
- Every surface root calls `useExtensionTheme()` (or `applyTheme` for the technical list).
- Reuse the shared primitives (`ToolButton`, `Tabs`, `Modal`, `Chip`, `Panel`, `StatusDot`...)
  instead of rebuilding them with utilities. Accessibility behaviour (focus, keyboard,
  announcements) lives in those components.
