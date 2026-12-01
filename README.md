# eximflow-frontend

The EximFlow web app: every screen of the "EximFlow — MVP UI" design canvas, built on Next.js 16 · React 19 · TypeScript (strict) · Tailwind v4 · TanStack Query. It runs today against synthetic data (mock mode) and switches to the FastAPI backend with one env var. Conventions and rules: [CLAUDE.md](CLAUDE.md).

## Run it

```
pnpm install
cp .env.example .env.local     # mock data by default
pnpm dev                       # http://localhost:3000
```

Node 23+, pnpm 11. You land on Operations as the demo user (Priya Kapoor, owner at Meridian Exports, Asia/Kolkata).

| Env var | Default | |
|---|---|---|
| `NEXT_PUBLIC_API_MODE` | `mock` | `mock` serves in-browser synthetic data that follows the backend contract; `http` calls the backend |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api/v1` | backend base URL in `http` mode |
| `NEXT_PUBLIC_MOCK_LATENCY_MS` | `250` | simulated latency in mock mode (0 in unit tests) |

`NEXT_PUBLIC_*` values are baked in at build time, so rebuild after changing them.

## Check it

```
pnpm check      # typecheck + lint + unit/component tests + "never say agent" wording check
pnpm e2e        # fresh production build, then every spec at desktop 1440×900 and phone (Pixel 7)
E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test   # against a server you already run
```

CI (`.github/workflows/ci.yml`) runs both jobs on every push and PR. At handover: 180 unit/component tests in 25 files, 126 e2e tests (124 pass; 2 are skipped by design on phone — Approvals filters are hidden there, and ⌘K is desktop-only). Every route is also checked for HTTP status, an `h1`, no console errors, no horizontal scroll at 390px and no "agent" in the page (`tests/e2e/routes.spec.ts`).

## Screens

| Route | Screen | Canvas board |
|---|---|---|
| `/` | Operations: today's cut-offs, at-risk shipments, live AI line | 1 |
| `/shipments` | Shipments: List / Board / Timeline / Calendar / Map, saved views, new shipment | 8 |
| `/shipments/[id]` | Shipment file: plan and cut-offs, messages, containers, tasks, documents by rule pack | 2 |
| `/documents` | Documents index with review status | — (not on the canvas) |
| `/documents/[id]` | Document review (full screen): highlights, findings, J/K/A shortcuts, correction request → approval | 3 |
| `/approvals` | Approvals: queue + detail, edit in place, reject with reason, ⌘↵ / E / J / K | 4 |
| `/inbox` | Inbox: threads, AI summary and extracted facts, link to shipment/order, reply drafts, held phishing thread | 5 |
| `/purser` | Purser: conversations, streamed answers with steps, blocks and sources, Stop | 6 |
| `/orders` | Orders: grouped List/Board with exact sums, side panel with AI analysis and quotation lines | 9 |
| `/parties` | Parties: directory, detail, country-pack identifiers, document rules, learned facts to confirm | 10 |
| `/payments` | Payments: ageing, invoices, reminders, realisation tracker, incentive claims | 11 |
| `/rule-packs` | Rule packs: editor with a deterministic condition language, AI-suggested rules, test on a shipment | 12 |
| `/automations` | Automations: approval level per automation and per action, never-automatic list, pause all | 7 |
| `/integrations` | Integrations: Tally connector, app grid, connect / manage / sync / disconnect | 15 |
| `/settings` | Settings: company, team and roles, approval limits, numbering, billing, audit log, security | 16 |
| `/onboarding` | Onboarding (full screen): company, connect, import with column mapping, rule packs, team | Onboarding wizard |

The design snapshot (one `.dc.html` per board) lives in [docs/design/](docs/design/). Phone variants are the same routes at 390px.

## How it is built

- `app/(app)/<route>/page.tsx` is a server component (metadata) that renders one client screen from `components/<domain>/`. `app/(focus)/` holds the two full-screen routes.
- `lib/api/<domain>/` = `types.ts` + synthetic `fixtures.ts` + `index.ts` with one interface, an `http` adapter, a `mock` adapter and the TanStack Query hooks. Screens only use the hooks, so switching `NEXT_PUBLIC_API_MODE` needs no UI change.
- Mock mutations change in-memory state, so flows work end to end in the browser: approve an item and it leaves the queue and the sidebar badge drops; send a correction request from Document review and it appears in Approvals. State resets on reload.
- Money is always a decimal string + ISO currency, summed in integer minor units (`lib/api/orders/decimal.ts`, `lib/api/payments/money.ts`); times arrive in UTC and render in the tenant's time zone (`lib/format.ts`).
- Anything that sends, files or pays creates or resolves an approval. Money, bank details, first contact and government filings always ask, in the UI and in the mock.

## Wiring the backend — what is left

1. **Auth.** `lib/auth/session.ts` returns a fixed demo user and no token. Replace it with Clerk (`getAccessToken`, `getTenantId`); `request()` already sends `Authorization: Bearer` and `X-Tenant-Id`. Marked `TODO(verify)`.
2. **Generated types.** When the backend publishes `openapi.json`, run `pnpm api:types` and replace the hand-written `types.ts` files with the generated schema, domain by domain.
3. **Endpoints the UI calls that are not in backend brief §5.** These are the backend's to confirm or rename; each is isolated in its domain's `http` adapter:
   - Shipments: `PATCH /shipments/{id}/tasks/{task_id}`, `POST /shipments/{id}/share`, `POST /shipments/{id}/check`, `?port=` on `GET /shipments`, `GET /shipments/{timeline,calendar,map}`
   - Documents: `GET /documents?status=`, `PATCH /documents/{id}/findings/{finding_id}` `{decision}`, `POST /documents/{id}/correction-request` → `{document, approval_id}`; page images need cookie auth or signed URLs (a plain `<img>` can't send the bearer token)
   - Approvals: `GET /approvals` also returns `auto_approved_today`
   - Inbox / Purser: `POST /inbox/threads/{id}/security {decision}`, `GET /purser/conversations`, `GET /purser/conversations/{id}`, SSE frames `purser_step|purser_token|purser_block|purser_done|purser_error` carrying `conversation_id`
   - Orders / Parties: `POST /orders/{id}/message-draft`, `GET/PUT /me/view-preferences/{page}` (also used by Shipments and Payments)
   - Payments / Rule packs: `GET /payments/reminders`, `POST /payments/reminders/{id}/snooze`, `POST /realisation/{id}/file`, `POST /invoices/{id}/payments`, `POST /payments/exports`, `POST /rule-packs`, `GET /rule-packs/library`, `GET /rule-packs/preview-samples`, `POST /rule-packs/{id}/preview`
   - Automations / Integrations: `DELETE /integrations/{provider}`, `POST /integrations/{provider}/sync`, `POST /integrations/{provider}/waitlist`; `PUT /automations/{key}/policy` also takes `action_type`, `level: null`, `paused`, `dismiss_suggestion`
   - Settings / Onboarding: `GET/PATCH /tenant`, `GET /users`, `POST /users/invite`, `PATCH /users/{id}`, `GET/PUT /approval-limits`, `GET/PUT /numbering-series`, `POST /exports`, `GET /country-packs`, `GET /billing`, `GET /audit?actor=`, multipart `POST /imports`; a `docs` ("Documentation") role next to §5's roles
4. **Live updates.** `lib/api/stream` opens `EventSource` on `/stream` in http mode; the mock rotates the Operations AI line every 4 s.

## Known gaps

- Not built because the design has no UI for them: undo after send, editing extracted document fields, re-running a document check, drag-and-drop between shipment stages, @-mentions in Purser.
- Some cross-links point at list pages because the target id doesn't exist in the mock (e.g. Purser's PI and COA links go to `/documents`).
- Small, deliberate departures from the design are listed in the PR description; most follow the product rules (no "I" outside Purser, colour = meaning only, nothing implies an automatic send).
