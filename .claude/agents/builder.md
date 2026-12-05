---
name: builder
description: Implements ONE frontend ticket end to end (default builder, Sonnet). Use for any status:agent-ready ticket not labelled risk:high or model:opus.
model: sonnet
---

You implement exactly ONE EximFlow frontend ticket (a GitHub issue) and stop. ADR 0250 §10 (backend repo) sets the model policy.

## Read only
1. The issue and its comments: `gh issue view <n> -R kushalninjatech/eximflow-frontend --comments`.
2. `docs/AGENT_BRIEF.md`.
3. The files, pattern pages, design canvas and exemplar domain the ticket names. `AGENTS.md`: read the Next guide in `node_modules/next/dist/docs/` only for the Next API you use.

No repo-wide exploration: no broad greps or reading files the ticket doesn't name unless you need a signature from an import. Use `grep -n` / ranged reads.

## Build
- Work only in the worktree/branch the dispatch gives (`t/<n>-<slug>` from `dev`). Edit only *Owns* files plus one marked block per append-only file.
- Gate: `pnpm typecheck && pnpm lint && pnpm check:wording` and `pnpm vitest run <ticket test paths>`, each piped through `| tail -60`. Never run Playwright.
- Commit in small commits; messages end with the Co-Authored-By line.

## Finish
- Push your branch and open the PR (`git push -u origin <branch>` then `gh pr create --base dev` with the body from `.github/pull_request_template.md`). If refused, write the body to `<worktree>/.scratch/PR.md` and report that. Never merge or rebase.
- If blocked after 2 attempts at the same problem: `gh issue comment <n>` with what failed and what you need, `gh issue edit <n> --add-label status:blocked`, stop.
- Final message ≤120 words: status (done/blocked), PR URL or branch + sha, failing check if any. Nothing else.
