# Core patterns

The foundation every screen stands on: data, errors, language, formatting, permissions, AI gates, country packs,
live updates, theme and auth. Each section names the file and shows the code you write.

- [1. A domain module](#1-a-domain-module)
- [2. Errors, conflicts and idempotency](#2-errors-conflicts-and-idempotency)
- [3. Strings (i18n)](#3-strings-i18n)
- [4. Formatting](#4-formatting)
- [5. Permissions](#5-permissions)
- [6. AI gates](#6-ai-gates)
- [7. Country packs](#7-country-packs)
- [8. Live updates](#8-live-updates)
- [9. Theme, density and tokens](#9-theme-density-and-tokens)
- [10. Session and /me](#10-session-and-me)
- [11. Testing](#11-testing)

---

## 1. A domain module

`lib/api/<domain>/index.ts`. One file per domain to start; split into `mock.ts` / `fixtures.ts` when it grows.

### Call the backend by operationId

All 487 operations in `openapi.json` are callable by id, fully typed (path, query, body, response):

```ts
import { callOp, callOpWithMeta } from "@/lib/api/core/ops";

const page  = await callOp("list_parties", { query: { q: "noor", limit: 50 } });
const party = await callOp("get_party", { path: { party_id } });
const saved = await callOp("update_party", { path: { party_id }, body: { notes }, ifMatch: etagOf(party) });
const { data, etag } = await callOpWithMeta("get_party", { path: { party_id } });
```

Prefer path-style when it reads better: `api.get("/parties/{party_id}", { path: { party_id } })` (`lib/api/core/typed.ts`).
Types: `Schema<"PartyRead">`, `OpResult<"get_party">`, `QueryOf<"/parties">`, `RequestBody<"/parties", "post">`.

### Mock adapter

In mock mode (`NEXT_PUBLIC_API_MODE=mock`, the default) `callOp` runs the handler registered for the operation.
The http adapter is the typed call itself, so registering mocks is all a domain needs:

```ts
// lib/api/parties/mock.ts
import { defineMockOp } from "@/lib/api/core/ops";
import { createMockStore, mockResponse, fromNow, DAY } from "@/lib/api/core/mock";
import { emitMockStreamEvent } from "@/lib/api/stream";
import type { Schema } from "@/lib/api/core/typed";

type Party = Schema<"PartyRead">;

// Synthetic, global data; times relative to now.
const parties = createMockStore<Party>(() => [
  { id: "pty_01", legal_name: "Rhein Chemie Handel GmbH", country: "DE", version: 1, created_at: fromNow(-90 * DAY) /* … */ } as Party,
], { idPrefix: "pty", label: "Party" });

export function registerPartyMocks() {
  defineMockOp("list_parties", ({ query }) =>
    mockResponse(parties.page({ q: query?.q, searchIn: ["legal_name"], cursor: query?.cursor, limit: query?.limit, includeArchived: query?.include_archived })));
  defineMockOp("get_party", ({ path }) => mockResponse(parties.get(path.party_id)));
  defineMockOp("create_party", ({ body }) => {
    const row = parties.create({ ...body, archived_at: null } as never);
    emitMockStreamEvent({ type: "party.created", subject_type: "party", subject_id: row.id });
    return mockResponse(row);
  });
  defineMockOp("update_party", ({ path, body, ifMatch }) => mockResponse(parties.update(path.party_id, body as Partial<Party>, ifMatch)));
  defineMockOp("archive_party", ({ path, ifMatch }) => mockResponse(parties.archive(path.party_id, ifMatch)));
}
```

`createMockStore` gives you list/search/filter/pages, versioned updates (a stale `If-Match` throws the same
`ConflictError` as a real 412), archive/restore (editing an archived row throws `archived`), `reset()` for tests,
and deep copies on every read. `mockResponse` adds `NEXT_PUBLIC_MOCK_LATENCY_MS` of latency (0 in unit tests).
An operation without a mock fails with a clear "Not available in demo" error (501, code `mock_missing`).

An endpoint the screen needs that **isn't** in `openapi.json`: call the path you'd expect with `request()` and mark it:

```ts
// MOCK: GET /me/nav-counts not in openapi.json
navCounts: () => request<NavCounts>("/me/nav-counts"),
```

### Hooks

Screens never call `callOp` directly; they use hooks (`lib/api/core/hooks.ts`):

```ts
// lib/api/parties/index.ts
"use client";
import { useOp, useInfiniteOp, useOpMutation } from "@/lib/api/core/hooks";
import { registerPartyMocks } from "./mock";
registerPartyMocks();

export const useParty     = (party_id: string) => useOp("get_party", { path: { party_id } });
export const usePartyList = (query: QueryOf<"/parties">) => useInfiniteOp("list_parties", { query });   // .items .loadMore() .hasMore
export const useUpdateParty = () => useOpMutation("update_party");      // invalidates ["parties"] on success
export const useCreateParty = () => useOpMutation("create_party");      // Idempotency-Key reused on retry
```

Query keys come from the operation: `opKey("list_parties", { query })` → `["parties", "list_parties", { query }]`.
The first segment is the domain (first path segment), so `invalidateQueries({ queryKey: ["parties"] })` refreshes
everything about parties, and live events do exactly that.

QueryClient defaults (`lib/api/core/query-client.ts`): 15 s fresh, no focus refetch (the stream keeps data live),
only transient failures retry (network, 5xx, 429), mutations never retry on their own.

---

## 2. Errors, conflicts and idempotency

Every failed request throws an `ApiError` with a `kind` (`lib/api/core/errors.ts`). Branch on the kind, never the status:

| kind | when | show |
|---|---|---|
| `validation` | 400/422 | `err.fieldErrors` mapped onto fields (`{"legal_name": "…", "contacts.0.email": "…"}`) |
| `precondition_failed` | 412 | conflict dialog; `ConflictError.serverVersion` is the version on the server |
| `has_dependents` | 409 | archive dialog listing `err.dependents` |
| `archived` | 409 `subject_archived` | "Restore to edit" |
| `forbidden` / `costs_hidden` | 403 | no-access state / "Hidden for your role" |
| `ai_disabled` | 409 `ai_feature_disabled` | the manual path |
| `unauthenticated` | 401 | handled globally: the session-expired dialog |
| `network`, `server`, `unavailable`, `rate_limited` | — | retry affordance |

Copy comes from the catalogue (`common.errors.<kind>`), with the server's own words when they are written for people:

```ts
import { useErrorText, useErrorMeta } from "@/lib/i18n/errors";
const errorText = useErrorText();
toast(errorText(err), { tone: "block" });            // "Someone else changed this while you were editing…"
useErrorMeta()(err);                                  // ["Version 4 is the latest.", "Reference 01J…"]
```

Writes to versioned records always send `ifMatch: etagOf(record)` (`W/"<version>"`). POSTs carry an
`Idempotency-Key`; `useOpMutation` keeps one key per logical create until it succeeds, so a retry after a
network error creates the record once.

---

## 3. Strings (i18n)

Library: `next-intl`'s core (`createTranslator`, ICU MessageFormat, MIT) wrapped in `lib/i18n`. One catalogue per
namespace: `messages/en/<namespace>.json`. **Edit only your namespace.** Keys are type-checked against the English
file, so add the key first, then use it.

```json
// messages/en/parties.json
{
  "list": { "title": "Parties", "count": "{count, plural, one {# party} other {# parties}}" },
  "archive": { "confirm": "Archive {name}?", "help": "<b>Open work</b> keeps using it until you move it." }
}
```

```tsx
"use client";
import { useT } from "@/lib/i18n";

const t = useT("parties");
t("list.title");                              // "Parties"
t("list.count", { count: 3 });                // "3 parties"
t.rich("archive.help", { b: (c) => <strong>{c}</strong> });
```

Server components, metadata and route handlers:

```ts
import { getT } from "@/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT("parties");
  return { title: t("list.title") };
}
```

- Shared words (Save changes, Cancel, Not stated, Hidden for your role, errors, plurals) live in `common`.
- Locale: `ef_locale` cookie → the user's profile language (synced from /me) → `Accept-Language` → English. Missing keys fall back to English key by key, then to a readable version of the key; they never throw.
- `useSetLocale()(locale)` switches language (cookie + `router.refresh()`); `useLocale()`, `useDir()`.
- `<html lang dir>` is set by the root layout. Use logical utilities (`ms-2`, `pe-4`, `start-0`, `text-start`) and the `rtl:` variant for mirrored icons. Codes, references and amounts stay left-to-right (`.mono` is isolated LTR in RTL).
- Test with **en-XA** (accented + 30% longer: finds hard-coded strings and truncation) and **ar-XB** (English, right-to-left): set the `ef_locale` cookie.
- `pnpm check:strings [dir]` lists JSX text and text attributes that don't go through `t()` (report-only).

---

## 4. Formatting

`lib/format.ts` reads the locale context (UI locale, the workspace's format locale, the user's time zone), which
`/me` keeps current. Never call `toLocaleString` or do float maths for display.

```ts
import { formatMoney, formatMoneyCompact, formatBaseEquivalent, formatQuantity, formatDate, formatDateTime,
  formatTime, formatInZones, formatRelative, formatDuration, formatCountdown, countdownTone, formatConfidence } from "@/lib/format";

formatMoney({ amount: "12450", currency: "USD" });                         // "$12,450.00"
formatMoney({ amount: "12450", currency: "USD" }, { display: "code" });    // "12,450.00 USD"   (finance tables)
formatMoney({ amount: "-12.5", currency: "USD" }, { negative: "parens" }); // "($12.50)"
formatMoney({ amount: "1500", currency: "JPY" });                          // "¥1,500"  (ISO 4217 minor units)
formatMoney({ amount: "10.005", currency: "USD" });                        // "$10.005" (never rounded silently)
formatMoneyCompact({ amount: "420000", currency: "INR" });                 // "₹4.2L"
formatBaseEquivalent({ amount: "1037420", currency: "INR" }, "83.33", rateDate, { decimals: 0 }); // "₹10,37,420 at 83.33 on 28 Nov"
formatMoneyParts(m);                                                       // { amount, symbol, currency, negative } for custom layouts

formatQuantity({ value: "18.400", unit: "MT" });                           // "18.400 MT"
formatDate(iso);  formatTime(iso);  formatDateTime(iso, { zone: true });   // user's zone
formatTime(iso, "Asia/Kolkata");                                           // a port's zone
formatInZones(cutoff, port.timezone);                                      // { place: "1 Dec, 18:00 IST", viewer: "1 Dec, 13:30 CET", same }
formatRelative(iso);                                                       // "in 6 hr", "3 days ago" (absolute in the tooltip)
formatCountdown(dueIso, now);                                              // { text: "1d 4h", tone: "warn", missed: false }
countdownTone(dueIso, now);                                                // > 48 h "neutral", ≤ 48 h "warn", ≤ 6 h or missed "block"
formatConfidence(0.97);                                                    // "97% confident"
```

Exact arithmetic on decimal strings lives with its domain (`lib/api/orders/decimal.ts`, `lib/api/payments/money.ts`);
formatting accepts strings so nothing passes through a float.

---

## 5. Permissions

Permission names are the backend's (`Schema<"Permission">`: `master:write`, `trade:write`, `finance:read`,
`bank:reveal`, `records:archived`…). In http mode they come from `GET /me`; in mock mode from the demo role through
`lib/permissions-map.ts`, a copy of the backend's `app/core/permissions.py`.

```tsx
import { Can, usePermission, canSeeCosts, can } from "@/lib/permissions";

const canEdit = usePermission("master:write");           // false while /me loads
<Can permission="trade:write" fallback={<ReadOnlyNote />}>
  <Button>New shipment</Button>
</Can>
<Can permission={["finance:read", "trade:write"]} any>…</Can>
canSeeCosts(me.permissions);                              // supplier costs and margins
```

Hide actions a role can't take; where data is withheld show "Hidden for your role" (`common.values.hiddenForRole`).
The backend enforces every permission; hiding is courtesy, not security.

---

## 6. AI gates

```tsx
import { useAiFeature } from "@/lib/api/me";

const ai = useAiFeature("document_check");   // keys: Schema<"AIFeature">
if (!ai.enabled) return <ManualPath reason={ai.reason} manual={ai.manual} />;  // "AI is off for this workspace"
```

`useAiEnabled()` is the workspace switch; `useSetAiFeature()` turns one feature on/off (Settings › AI). Every AI
surface needs an AI-off state and test. In mock mode switch AI off with `setMockWorkspaceAi(false)` (tests), the
`ef_mock_ai=off` cookie, or `NEXT_PUBLIC_MOCK_AI=off`.

---

## 7. Country packs

Labels, ids and declarations follow the pack, never India by default.

```ts
import { packTerm, packCodeFor, registrationFields, taxIdFields } from "@/lib/packs";
import { useCountryPacks, useCountryPack, useRegistrationTypes } from "@/lib/api/me";

packTerm("IN", "exportDeclaration");   // "Shipping bill"
packTerm("US", "exportDeclaration");   // "EEI"
packTerm("DE", "exportDeclaration");   // "Export declaration (MRN)"  (EU members use the EU pack)
packTerm(country, "taxId", pack);      // from loaded metadata when you have it

const { data: types } = useRegistrationTypes(company.country);
const fields = registrationFields(types?.types ?? [], { required: ["IEC"] });   // PackForm renders these
```

`useCountryPacks()` gives the home pack and enabled packs; `useCountryPack(code)` the metadata (tax ids,
declarations, registrations, programmes, realisation and remittance rules).

---

## 8. Live updates

One connection per tab to `GET /stream` (`lib/api/stream`), opened once signed in. Each event invalidates the
queries it affects; you only add rules for derived data.

Defaults: the event's subject type maps to its domain (`shipment` → `["shipments"]`), plus the record's history,
files, comments and tasks; approvals and tasks also refresh nav counts.

```ts
import { registerStreamInvalidation, registerStreamAttention, useStreamEvent, useStreamState, emitMockStreamEvent } from "@/lib/api/stream";

// at module load in lib/api/<domain>/index.ts
registerStreamInvalidation("document.", (e) => [["shipments", "detail", e.payload.shipment_id as string]]);
registerStreamAttention("task.assigned", (e) => ({ text: t("tasks.assignedToYou"), href: `/tasks/${e.subject_id}` }));

useStreamEvent("shipment.", (e) => flashRow(e.subject_id));  // live pulse
const state = useStreamState();                              // "open" | "reconnecting" | "offline" | …

// mock adapters: after a mutation, tell other screens
emitMockStreamEvent({ type: "shipment.updated", subject_type: "shipment", subject_id: id });
```

The client uses fetch (bearer and `X-Tenant-Id` headers), resumes with `Last-Event-ID`, backs off with jitter,
pauses offline, and refetches everything on `stream.reset`. Attention toasts are only for things that need a person.

---

## 9. Theme, density and tokens

`<html>` carries `data-theme` (light/dark), `data-theme-pref` (system/light/dark), `data-density`
(comfortable/compact) and `dir`. A head script applies them before first paint.

- Colours: `bg-canvas`, `bg-panel`, `bg-subtle`, `bg-sunken`, `border-hairline`, `border-line`, `text-ink` … `text-ink-6`,
  `bg-action` / `text-on-action`, `bg-ink` / `text-on-ink`, status `block|warn|ok` with `-ink`, `-tint`, `-line`. Dark mode
  redefines the same variables, so token classes need no `dark:`. Use `dark:` only where a token can't express it.
- Never `bg-white`/`text-white`/hex: use `bg-panel`, `text-on-ink`, `text-on-action`, `text-on-status`.
- Type scale: `text-display` 28/34, `text-title` 20/28, `text-heading` 16/24, `text-body` 14/20, `text-body-strong`,
  `text-small` 13/18, `text-caption` 12/16, `text-code` (with `mono`), `eyebrow` (the only uppercase), `tabular`.
- Density: table rows `h-row` (44 / 36 px), cells `px-cell py-cell-y`; `compact:` variant for anything else.
- Depth: `shadow-raise` (cards), `shadow-lift` (popovers, drawers), `shadow-overlay` (dialogs). Radius: `rounded-panel`
  14, `rounded-card` 12, `rounded-control` 8, `rounded-chip` 6.
- Motion: `animate-up`, `animate-fade`, `animate-pop` (popovers), `animate-drawer` (RTL-aware), `animate-sheet`,
  `animate-live-once`, `stagger` (set `--i`), `skeleton`; default transitions use `--ease-out-expo`. Reduced motion is respected globally.
- Surfaces: `glass` (top bar over content), `glass-panel`, `focus-ring` (composite inputs), `ring-ai` / `bg-ai` / `text-ai` (AI only).
- Layout: `w-sidebar` 248, `w-sidebar-collapsed` 64, `h-topbar` 56, `max-w-content` 1440, `w-drawer-sm|md|lg`; breakpoints `shell:` 900, `wide:` 1280, `ultra:` 1680.

```tsx
import { useTheme } from "@/lib/theme";
const { theme, resolvedTheme, density, setTheme, setDensity } = useTheme();
```

---

## 10. Session and /me

```tsx
import { useSession } from "@/lib/auth";
import { useMe, useWorkspaces, useUpdateMe, useNavCounts } from "@/lib/api/me";

const { status, signOut } = useSession();      // "loading" | "signed-in" | "signed-out" | "expired"
const { data: me } = useMe();                  // full_name, role, permissions, tenant (base currency, zone, locale…)
```

- Provider: Clerk when `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is set, otherwise the demo sign-in at `/sign-in` with the
  backend's seeded people (`demo_owner`, `demo_admin`, `demo_ops`, `demo_ops2`, `demo_sales`, `demo_purchasing`,
  `demo_finance`, `demo_viewer`; bearer `fake:org_demo_meridian:<subject>`).
- `proxy.ts` protects every non-public path. In mock mode a visitor without a session is signed in as `demo_owner`;
  in http mode they go to `/sign-in?next=…`.
- A 401 from any call opens the session-expired dialog (the page stays behind it). Listen with
  `onSessionExpired(fn)` or the `ef:session-expired` window event (e.g. to keep a draft).
- `MeSync` applies /me once loaded: `X-Tenant-Id`, the user's and workspace's zones, the workspace's format locale and
  base currency, and the profile language.
- To act as another role in a test: `setCurrentDemo("demo_viewer")` (unit) or the `ef_demo_subject` cookie (e2e).

---

## 11. Testing

- Unit tests run in mock mode with 0 ms latency. Wrap hooks in a fresh `QueryClientProvider`; `useT` works without a
  provider (English).
- Reset state between tests: `store.reset()`, `resetMockGates()`, `setCurrentDemo(null)`, `setApiMode(null)`.
- e2e: `PORT=<port> pnpm dev`, then `E2E_BASE_URL=http://localhost:<port> pnpm exec playwright test tests/e2e/<you>.spec.ts`.
  Set cookies for theme (`ef_theme=dark`), density (`ef_density=compact`), locale (`ef_locale=ar-XB`) and role
  (`ef_demo_subject=demo_viewer`) to cover dark, compact, RTL and permission states. See `tests/e2e/f0-core.spec.ts`.
