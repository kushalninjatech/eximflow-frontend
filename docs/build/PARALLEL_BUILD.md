# Parallel build brief (waves F0–F8)

*2 Dec 2026. Read this before you write code. It is how many agents build [FRONTEND_PLAN.md](../FRONTEND_PLAN.md) at once without stepping on each other. The plan is the what; this file is the how.*

## Sources you build from

| What | Where |
|---|---|
| The plan (design system, shell, patterns, AI, global, DoD §12) | `docs/FRONTEND_PLAN.md` |
| Every screen with id, type, route, contents, phase | `/Users/kushaldulani/Documents/projects/nt/eximflow/eximflow-backend/docs/product/SCREEN_INVENTORY.md` |
| Endpoints per screen | `.../eximflow-backend/docs/product/API_PLAN.md` and `.../eximflow-backend/openapi.json` (every operation has `x-screens`: grep your screen ids) |
| Navigation | `.../eximflow-backend/docs/product/SCOPE_OF_WORK.md` §6 |
| Capabilities and checklist | `.../eximflow-backend/docs/product/BUILD_PLAN.md`, `CORE_PRODUCT_CHECKLIST.md` |
| Design canvas snapshot (17 boards) | `docs/design/*.dc.html` |
| How to build a screen (after F0) | `docs/frontend-patterns.md` |
| Your module spec (you write it) | `docs/frontend/modules/<letter>-<name>.md` |

Read only the sections you need; these files are long.

## Branches and worktrees

- Integration branch: `build/fe-all`, checked out at `/Users/kushaldulani/Documents/projects/nt/eximflow/eximflow-frontend-wt/integration`. Only the merge step writes there. Never edit files in it from a build agent.
- Each build agent works in its own worktree:
  ```
  cd /Users/kushaldulani/Documents/projects/nt/eximflow/eximflow-frontend-wt/integration
  git worktree add ../fe-<key> -b fe/<key> build/fe-all
  cd ../fe-<key> && pnpm install --frozen-lockfile
  ```
  If the branch or folder already exists from an earlier attempt, reuse it (`git worktree list`), don't delete someone else's.
- Commit early and often on your branch (`git add -A && git commit`). End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push, never `git stash`, never touch another worktree, never rewrite history on `build/fe-all`.
- Before you report done: `git merge build/fe-all` into your branch (others may have landed), fix conflicts, re-run the gate, commit.

## Ownership (who may write where)

Shared files take **additive edits only**; everything else belongs to one owner. If you need a change in a file you don't own, make the smallest additive change, and say so in your report.

| Owner | Owns |
|---|---|
| F0 core | `lib/api/core/**`, `lib/auth/**`, `lib/i18n/**`, `lib/format.ts`, `lib/tone.ts`, `lib/permissions.ts`, `lib/packs.ts`, `lib/api/stream/**`, `lib/api/me/**`, `app/layout.tsx`, `app/globals.css` (tokens), providers |
| F0 ui | `components/ui/**`, `components/ai/**` (primitives), `lib/api/reference/**` (countries, currencies, ports, incoterms, units, HS lookups), `app/(dev)/**` |
| F0 shell | `components/shell/**`, `app/(app)/layout.tsx`, `app/(focus)/layout.tsx`, `app/(auth)/**`, `app/(public)/layout.tsx`, `app/not-found.tsx`, `app/error.tsx`, `app/(app)/search/**`, `app/(app)/settings/profile/**`, `tests/e2e/routes.spec.ts`, `public/manifest*`, service worker |
| F0 patterns | `components/patterns/**`, `components/views/**`, `docs/frontend-patterns.md` |
| Module agents | their routes under `app/(app)/<route>/`, `app/(focus)/<route>/`, `components/<module>/**`, `lib/api/<domain>/**` for their domains, `messages/en/<namespace>.json` for their namespace, `tests/e2e/<module>*.spec.ts`, `docs/frontend/modules/<file>.md` |

Navigation (`components/shell/nav.ts`) is written once by F0 shell with **every** route from SCOPE §6 + the inventory. Module agents do not edit it; if a route is missing, add one line (additive).

Message catalogues: one file per namespace, `messages/en/<namespace>.json`, created empty for every module by F0 core and loaded by `lib/i18n`. You edit only your namespace.

## Data: one interface, two adapters (unchanged rule, now typed)

- Types come from the generated `lib/api/schema.d.ts` (`components["schemas"]["…"]`, operations by `operationId`). Don't hand-write a type that exists there.
- Each domain: `lib/api/<domain>/index.ts` exports an interface, an `http` adapter (typed client from `lib/api/core`, real endpoint paths from `openapi.json`) and a `mock` adapter (synthetic fixtures that satisfy the same schema types, mutations change in-memory state, times relative to now). Screens use only the hooks.
- Default `NEXT_PUBLIC_API_MODE=mock`: the whole app must be fully clickable with no backend. `http` must work against the backend without UI changes.
- An endpoint the screen needs that is **not** in `openapi.json`: the http adapter calls the path you'd expect and carries `// MOCK: <METHOD path> not in openapi.json`. List these in your report.
- Synthetic data only, from many countries (global from day 1: buyers in Germany, UAE, Brazil, Kenya, Vietnam, USA…; the demo company is Meridian Exports, India pack, but nothing in the UI may assume India).

## Design bar

"Ultra-modern premium": the calm, precise, warm-neutral language of the plan §3, executed with craft — crisp hairlines, exact spacing on the 4 px grid, tabular numbers, refined motion (`--ease-out-expo`, 120–320 ms), skeletons that match the layout, glassy top bar (backdrop blur) over content, dark mode as good as light, no decoration, colour only for meaning, AI gradient only on AI. Think Linear/Stripe/Attio quality. Use the tokens and primitives; no inline hex colours, no one-off styles.

## Responsive matrix (every screen)

| Class | Widths to check | Expectations |
|---|---|---|
| Phone | 360, 390 (iPhone), 430 | bottom tabs, cards instead of tables, sheets full screen, sticky bottom actions, targets ≥ 44 px, no horizontal page scroll |
| Tablet | 768 (iPad portrait), 1024 (iPad landscape) | 768: phone nav or compact shell per breakpoint; 1024: sidebar collapsed-to-icons allowed; touch targets ≥ 44 px |
| Laptop | 1280, 1440 (MacBook) | the design canvas size |
| Monitor | 1920 | content max width 1440 centred or fluid tables; right rail open |
| TV / ultra | 2560, 3840 | scales up (`zoom` rules in globals.css), nothing stretched thin, readable from distance |

## Gate and tests (run in your worktree)

```
pnpm typecheck && pnpm lint && pnpm test && pnpm check:wording     # = pnpm check, must be green
PORT=<your port> pnpm dev &                                          # your assigned port only
E2E_BASE_URL=http://localhost:<port> pnpm exec playwright test tests/e2e/<your>.spec.ts
```

- Never run plain `pnpm e2e` (it builds production; ten agents doing that at once exhausts the machine). Kill your dev server when done (`kill %1` or by port).
- Unit/component tests for logic (money, validation, guards, mappers, hooks). One Playwright spec per module covering its acceptance flows at desktop and phone, keyboard paths for the main action, and an axe check if the helper exists.
- Definition of done per screen: plan §12. Screen id in a comment at the top of the screen component (`// SHP-03e Containers and packing`).

## Report (your final message)

Return: branch name, commit sha, screens built (ids), screens skipped and why, `// MOCK:` endpoints, files you changed outside your ownership, test counts (unit + e2e) and the last gate output summary, known gaps.
