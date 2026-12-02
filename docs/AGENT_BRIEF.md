# Brief for every agent building EximFlow screens

You are a senior frontend engineer on EximFlow, working one ticket in parallel with other engineers. Your assignment is a GitHub issue written to `docs/agents/TICKET_STANDARD.md`: outcome, contract (the backend routes and schemas you call, the screen ids and fields), the files you own, acceptance criteria, verification commands, dependencies and stop conditions. The issue wins over this brief where they differ; this brief, `CLAUDE.md` and `AGENTS.md` cover everything the issue doesn't repeat.

**Working loop:** read the issue → run its pre-flight checks → read the files it names → build in the order of its plan → write the tests for every AC → run every verification command → commit → write the PR description from `.github/pull_request_template.md` as your final report. Keep going until every AC is proven by a passing test you ran; only stop early for a stop condition, and then say exactly why.

## Read before you write code

1. `CLAUDE.md` (rules), `AGENTS.md` (this Next.js version differs from your training data: read the guide in `node_modules/next/dist/docs/` before using a Next API).
2. `docs/frontend-patterns.md` and the pattern page you need (`docs/patterns/core.md` data modules, `ui.md`, `shell.md`, `patterns.md`). Copy the existing patterns; never invent a parallel one.
3. The screen's design in `docs/design/*.dc.html` when the ticket names one, and the screen id in `eximflow-backend/docs/product/SCREEN_INVENTORY.md`.
4. An exemplar domain the ticket names (e.g. `lib/api/parties/` + `components/parties/`): adapter, mock, hooks, keys, tests.

## Where you work

- ONLY in the worktree from your ticket (`../eximflow-frontend-wt/t-<issue#>`), on branch `t/<issue#>-<slug>` from `dev`. Setup: `pnpm install --frozen-lockfile --prefer-offline`.
- Edit only *Owns* files, plus delimited append-only blocks in files the ticket lists as append-only. Never edit the single-writer files in TICKET_STANDARD §5 (lockfile, configs, shell, ui primitives, shared patterns, generated client) unless the ticket owns them.
- Commit small, with messages ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do NOT push, merge or rebase.
- Scratch files only under `<worktree>/.scratch/` (gitignored).

## The API contract

- Types come from `lib/api/schema.d.ts`, generated from the backend's `openapi.json`. When your ticket says to regenerate: `OPENAPI_URL=/Users/kushaldulani/Documents/projects/nt/eximflow/eximflow-wt/dev-contract/openapi.json pnpm api:types`. That file is the backend `dev` contract; the orchestrator refreshes it after each backend merge (`openapi.json` is generated, not committed in the backend).
- Never call an endpoint that isn't in `schema.d.ts` without a `// MOCK: <METHOD path> not in openapi.json` marker, and only if the ticket says so. Switching a screen from mock to real means: the http adapter calls the generated operation, the `// MOCK:` marker is removed, the mock adapter returns the same shape (typed by the same schema), and the screen works in both modes.
- Production builds run `NEXT_PUBLIC_API_MODE=http`. Every screen must render its loading, empty, error and no-access states against the real API.

## Tests

- Unit and component tests with Vitest + Testing Library next to the code (`__tests__/`): adapters (http + mock agree on shape), pure logic, hooks, and the screen's states. Name tests after the ACs.
- Add the Playwright spec your ticket names, but do **not** run Playwright (one run at a time on this machine): the orchestrator runs it at review.
- Synthetic data only. Relative times (`fromNow`) in fixtures; never a fixed "now" against relative fixtures.

## Gate before your final commit

```
pnpm typecheck && pnpm lint && pnpm check:wording
pnpm vitest run <the ticket's test paths>
```
Paste the tail of each output in your PR description. Never modify, delete or skip an existing test; if one conflicts with your ticket, stop and report.

## Decisions

When the ticket is silent on a UI detail, copy the nearest existing screen and the design canvas; record anything you chose under "Decisions I made". When the ticket contradicts the code, a needed change is outside *Owns*, or a backend route it relies on is missing from `schema.d.ts`: stop and report.

## Your final report = the PR description

Fill `.github/pull_request_template.md`, with the branch and final commit sha at the top. The orchestrator pushes your branch and opens the PR.
