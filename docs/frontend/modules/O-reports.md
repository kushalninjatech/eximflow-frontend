# O — Reports

*Module spec for screen group O (plan §10), 2 Dec 2026. Owner: `fe/reports`. The stage-2 build checklist: every screen with its purpose, layout, data, interactions, states, roles, AI twin, global notes and acceptance. Read with [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §3.5 (data display), §5.1 and §5.9 (list page, export), §6 (AI), §7 (global), §12 (done), the backend's `SCREEN_INVENTORY.md` group O, `API_PLAN.md` §14 and `openapi.json`, and [frontend-patterns.md](../../frontend-patterns.md).*

| ID | Screen | Type | Route | Phase | Built in |
|---|---|---|---|---|---|
| RPT-01 | Reports (catalogue, saved views, dashboards) | Page | `/reports` | C7 | stage 2 |
| RPT-02 | Report viewer (generic) | Page | `/reports/[key]` | C7 | stage 2 |
| RPT-03 | Order book | Page | `/reports/order-book` | C7 | stage 2 |
| RPT-04 | Shipment register | Page | `/reports/shipments` | C7 | stage 2 |
| RPT-05 | Pending documents | Page | `/reports/pending-documents` | C7 | stage 2 |
| RPT-06 | Receivables ageing | Page | `/reports/ageing` | C7 | stage 2 |
| RPT-07 | Realisation pending | Page | `/reports/realisation` | C7 | stage 2 |
| RPT-08 | Incentives pending | Page | `/reports/incentives` | C7 | stage 2 |
| RPT-09 | Export register | Page | `/reports/export-register` | C7 | stage 2 |
| RPT-10 | LC register | Page | `/reports/lc` | P1 | stage 2 |
| RPT-11 | Sales analysis | Page | `/reports/sales` | P1 | stage 2 |
| RPT-12 | Margin by shipment | Page | `/reports/margin` | P1 | stage 2 |
| RPT-13 | Freight and logistics cost | Page | `/reports/freight` | P1 | stage 2 |
| RPT-14 | Licence obligations | Page | `/reports/licences` | P1 | stage 2 |
| RPT-15 | Schedule report | Dialog (+ list page) | `?schedule=new` on any report; list at `/reports/schedules` | P1 | stage 2 |
| — | Dashboard | Page | `/reports/dashboards/[id]` (default dashboard on `/reports`) | C7 (owner dashboard, Build Map #171) | stage 2 |

i18n namespace: `reports` (`messages/en/reports.json`, already filled: catalogue, per-report titles, columns, filters, group-bys, statuses, presets, viewer, views, export, schedule, dashboard, AI). Screen id in a comment at the top of each screen component. Navigation: `components/shell/nav.ts` already has `/reports` (RPT-01) under *Insights*; the report pages are children of it (breadcrumb *Reports › Order book*), not separate nav items.

**Architecture in one line:** every report page (RPT-03…14) is the generic viewer (RPT-02) with the report's key; the server (or mock) owns columns, filters, group-bys, totals and the default chart, so a new report needs only catalogue strings. Dedicated routes exist for linking and for the few per-report touches listed below (header facts, chart kind, special cells).

---

## Data layer (built in stage 1)

All under `lib/api/reports/` (owned by `fe/reports`). Screens import hooks from `@/lib/api/reports/hooks` and logic/types from `@/lib/api/reports`.

| File | What |
|---|---|
| `types.ts` | Contract types for the endpoints not yet in openapi.json (`ReportDefinition`, `ReportCatalogueEntry`, `ReportQuery`, `ReportResult`, `ReportRow`, `ColumnTotal`, `ReportGroup`, `ReportView(State)`, `ReportExportJob`, `ReportSchedule`, `ScheduleRun`, `Dashboard`, `DashboardWidget`, `ReportAskResult`, `ReportSummary`). Contract types that exist are aliased (`SavedViewRead`, `ExportRead`, `AgeingReport`, `FxRateSource`, `SavedViewScope`). |
| `catalogue.ts` | The 12 report definitions (columns with type, aggregate, sensitivity, pack term; filters; group-bys; default sort; default chart; permissions; packs; formats) and route helpers `reportHref`, `reportKeyFromRoute`. |
| `logic.ts` | Pure logic the screens need (table below). |
| `pipeline.ts` | `runPipeline(def, rows, query, ctx)`: declared-filters-only filtering, search, role-hidden columns, sort (only visible sortable columns), default/explicit grouping with subtotals, totals over all rows, cursor pages. Used by the mock server and by the http ageing adapter. |
| `ageing.ts` | RPT-06 on the real `payments_ageing`: `buildAgeingReport` (mock: the backend's `AgeingReport` from invoices), `ageingToRows` (both modes: one row per buyer × currency, base at the report's rates, inverse rates, withheld amounts). |
| `engine.ts` | The mock reports server: row builders per report from the synthetic dataset, base conversion with the rates it used, pack realisation periods (`REALISATION_DAYS`), sales period comparison, margin cost breakdown (`marginOf`). |
| `fixtures.ts` | One coherent synthetic book of business: 14 buyers in DE, AE, BR, KE, VN, US, GB, JP, MA, SG, ZA, PE, EE, CH (EUR, USD, GBP, JPY, CHF — CHF deliberately has no rate), 10 products with HS codes, 30 orders, ~36 shipments, invoices, declarations, BLs, documents, incentive claims, 7 LCs, 5 licences. Dates relative to now. |
| `insights.ts` | `reportHighlights(result)` (findings with evidence rows), `interpretQuestion(question)` (mock of "Ask in words"), `MAIN_DATE_FILTER` per report. |
| `views.ts` | Saved report views on the real `/saved-views` operations. |
| `api.ts` · `http.ts` · `mock.ts` · `index.ts` | `ReportsApi` interface, the http adapter (typed ops + `// MOCK:` paths), the mock adapter with the backend's rules, and `reportsApi` (adapter chosen per call by `getApiMode()`). |
| `hooks.ts` | TanStack Query hooks (table below). |
| `stream.ts` | Live-update rules registered with F0's stream registry on import. |

### Endpoints

| Use | Operation / path | In openapi.json | Adapter |
|---|---|---|---|
| Catalogue | `GET /reports` | **no** — `// MOCK: GET /reports` | `reportsHttp.catalogue` |
| Run a report | `GET /reports/{key}?<filter>=…&<range>_from=…&<range>_to=…&group_by&sort&q&rate_source&cursor&limit` | **no** — `// MOCK:` | `reportsHttp.run` (query string from `reportQueryToParams`) |
| Receivables ageing (RPT-06) | `payments_ageing` `GET /payments/ageing?group_by=buyer&currency&rate_source&cursor&limit` → `AgeingReport` | yes (x-screens AGE-01, RCP-01/02, **RPT-06**) | `ageingOverHttp`: all pages → `ageingToRows` → `runPipeline` |
| Order fulfilment drill-in (RPT-03 row) | `get_sales_order_fulfilment` `GET /orders/sales-orders/{id}/fulfilment` | yes (x-screens **RPT-03**, SO-02b) | sales module's hook (drill-in opens SO-02b) |
| Export a report | `POST /exports {report, format: xlsx\|csv\|pdf, filters, columns, saved_view_id}` | `create_export` exists (x-screens IMX-03, **RPT-02**) but `ExportCreate` has no `report` and no `pdf` — `// MOCK:` body | `reportsHttp.startExport` |
| Export status / download | `get_export` `GET /exports/{export_id}` | yes | `reportsHttp.getExport` |
| Saved report views | `list_saved_views` · `create_saved_view` · `update_saved_view` · `delete_saved_view` with `page = "report:<key>"` | yes (x-screens **RPT-02**); the `ViewPage` enum doesn't list `report:*` yet (cast; API_PLAN says reuse with `page=report:<key>`) | `views.ts` |
| Schedules | `GET/POST /report-schedules` · `GET/PATCH/DELETE /report-schedules/{id}` · `POST …/{id}/pause`, `/resume`, `/send-now`, `/restore` · `GET …/{id}/runs` | **no** — `// MOCK:` each | `reportsHttp.*Schedule*` |
| Approve / reject a schedule with outside recipients | `approve` `POST /approvals/{approval_id}/approve {allow_similar:false}` · `reject` `POST /approvals/{approval_id}/reject {reason}` | yes | `reportsHttp.approveSchedule/rejectSchedule` (then re-read the schedule) |
| Dashboards | `GET/POST /dashboards` · `GET/PATCH/DELETE /dashboards/{id}` · `POST /dashboards/{id}/restore` | **no** — `// MOCK:` each (owner dashboard API is backend `money-gaps`/B3B, Build Map #171) | `reportsHttp.*Dashboard*` |
| AI: ask in words | `POST /reports/ask {question}` | **no** — `// MOCK:` (AG2 "questions answered as reports") | `reportsHttp.ask` |
| AI: findings | `POST /reports/{key}/summary {query}` | **no** — `// MOCK:` | `reportsHttp.summary` |

### Hooks

| Hook | Key | Notes |
|---|---|---|
| `useReportCatalogue()` | `["reports","catalogue"]` | 5 min fresh |
| `useReportDefinition(key)` | (from catalogue) | `{ data: entry, baseCurrency, homePack }` |
| `useReport(key, query, {limit})` | `["reports","data",key,query]` | Cursor list: `items`, `first` (totals, groups, hidden columns, rates, as_of), `loadMore`, `hasMore`. `query.group_by` omitted = report default; `null` = no grouping |
| `useReportPreview(key, query)` | `["reports","data",key,"preview",query]` | One page, keeps previous data (widgets, previews) |
| `useReportSummary(key, query, enabled)` | `["reports","summary",key,query]` | AI findings, fetched on demand |
| `useAskReport()` | mutation | AI "Ask in words" |
| `useReportExport({intervalMs})` | — | `start(req, {onQueued,onReady,onFailed})`, polls `getExport` (1 s → 2.5 s, 2 min cap), one Idempotency-Key per export |
| `useReportViews(key)` · `useCreateReportView(key)` · `useUpdateReportView(key)` · `useDeleteReportView(key)` | `["saved-views","report",key]` | update/delete optimistic with rollback (412 / 409 has_dependents) |
| `useSchedules(q)` · `useSchedule(id)` · `useScheduleRuns(id)` | `["report-schedules",…]` | cursor lists |
| `useCreateSchedule` · `useUpdateSchedule` (optimistic) · `usePauseSchedule` / `useResumeSchedule` (optimistic status) · `useApproveSchedule` · `useRejectSchedule` · `useSendScheduleNow` · `useArchiveSchedule` (optimistic removal) · `useRestoreSchedule` | | If-Match from the record's `version`; approvals invalidate `["approvals"]` |
| `useDashboards` · `useDashboard(id)` · `useCreateDashboard` · `useUpdateDashboard` (optimistic, widgets reorder) · `useArchiveDashboard` (optimistic) · `useRestoreDashboard` | `["dashboards",…]` | |
| `useWidgetData(widget, viewState, {now,timeZone,fiscalStartMonth})` | preview keys | `{ query, current, previous }`; `previous` only for KPI with `compare: "previous_period"` |
| `patchCached(qc, prefixes, id, fn)` | — | helper: patches infinite pages, arrays and details |

### Logic (`lib/api/reports/logic.ts`)

| Area | Functions |
|---|---|
| Exact decimals | `sumExact`, `subExact`, `mulAmount`, `ratio`, `changeRatio`, `marginRatio`, `convertAmount` (rounds to the target's ISO minor units), `currencyScale`, `compareExact`, `sumByCurrency`, `sumByUnit` |
| Dates | `localDate(instant, zone)`, `daysBetween`, `addDays`, `monthKey`, `quarterKey(date, fiscalStartMonth)`, `datePreset(preset, now, zone, fiscalStart)` (`DATE_PRESETS`), `previousPeriod`, `samePeriodLastYear`, `inRange` |
| Ageing / deadlines | `ageingBucket(daysPastDue)`, `bucketTone`, `delayDays`, `deadlineState(deadline, today, warnDays, blockDays)` |
| Columns / roles | `canSeeColumn`, `splitColumns`, `reportAvailability`, `shownColumns(columns, chosen)` |
| Filters / URL | `isFilterSet`, `normaliseFilters`, `reportQueryToParams`, `paramsToReportQuery`, `filterChips`, `viewStateToSearchParams`, `searchParamsToViewState`, `viewStateToQuery` |
| Saved views | `reportViewPage`, `defaultViewState`, `viewStateToSavedView`, `savedViewToReportView`, `isViewDirty` |
| Table | `compareCells`, `sortRows`, `columnTotal`, `computeTotals`, `groupRows`, `orderByGroups`, `singleMoney` |
| Charts | `resultPoints(result, spec)`, `chartData(points, {top, chronological, seriesOrder, otherLabel})` (top-N + "Other", ≤ 8 series, stable entity order), `stableSeriesOrder`, `plotValue`, `cellDecimal`, `cellLabel`, `kpi(current, previous)` |
| Schedules | `validateSchedule`, `classifyRecipients`, `needsApproval`, `addsExternalRecipient`, `scheduleTransition`, `nextRunAt(cadence, after)`, `zonedInstant`, `zoneOffsetMs`, `isValidTimeZone`, `MAX_RECIPIENTS` |
| Dashboards | `validateDashboard`, `moveWidget`, `widgetQuery`, `MAX_WIDGETS` |
| Export | `exportGuard(def, format, rows, columns)` (`PDF_MAX_ROWS` 2000, `PDF_MAX_COLUMNS` 14), `exportFileName` |

### Mock-mode rules (mirroring what the backend will enforce)

- **Run:** 403 `forbidden` without the report's `requires`; 404 `pack_not_enabled` when no enabled pack has the report (realisation: IN, BD, LK, PK, NG, EG; incentives and licences: IN); columns with `sensitivity: finance` dropped without `finance:read`, `cost` dropped without `finance:read`/`trade:write` (never sent, listed in `hidden_columns`, not sortable, not in exports); totals and groups over all matching rows; unknown filters/values dropped; base-currency amounts at the rates listed in `rates`; currencies without a rate in `missing_rates` with `null` base amounts (excluded from base totals). Realisation shows pending declarations unless the status filter asks for `realised`.
- **Export:** PDF ≤ 2,000 rows and ≤ 14 columns (422 with `code`), nothing to export → 422 `nothingToExport`; the file holds exactly the visible columns; job `queued → running → ready` with a signed `download_url` (mock: a CSV data URL).
- **Saved views:** stored through F0's saved-views mock; deleting a view used by a schedule or a dashboard widget → 409 `has_dependents` listing them.
- **Schedules:** 422 field paths (`name`, `cadence.time`, `cadence.weekdays`, `cadence.day_of_month`, `recipients.0.email`, `target.saved_view_id`…); recipients classified against workspace members; any outside recipient → `pending_approval` with an `approval_id` (rule 4); adding an outside recipient later re-opens the approval, removing them all re-activates; editing a rejected schedule asks again; `active ↔ paused` only (409 `invalid_transition`); "Send now" only when active or paused (409 `approval_pending`); writes need If-Match (428 without, 412 stale with `current_version`); only the creator or `tenant:manage` edits/pauses/archives (403); approve/reject need `approvals:decide`; reject needs a reason; archive/restore (restored = paused); `include_archived` needs `records:archived`; people see schedules they created or receive, managers see all; Idempotency-Key replays a create.
- **Dashboards:** ≤ 12 widgets; each widget's report must exist, KPI/chart measure must be a numeric column (or `count`), group-by must be the report's; names unique per scope; team dashboards and the default need `tenant:manage`; one team default; personal dashboards are invisible to others (404); If-Match on writes; archiving a dashboard a schedule emails → 409 `has_dependents`.
- **AI:** `ask` and `summary` need the Purser AI feature (409 `ai_feature_disabled` → `kind: "ai_disabled"`).
- **Session:** person, role, workspace (base currency, zone, home pack, fiscal year start), enabled packs and AI switch from F0's demo sign-in and /me mock; tests override with `reportsMock.configure({ permissions, baseCurrency, enabledPacks, ai, exportRunMs })` and `resetReportsMock()`.

### Live updates

`registerReportsStream()` (on import): `shipment.`, `booking.`, `container.`, `sales_order.`, `quotation.`, `invoice.`, `payment.`, `document.`, `letter_of_credit.`, `realisation_certificate.`, `inward_remittance.`, `incentive.`, `customs_declaration.`, `licence.`, `fx_rate.` → `["reports","data"]`, `["reports","summary"]`; `report_schedule.` → `["report-schedules"]`, catalogue; `dashboard.` → `["dashboards"]`; `saved_view.` → `["saved-views"]`, catalogue; `export.` → `["reports","exports"]`. The viewer shows a quiet "Updated just now" pulse on refetch (`useStreamEvent`), never a toast.

---

## Shared building blocks for every report page

Built once in `components/reports/`:

| Part | What | Uses |
|---|---|---|
| `ReportViewer` | The whole RPT-02 screen for a `key` | everything below |
| `ReportHeader` | Title, description (one line, muted), "As of 2 Dec · IST" (`as_of`, `time_zone`), saved-view menu, actions: **Export** (primary on desktop), **Schedule**, more (Copy link, Save view as…, Print) | `PageHeader` (F0 shell), `SavedViewsMenu`-style menu |
| `ReportFilterBar` | One row above table and chart (dataviz rule): typed filter controls from `definition.filters` (date range with `DATE_PRESETS` fiscal-aware, enum multi-select, party picker by role, country/currency/port pickers, text with prefix match for HS, boolean toggles), search, **Group by** select (+ "No grouping"), column picker, show Table · Chart · Both (`Segmented`) | `FilterBar` look from F0 patterns; `filterChips`; pickers from `components/ui/pickers` |
| `ReportChart` | The default chart from `definition.chart` or the view's chart; data via `resultPoints` → `chartData`. Kinds: `bar`/`stacked_bar`/`line` (F0 `BarChart`/`LineChart`), `hbar` (ranked horizontal bars, one hue), `segmented` (≤ 6 parts), `meter_list` (licences), `diverging_bar` (margin variance: two poles, neutral midpoint) | `components/ui/chart` (lazy) |
| `ReportTable` | `DataTable` with columns built from `result.columns`: cell renderer per `ColumnType` (below), pinned reference column, sticky header, group headers with counts and subtotals, footer totals, infinite scroll (`loadMore`), row tone marker, row click → `row.href` | `DataTable`, `MoneyText`, `DateText`, `TotalText`, `HiddenForRole` |
| `ReportTotals` | Footer: per-currency FC totals stacked (never converted), base total with the rate note ("at reference rates of 1 Dec"), `missing_rates` banner | `formatMoney`, `formatBaseEquivalent` |
| `ReportExportMenu` | XLSX / CSV / PDF (only `definition.formats`), "Columns as shown, filters applied", disabled reasons from `exportGuard`, toast flow from `useReportExport` | `useExportWithToasts` look |
| `ScheduleDialog` (RPT-15) | See RPT-15 | |
| `AskReport` | AI twin input (catalogue and viewer) | `AiMark`, `Confidence` |
| `ReportFindings` | AI findings strip (`useReportSummary`) with evidence: clicking a finding highlights its rows | `AiLabel`, `Confidence` |

**Cell rendering by `ColumnType`:** `ref` → mono `RefChip` (copy + open `row.href`); `party` → `PartyChip` with flag (`country` may be "" from the ageing endpoint: no flag); `person` → avatar + name; `country` → flag + name; `port` → UN/LOCODE in mono with the port name on hover; `date` → `formatDate` (absolute; relative on hover where useful); `datetime`/`deadline` → `formatCountdown` with tone (`deadlineState` for date-only deadlines: > 30 d neutral, ≤ 30 d warn, ≤ 7 d or missed block; licences use 90/30); `money` → amount tabular + muted ISO code (`display: "code"` in finance tables, negatives in parentheses); `money_base` → base currency, rate + date in tooltip; `quantity` → value + unit; `number`/`days` → tabular; `percent` → ratio string ×100 via `formatPercent` (no float maths for values people compare: format the decimal string); `status` → `StatusLabel` with label from `reports.status.*` (documents: `reports.documents.*`, schemes `reports.schemes.*`, licence types `reports.licenceTypes.*`), tone by meaning; `tracks` → four-lane pips (Ops · Documents · Money · Regulatory, plan §3.5); `boolean` → check/dash with text for screen readers. `null` → "Not stated"; hidden column → "Hidden for your role" in the header area, not per cell.

**Phone (< 900 px):** filter bar collapses to a "Filters (3)" button opening a full-screen sheet; chart above, then rows as cards (pinned column as title, 3–4 key cells, tone marker); totals in a sticky footer card; Export/Schedule in the sticky bottom action bar; group headers become section headers with their subtotal. No horizontal page scroll at 360–430; the table on tablet scrolls inside its box with the pinned column fixed.

**Monitor/TV:** content max width 1440 centred; chart and table side by side at ≥ `wide:` 1280 when `show = both` and the table has ≤ 7 visible columns, otherwise chart above.

**States (every report page):** loading = header + filter bar real, chart skeleton of the same height, `TableSkeletonRows`/cards; empty = "Nothing matches these filters" + Clear filters (never a blank chart: the chart area shows the empty line drawing); error = `ErrorPanel` with retry; 403 = `NoAccess` naming the permission; pack not enabled (404 `pack_not_enabled`) = full-page note "This report applies to India only" with a link back to the catalogue; cost/finance-hidden = header note "3 columns hidden for your role" (`hidden_columns`) and KPI tiles that read "Hidden for your role"; missing rates = warn banner; offline = F0 banner, last data stays visible; refetching = chart dims (`refetching` prop), table keeps rows; AI off = Ask/Findings disappear (manual path is the same viewer); conflict (412) only on view/schedule/dashboard writes (`ConflictDialog`).

**Keyboard:** `/` focuses search, `F` opens filters, `G` group-by, `E` export menu, `S` save view, `J/K` rows, `Enter` opens row, `?` shortcuts. Every control reachable by Tab in reading order; the chart has its table view (F0 charts provide it).

---

## RPT-01 Reports (`/reports`)

**Purpose.** The owner's front door to numbers: open the team dashboard, find a report, reopen a saved view, see what's scheduled. Replaces Excel MIS packs.

**Layout.** PageHeader "Reports" + subtitle, actions: **Ask in words** (AI, if on), **New dashboard**. Then:
1. **Dashboard strip:** the team default dashboard (`useDashboards` → `is_default`) rendered inline (see Dashboard), with a dashboard switcher (team + mine) and "Open full screen".
2. **Catalogue** grouped by category (Sales, Shipments, Money, Compliance; `reports.catalogue.categories`): a card per report: title, description, a P1 chip only in dev, counts ("2 saved views", "Sent on 1 schedule"), hidden-columns note. Unavailable reports (`available:false`) are shown dimmed with the reason (`unavailable_reason`) only when `forbidden`; `pack_not_enabled` reports are hidden entirely (global: a German importer never sees "Realisation pending"). Search filters cards client-side.
3. **Saved views** list: every view across reports the person sees (one `useReportViews` per visible report, or a single `list_saved_views` without page filter in stage 2 if the backend allows), grouped by report, with scope chip (Only me / Team), last updated; click → `/reports/<route>?view=<id>`.
4. **Scheduled** summary: next 5 sends (`useSchedules`), "Waiting for approval" count → `/reports/schedules?status=pending_approval`.

**Data.** `useReportCatalogue`, `useDashboards`, `useReportViews`, `useSchedules`.

**Interactions.** Card click → dedicated route. ⌘K registers "Open report: …" for each available report. Ask in words → AskReport sheet (AI twin).

**States.** Loading skeleton grid of 12 cards; error panel; no saved views → "Save a view from any report to find it here"; no schedules → one line + "Schedule a report".

**Roles.** Everyone with `trade:read` (viewer included). Viewers see finance reports with amounts hidden (catalogue shows the note). New dashboard: team scope only for `tenant:manage` (owner/admin); others create personal dashboards.

**AI twin.** "Ask in words" (`useAskReport`): text input → shows the reading ("Read as: Receivables ageing, overdue only") with confidence (`formatConfidence`) and up to two alternatives; **Open this report** navigates with the query in the URL (`viewStateToSearchParams`). Never runs anything else. AI off → the button is gone; the catalogue is the manual path.

**Global.** Report titles fixed; realisation/incentives/licences only where packs have them; the base currency and fiscal year come from the workspace.

**Acceptance.** Owner opens /reports, sees the default dashboard and 12 reports; switching to the Nordhafen workspace hides realisation, incentives and licences; viewer sees "columns hidden for your role" on Receivables ageing; keyboard: Tab to a card, Enter opens it.

## RPT-02 Report viewer (`/reports/[key]`)

**Purpose.** Any report: filter, group, chart, table, totals, export, save view, schedule. All RPT-03…14 pages are this screen.

**Layout.** ReportHeader → ReportFilterBar → (AI findings strip, collapsed by default) → ReportChart → ReportTable → ReportTotals. `[key]` resolves with `reportKeyFromRoute(segment)`; unknown key → `not-found`.

**Data.** `useReportDefinition(key)` for filters/group-bys/chart; `useReport(key, viewStateToQuery(state))` for rows/totals/groups. URL holds the state: `searchParamsToViewState(def, searchParams)` on load, `viewStateToSearchParams` on change (`router.replace`, debounced 250 ms for search). `?view=<id>` loads a saved view (`useReportViews` → `state`) and marks dirty with `isViewDirty`.

**Interactions.**
- Filters change → refetch (keep previous page dimmed). Date presets fiscal-aware (`datePreset(…, fiscal_year_start_month)` from /me tenant).
- Group by → group headers with count + subtotals; chart switches to that dimension when the chart's dimension was a group.
- Column picker → `state.columns` (order + visibility, pinned stays first; `shownColumns`).
- Sort by header click (only `sortable` visible columns; server default otherwise).
- Save view → dialog (name, scope Only me / Team) → `useCreateReportView`; Save changes → `useUpdateReportView` (If-Match); Delete → confirm; 409 has_dependents → `ArchiveDialog`-style list ("Monday order book", "Owner overview") with links.
- Export → ReportExportMenu (formats by definition; disabled with reason from `exportGuard` using `first.total_count` and visible column count) → toast "Preparing Order book…" → "Download".
- Schedule → RPT-15 dialog prefilled with this report and current view (saving the view first if dirty: "Save the view to schedule it").
- Row click → record (`row.href`); ⌘-click opens a new tab.
- Chart bar click → adds that dimension as a filter (drill-down) when the dimension is a filter key.

**States.** As in "Shared building blocks". Also: group with an empty key → "Not stated" group last.

**Roles.** Columns hidden per `hidden_columns`; export never includes them; scheduling needs `trade:read`; saving team views — the contract doesn't restrict it today; if the backend adds a rule, hide the Team option without `settings:manage`.

**AI twin.** "Summarise with AI" → `useReportSummary` (findings with tone, each with "Show the rows" evidence highlighting `row_ids` in the table and scrolling to the first). Findings carry the AI mark and confidence. AI off → hidden; the deterministic totals and tones remain.

**Global.** Base-currency columns show the workspace base (INR for Meridian, EUR for Nordhafen); rates note with source and date; money in FC totals per currency; pack terms in column headers (`column.pack_term` → `packTerm(homePack, term)`: "Shipping bill"/"EEI"/"Export declaration (MRN)"; certificate column "e-BRC" vs generic "Proceeds certificate"); dates in the workspace zone; RTL mirrors the table and chart axes, numbers stay LTR.

**Acceptance.** Filter order book to Delayed + Germany, group by buyer, save as team view, reload with `?view=` → same state; export XLSX downloads; PDF with 15 columns is disabled with the reason; ⌘K → "Order book" opens; phone 390: cards, sticky Export.

## RPT-03 Order book (`/reports/order-book`)

**Purpose.** What's sold but not shipped: balance quantity and value per order line, and how late.
**Columns.** Order (ref → `/sales-orders/{id}`), Buyer, Product, Ordered, Shipped, Balance (quantities with unit), Shipped % (hidden by default), Balance value (FC), Balance value (base), Promised ship date, Delay (days, max in totals), Salesperson, Status (Confirmed, Part shipped), Order date (hidden).
**Filters.** Buyer, Buyer country, Salesperson, Status, Promised date range, Delayed only, Currency. **Group by** buyer, product, salesperson, country, promised month. **Sort** default `-delay_days`.
**Chart.** Ranked horizontal bars of balance value (base) by buyer, top 8 + Other, one hue.
**Header facts (dedicated page).** Open balance (base), lines delayed (count, warn tone), oldest delay.
**Row tone.** Delay > 14 days block, > 0 warn.
**Drill-in.** Row → SO-02b fulfilment (`get_sales_order_fulfilment`, sales module).
**Acceptance.** Balance = ordered − shipped for every row (exact decimals); "Delayed only" shows only rows with delay > 0; totals per unit (MT, PCS) never summed across units.

## RPT-04 Shipment register (`/reports/shipments`)

**Purpose.** Every shipment with dates, tracks and exceptions — the register customs auditors and owners ask for.
**Columns.** Shipment (ref), Buyer, Phase (Planning … On hold), Tracks (four lanes), POL, POD (LOCODE), Mode, Carrier, ETD, ETA, Sailed (hidden), Containers, Exceptions, Value (FC), Value (base), Owner (hidden).
**Filters.** Phase, ETD range, Buyer, Destination country, Carrier, Mode, With exceptions. **Group by** phase, buyer, carrier, country, ETD month. **Sort** `etd`.
**Chart.** Stacked bars: shipments per ETD month by phase (phases in their declared order, colours follow the phase, ≤ 6 series).
**Row tone.** Exceptions > 1 block, 1 warn.
**Acceptance.** Phase filter + ETD range combine; tracks render as four labelled lanes; row opens the shipment.

## RPT-05 Pending documents (`/reports/pending-documents`)

**Purpose.** Which required documents aren't ready, who owns them and when they're due.
**Columns.** Shipment, Document (type label), Status (Missing, Draft, In review, Rejected), Owner, Deadline (countdown, zone of the workspace; the shipment's port zone on hover where known), Blocks shipping, Buyer, ETD (hidden).
**Filters.** Owner, Document, Status, Deadline range, Overdue only, Blocking only. **Group by** shipment (default), owner, document, status. **Sort** `due`.
**Chart.** Horizontal bars: count by owner, split by status.
**Row tone.** Missed deadline block, ≤ 48 h warn. Row → `/shipments/{id}?tab=documents`.
**Acceptance.** Grouped by shipment by default; overdue-only shows only missed deadlines; countdowns tick (F0 `useNow`).

## RPT-06 Receivables ageing (`/reports/ageing`)

**Purpose.** What each buyer owes, by age, in invoice currency and base — on the real `GET /payments/ageing`.
**Columns.** Buyer, Currency, Invoices, Not due, 1–30, 31–60, 61–90, Over 90 days (FC, finance-sensitive), Total (FC), Total (base), Secured by LC (hidden).
**Filters.** Currency (one → passed to the endpoint; several → applied client-side), Overdue only. **Group by** currency. **Sort** `-total_base`. **Rate source** selector (manual, bank, reference) → `rate_source`.
**Chart.** Stacked bars per buyer (top 8) by bucket; buckets are ordered: use one sequential ramp light (Not due) → dark (Over 90), not categorical hues.
**Row tone.** Worst bucket 61+ block, any overdue warn. Row → party Money tab.
**States.** `amounts_visible: false` (roles without `finance:read`) → amount columns hidden, invoice counts remain; missing rates banner.
**Acceptance.** Bucket totals per currency equal the endpoint's `totals`; base total at the listed rates; viewer sees counts only.

## RPT-07 Realisation pending (`/reports/realisation`)

**Purpose.** Export declarations whose proceeds aren't fully received, by due date (pack rule: India 9 months from the shipping bill).
**Columns.** Declaration (pack term: "SB no." / "EEI" / "MRN"), Declaration date, Shipment, Buyer, Invoice value, Received, Outstanding (FC), Outstanding (base), Due by (deadline), Status (Open, Part received, Overdue, Extension asked, Received), Certificate (pack term, hidden).
**Filters.** Due range, Status (add Received to see realised), Buyer, Currency, Overdue only. **Group by** due month, buyer, currency, status. **Sort** `due`.
**Chart.** Bars: outstanding (base) by due month (chronological).
**Global.** Only for packs that `realisesProceeds` (catalogue `packs`); the period comes from the pack (`REALISATION_DAYS`, server-owned in http). Labels from the pack (e-BRC, EDPMS).
**Acceptance.** Due = declaration date + pack period; overdue rows block tone; not visible in an EU-only workspace.

## RPT-08 Incentives pending (`/reports/incentives`)

**Purpose.** Incentive claims by scheme and status, and what's still to come in.
**Columns.** Declaration, Shipment, Scheme (RoDTEP, Duty drawback, RoSCTL — from the pack's programmes), Amount (base), Status (Not claimed, Claimed, Sanctioned, Credited, Rejected), Claimed, Credited, Days since shipping (avg in totals).
**Filters.** Scheme, Status, Shipped range. **Group by** status (default), scheme, shipped month. **Sort** `-age_days`.
**Chart.** Stacked bars: amount by scheme, split by status.
**Row tone.** Rejected block; not claimed after 30 days warn. Row → incentive record (module M).
**Global.** India pack only today; scheme names from pack programmes.

## RPT-09 Export register (`/reports/export-register`)

**Purpose.** The statutory register: invoice, declaration, port, buyer, HS, FOB in FC and base, BL, realisation, certificate.
**Columns.** Invoice (ref), Invoice date, Declaration (pack term), Declaration date (hidden), Port (POL), Buyer, Destination, HS code (mono), FOB (FC), FOB (base), Bill of lading, Proceeds (status), Certificate (pack term).
**Filters.** Invoice date range, Buyer, Destination, Port, Currency, HS code (starts with, dots ignored), Proceeds. **Group by** invoice month, buyer, destination, port, HS chapter. **Sort** `-invoice_date`.
**Chart.** Bars: FOB (base) by invoice month.
**Notes.** CHF invoices in the demo have no rate → FOB (base) "Not stated" and the missing-rates banner.
**Acceptance.** "This financial year by destination" team view reproduces; XLSX export has exactly the visible columns.

## RPT-10 LC register (`/reports/lc`) — P1

**Purpose.** Letters of credit with balance to draw and the deadlines that matter.
**Columns.** LC (ref → `/letters-of-credit/{id}`), Applicant, Issuing bank, Amount, Drawn, Balance (FC), Balance (base), Latest shipment (deadline), Expiry (deadline), Presentation days (hidden), Status.
**Filters.** Status, Expiry range, Applicant, Currency. **Group by** applicant, bank, currency, status, expiry month. **Sort** `expiry`.
**Chart.** Bars: balance (base) by expiry month.
**Row tone.** Expiry ≤ 7 days block, ≤ 30 warn (not for expired/fully drawn).

## RPT-11 Sales analysis (`/reports/sales`) — P1

**Purpose.** Orders by product, category, country, buyer, salesperson, month or quarter, against the previous period or the same period last year.
**Shape.** The group-by is the **row dimension** (no group headers): Name, Orders, Quantity (only when one unit, e.g. by product), Value (base), Previous period (base), Change (%), Share (%). `result.groups` is empty; `result.group_by` = the dimension.
**Filters.** Period (date range, fiscal presets), Compare with (Previous period, Same period last year, No comparison), Buyer country, Product category, Salesperson. **Sort** `-value_base`.
**Chart.** Ranked horizontal bars (top 10 + Other) of value; with comparison, a dumbbell (previous → current, one hue two shades) — never a dual axis. For month/quarter dimensions: line of value over time.
**Acceptance.** Shares sum to 100%; Change is null without a previous figure ("Not stated"); quarter keys follow the fiscal year (FY2026-Q3 for December in India).

## RPT-12 Margin by shipment (`/reports/margin`) — P1

**Purpose.** Costed vs actual margin per shipment and the main driver of the difference.
**Columns.** Shipment, Buyer, Revenue (base), Costed cost, Costed margin %, Actual cost, Actual margin %, Variance (base; costed cost − actual cost), Main driver (Purchase cost, Freight…), ETD (hidden). Cost columns are `cost`-sensitive.
**Filters.** ETD range, Buyer, Below costed margin. **Group by** buyer, ETD month, main driver. **Sort** `variance_base` (worst first).
**Chart.** Diverging bars of variance per shipment (top 12 by size): two poles (above/below costed), neutral midpoint, labels on both ends.
**Roles.** Viewer: only Shipment, Buyer, Revenue (cost-hidden note). Sales/ops see costs (trade:write), as the backend's `can_see_costs`.
**Drill-in.** Row → shipment Money tab (`GET /shipments/{id}/margin` when it ships, API_PLAN "new").

## RPT-13 Freight and logistics cost (`/reports/freight`) — P1

**Purpose.** What moving goods costs by lane, carrier and forwarder.
**Columns.** Shipment, Lane ("Nhava Sheva → Hamburg"), Carrier, Forwarder, TEU, Freight (base), Local charges (base), Per TEU (avg), Transit days (avg), On time. Cost columns `cost`-sensitive.
**Filters.** ETD range, Carrier, Forwarder, Mode. **Group by** lane (default), carrier, forwarder, ETD month. **Sort** `-freight_base`.
**Chart.** Ranked horizontal bars: per-TEU cost by lane (top 8).
**Notes.** LCL/air shipments have no per-TEU figure ("Not stated").

## RPT-14 Licence obligations (`/reports/licences`) — P1

**Purpose.** Export obligations against duty-free import licences: required, fulfilled, left, by when.
**Columns.** Licence (ref), Type (Advance Authorisation, EPCG), Issued, Obligation (base), Fulfilled, Left to export, Fulfilled %, Obligation ends (deadline: ≤ 90 days warn, ≤ 30 block), Status.
**Filters.** Type, Status, Obligation ends range. **Group by** type, status. **Sort** `eo_deadline`.
**Chart.** Meter list: one bar per licence, fulfilled vs obligation, aligned (not donuts).
**Global.** India pack only (catalogue `packs: ["IN"]`); other packs' equivalents (EU inward processing, US drawback) arrive as pack data later.

## RPT-15 Schedule report (dialog, `?schedule=new` / `?schedule=<id>`) and Scheduled reports (`/reports/schedules`)

**Purpose.** Email a report (or a dashboard) on a schedule — with an approval before anything goes outside the company.

**Dialog layout** (Dialog on desktop, full-screen sheet on phone): Name; What (this report + saved view picker, or a dashboard); When (Every day / week / month; weekdays chips Mon–Sun; day of month 1–28 or "Last day"; time HH:MM; time zone, default the person's zone; "Next: Mon 7 Dec, 08:00 IST" live from `nextRunAt`); Send as (formats allowed for the report); Send to (people picker of workspace members + free email; outside addresses get an "Outside the company" chip); Subject, Message; "Don't send when the report is empty". Footer: Cancel · **Schedule report** — or **Schedule and ask for approval** when any recipient is outside (with the line "Emails outside the company need an approval before the first send.").

**List page** `/reports/schedules`: ListPage with rows: name, report/dashboard, cadence text, recipients (avatars + outside count), status (`Waiting for approval` warn, `Active` ok, `Paused` neutral, `Rejected` block with reason), next run (relative + absolute on hover), last run (status). Quick filters: Mine, Waiting for approval, Paused. Row actions: Edit, Pause/Resume, Send now, Archive; approvers see Approve/Reject on pending rows. Drawer: details + Recent sends (`useScheduleRuns`).

**Data.** `useSchedules`, `useSchedule`, `useCreateSchedule`, `useUpdateSchedule`, `usePauseSchedule`, `useResumeSchedule`, `useApproveSchedule`, `useRejectSchedule`, `useSendScheduleNow`, `useArchiveSchedule`, `useRestoreSchedule`, `useScheduleRuns`; client validation `validateSchedule` (same field paths as the server's 422, messages `reports.schedule.errors.*`), `classifyRecipients` against members (`/workspace/members` via F0/settings hook) to show the outside chip before saving.

**States.** Pending approval banner on the schedule ("Waiting for an approver. Nothing sends until then."); rejected banner with reason + "Edit and ask again"; paused; archived (owners/admins: Restore → comes back paused); 412 → ConflictDialog; 428 never shown (bug); Send now disabled while pending/rejected with the reason.

**Roles.** Anyone with `trade:read` schedules reports they can run; editing others' schedules needs `tenant:manage`; approve/reject need `approvals:decide` (the same item also appears in the Approvals queue, AI-02, through `approval_id`). Archived list needs `records:archived`.

**AI twin.** None for sending (rule 4). Purser may *draft* a schedule into this dialog (prefill); it never creates one.

**Global.** Time zone explicit everywhere; next run shown in the schedule's zone and the viewer's when they differ (`formatInZones`); DST-safe (`zonedInstant`).

**Acceptance.** Scheduling the order book to two colleagues → Active with a next run; adding an outside address → "Waiting for approval", Send now disabled; an approver approves → Active; adding another outside address later → waiting again; pause/resume optimistic; viewer can't edit the owner's schedule.

## Dashboard (`/reports` strip and `/reports/dashboards/[id]`)

**Purpose.** The owner's one-glance view (Build Map #171): order book, overdue receivables, realisation, exports this quarter, delayed balance by buyer, documents due, sales by country.

**Layout.** 12-column grid of widgets; sizes s (3 cols: KPI tile), m (6), l (12). Phone: one column, KPI tiles 2-up. Header: name, scope chip, Default badge, actions Edit, Schedule (dashboard target), more (Make team default, Duplicate, Archive).
- **KPI** (`kind: kpi`): hero number (`formatMoneyCompact` for money with the exact amount on hover), label (widget title or measure label), change vs previous period (`kpi()`: tone warn when down; arrow + text, not colour alone), sparkline optional later.
- **Chart**: `ReportChart` with the widget's `chart_kind`, `group_by`, `measure`.
- **Table**: first 10 rows of the report (grouped if `group_by`), "Open report" link with the widget's query.

**Edit mode.** Add widget (report → kind → measure (numeric columns only) → group by → filters/date preset → size); remove; reorder by drag and by keyboard (Move up/down → `moveWidget`), saved optimistically (`useUpdateDashboard`, If-Match). `validateDashboard` before save (≤ 12 widgets etc.).

**Data.** `useDashboards`, `useDashboard`, `useWidgetData(widget, viewState, {now, timeZone, fiscalStartMonth})` per widget (independent loading per tile), `useReportViews` for widgets on a saved view.

**States.** Per-widget skeleton/error/empty (a failing widget never breaks the board); hidden-for-role KPI reads "Hidden for your role"; archived dashboard banner + Restore; 409 on archive lists the schedules that email it.

**Roles.** Team dashboards: view for all, edit for `tenant:manage`. Personal: owner only.

**AI twin.** "Explain this dashboard" (Purser panel with the dashboard's widget queries as context) — stage 2 via F0 Purser panel; no dashboard is changed by AI without the person saving.

**Acceptance.** Default dashboard loads 8 widgets independently; reorder by keyboard persists; archiving "Owner overview" shows the Friday schedule as a dependent; KPI "Exports this quarter" shows change vs last quarter.

---

## Definition of done for group O (plan §12, specific checks)

1. Every report renders through `ReportViewer` with columns from the API (no per-report hard-coded table).
2. Money: FC totals per currency, base totals with rate and date; no `Number()` on figures people read (charts only, via `chartData`/`plotValue`).
3. States per report: loading, empty, error, forbidden, pack-not-enabled, hidden columns, missing rates, offline, AI off.
4. Phone 360/390/430: cards, filter sheet, sticky actions, no horizontal scroll; tablet table scrolls in its box; monitor/TV max width 1440 centred.
5. Keyboard-only: open a report, filter, group, export, save a view, schedule.
6. RTL (ar-XB) and en-XA screenshots of the viewer and the schedule dialog.
7. e2e `tests/e2e/reports.spec.ts`: catalogue → order book → filter + group → save view → reload → export CSV → schedule with an outside recipient (waiting for approval) → approve as owner → pause; Nordhafen workspace hides realisation; viewer sees hidden-columns note; axe on catalogue and viewer; desktop + phone.

## Open points for the backend (to confirm when B3A/P1-W3 publish)

- `GET /reports/{key}` query encoding (`<key>_from/_to` for ranges, repeated params for multi-values), group-by omitted = report default, `group_by=none`?; `ReportResult` field names.
- `ExportCreate.report` + `pdf` format, and `ExportRead.resource = "report:<key>"`.
- `ViewPage` enum to accept `report:<key>` (today it's a closed enum: shipments, orders, payments, parties, inbox, approvals).
- `AgeingRateUsed.inverse` semantics (assumed: rate is FC per 1 base when true).
- `/report-schedules` approval coupling (schedule `approval_id`, approvals subject type `report_schedule`), and whether a creator holding `approvals:decide` still needs a separate approval (assumed: yes, explicit step).
- `/dashboards` API (owner dashboard, B3B) — shape assumed here.

---

## Stage 2: what implements each screen

| ID | Implemented in | Route file |
|---|---|---|
| RPT-01 | `components/reports/reports-screen.tsx` (dashboard strip, catalogue by category, saved views, coming up, ⌘K "Open report: …", Ask in words) | `app/(app)/reports/page.tsx` |
| RPT-02 | `components/reports/report-viewer.tsx` (URL state, facts, filter bar, AI findings, chart, table, totals, rates note, export, views, schedule, shortcuts `/` `F` `⇧G` `E` `S` `J/K`) | `app/(app)/reports/[key]/page.tsx` |
| RPT-03…14 | the viewer with the report's key; dedicated routes resolve through `reportKeyFromRoute` (`/reports/shipments` → shipment register); per-report header facts (`FACTS`) and chart forms (`report-chart.tsx`) | same |
| RPT-15 | `components/reports/schedule-dialog.tsx` (dialog, `?schedule=new` on any report, dashboards' Schedule) and `components/reports/schedules-screen.tsx` (list, quick filters, drawer with recent sends, approve/reject, pause/resume, send now, archive/restore) | `app/(app)/reports/schedules/page.tsx` |
| Dashboard | `components/reports/dashboard.tsx` (board, widgets, add-widget and name dialogs), `dashboard-screen.tsx` (page, edit mode, default, rename, duplicate, archive with dependents, restore, Explain with Purser), `dashboards-screen.tsx` (all dashboards, archived toggle) | `app/(app)/reports/dashboards/[id]/page.tsx`, `app/(app)/dashboards/page.tsx` (nav "Dashboards"), `app/(app)/reports/dashboards/page.tsx` (redirect) |

Shared parts: `cells.tsx` (cell by column type, totals), `report-table.tsx` (server groups and totals, pinned reference, row keyboard, phone cards), `filter-bar.tsx` (typed filters, choices from the report's own rows, phone sheet), `chart-data.ts` + `charts.tsx` + `charts.module.css` (ranked bars, dumbbell, diverging, meter list, sequential ageing stack, segmented; validated palette), `actions.tsx` (export menu, saved views), `ai.tsx` (Ask in words, findings with evidence rows), `context.ts` (labels in the pack's words, workspace facts).

Data-layer additions in stage 2: `ReportsApi.members()` (schedule recipients classified against the same member list the server uses; http = `list_members`), `useReportMembers`, `useReportFacetRows` (filter choices).

## Completion audit (2 Dec 2026)

Every id above (RPT-01…RPT-15 and the dashboard) was clicked through in mock mode at 390, 768, 1024, 1440, 1920 and 2560, light and dark, plus ar-XB right-to-left, with no console errors. Rules the audit added:

- **Charts of figures the role can't see are left out** (and the Table / Chart switch with them); the table carries the page.
- **Averages and rates don't fold into "Other"**: a chart whose measure isn't a sum (freight per TEU, percentages) keeps its top N and drops the rest (`chartData(..., { fold: false })`). The sales dumbbell's "Other" compares with the previous period of everything it folds in.
- **Sales without a comparison period** hides "Previous period" and "Change" unless the person picked those columns.
- **Dashboard widgets:** a chart's "Show table" sits on the title line beside "Open report" at every width; table widgets keep only the columns that fit their width (no sideways scroll), drop the grouping column, and stop at six rows (half width) with "N more rows in the report"; the edit toolbar wraps under a small tile's title.
- **Schedules:** archived schedules read "Archived"; a filtered empty list offers "Show all schedules"; the table fits 1440 (run status under the relative time).
- **Dialogs focus their first field** once the native `<dialog>` is open (`useDialogFocus`; React's `autoFocus` fires before `showModal()`); segmented controls in dialogs fill the row on phones (`PHONE_SEGMENTED`).
- Facts read "—" when no rows match; mock findings also name rows that are slipping (warn tone).
