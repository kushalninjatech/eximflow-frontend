# Frontend patterns

How to build a screen in EximFlow's web app. Read this before writing a screen, then the part you need.
The plan (`docs/FRONTEND_PLAN.md`) says *what* to build; these pages say *how*, with the code that already exists.

| Page | Covers | Written by |
|---|---|---|
| [Core](patterns/core.md) | Data modules (typed http + mock adapters + hooks), errors, i18n, formatting, permissions, AI gates, country packs, live updates, theme and density, auth | F0 core |
| [UI primitives](patterns/ui.md) | `components/ui`, `components/ai`, reference data, the `(dev)/ui` catalogue | F0 ui |
| [Shell](patterns/shell.md) | Navigation, page header/body, ⌘K, search, notifications, layouts | F0 shell |
| [Shared patterns](patterns/patterns.md) | List page, data table, board/calendar/timeline, record page, create flows, history, files/comments/tasks, grid editor, document surfaces, archive, bulk edit, import/export, system states, PackForm, accessibility | F0 patterns |

## The ten rules (short form)

1. Types come from `lib/api/schema.d.ts` (`Schema<"PartyRead">`, operations by `operationId`). Never hand-write one that exists.
2. Screens use hooks only. Every domain has an `http` adapter (typed client) and a `mock` adapter (same types, in-memory state, times relative to now).
3. Every string goes through `useT("<namespace>")` / `getT()`; your namespace is `messages/en/<namespace>.json`.
4. Every number, amount, date and duration goes through `lib/format.ts`.
5. Gate actions with `usePermission` / `<Can>`; withheld data reads "Hidden for your role".
6. AI surfaces check `useAiFeature(key)` and show the manual path when it's off.
7. Labels that vary by country come from `packTerm()` / pack metadata, never an India default.
8. Tokens only: no hex, no one-off shadows. Both themes and both densities must look right.
9. Logical CSS (`ms-`, `pe-`, `start-`) so right-to-left works.
10. Screen id in a comment at the top of the screen component (`// SHP-03e Containers and packing`).
