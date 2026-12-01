# How to build a screen

*Entry point for module agents (PARALLEL_BUILD.md "How to build a screen (after F0)").*

- **Shared patterns** — list page, record page, create flows, grid editor, document surfaces, history / files / comments / tasks, bulk edit, export / import, system states: [`docs/patterns/patterns.md`](patterns/patterns.md). Import everything from `@/components/patterns`; live demos at `/ui/patterns` on the dev server.
- Design tokens, i18n (`useT`), formatting, auth, permissions, packs, API core: F0 core (`lib/…`), documented in its own section when it lands.
- Primitives and pickers: F0 ui (`components/ui`, catalogue at `/ui`).
- Shell, navigation and access screens: F0 shell (`components/shell`).
