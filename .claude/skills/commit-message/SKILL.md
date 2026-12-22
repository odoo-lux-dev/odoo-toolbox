---
name: commit-message
description: Commit message format of this repository (Odoo-style tag, area, header, body, references). Use when writing or rewording a commit message here.
---

# Commit messages

Follow Odoo's git guidelines (https://www.odoo.com/documentation/20.0/contributing/development/git_guidelines.html),
adapted to this repository, which has no Odoo modules.

Structure:

```
[TAG] area: short sentence describing the change

Long description: why the change is needed, then the technical choices if any.

Fixes #123
```

- **Tag**, one of:
  - `[FIX]` bug fix (also valid for a recent bug on the development branch);
  - `[REF]` refactoring, when a feature is heavily rewritten;
  - `[ADD]` new feature or new module-sized piece;
  - `[REM]` removal of dead code, views, or features;
  - `[REV]` revert of a commit that causes issues or is no longer wanted;
  - `[MOV]` moving files (use `git mv`, do not change the content of the moved file);
  - `[IMP]` incremental improvement that fits no other tag (most development changes);
  - `[MERGE]` merge commit, or the main commit of a feature spread over several commits;
  - `[I18N]` changes to translation files only;
  - `[PERF]` performance changes;
  - `[CLN]` code cleanup;
  - `[LINT]` lint and format passes;
  - `[UPG]` dependency or tooling upgrade;
  - `[DOC]` documentation only.
- **Area**: the part of the extension touched (for example `devtools`, `background`,
  `theme`, `page-features`, `odoo-sh`, `options`), in technical rather than marketing words.
  Use `various` when the change crosses areas, but prefer splitting it.
- **Header**: about 50 characters, no vague word (`bugfix`, `improvements`, `updates`), and it
  must read as a sentence after "if applied, this commit will": `[IMP] background: keep debug
  mode rules in sync with learned hosts`.
- **Body**: explain why the change is made first. Explain the technical choices only when a
  decision was taken, and why. The diff already shows what changed. Write enough for someone
  reading the commit years later.
- **Reference lines** at the end: `Fixes #123` (closes an issue), `Closes #123` (closes a pull request).
- **Scope of a commit**: one area per commit, so that one area can be reverted on its own.
  Do not bundle unrelated changes.
- Write in English, the language of the code and of the existing history.
