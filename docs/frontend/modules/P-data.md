# P — Data in and out (IMX-01 … IMX-04, TLY-01)

*Stage 1 spec, 2 Dec 2026. The build checklist for stage 2. Owner: `fe/setup`. Namespace: `data`.*

Read with: FRONTEND_PLAN §5.9 (export and import), §5.10 (system states), §12; SCREEN_INVENTORY group P; API_PLAN §1 (exports) and §14 (imports, Tally); design boards `docs/design/Onboarding.dc.html` (mapping step) and `Integrations.dc.html` (Tally card).

## Ownership note

The **Export button** on every list and its job toast belong to F0 patterns (`lib/api/exports`, `components/patterns`). This module owns the **history page** (IMX-01), the **full workspace export** (IMX-04), the **import wizard** (IMX-02) and **Tally** (TLY-01). `lib/api/data-exports` reads the same export operations; in mock mode it calls whatever handlers are registered (F0 patterns' store once merged; a marked `F0-STANDIN` until then).

## IMX-01 Import and export (Page, `/settings/data`, C7)
- **Purpose:** past imports and exports with results; start a new import; request a full workspace export.
- **Data:** `useImports` (list_imports GET /imports, cursor), `useExports` (list_exports GET /exports, cursor) + `useExportJob` (get_export, polls while running), `useDataRequests` / `useRequestWorkspaceExport` (IMX-04).
- **Layout:** header "Import and export" with primary "Import from Excel" (→ `/settings/data/import`) and secondary "Export everything" (owner). Two sections (tabs on phone): Imports table (file, kind `KIND_LABELS`, when, status → `wizardStep`, result `summaryText`, "Continue" for unfinished imports reopens the wizard where it stopped (`/settings/data/import?import=<id>` → `ImportWizard resume`: match columns, fix rows or confirm), and "Import the N failed rows again" for completed imports with invalid rows (a completed import can't be confirmed again, 409 `already_done`); Exports table (list `resource_label`, format `FORMAT_LABELS`, rows, size `formatBytes`, status `statusTone`, Download while `isDownloadable`, else "Expired"/"Failed" with `error`).
- **States:** empty: "Bring in parties and products from the sheets you already use" + template downloads; running exports show a progress label; failed shows the server's error.
- **Roles:** imports `master:write`; exports by resource read permission; workspace export owner.

## IMX-02 Import wizard (Focus, `/settings/data/import`, C0 masters / C7 open balances)
- **Data:** `lib/api/imports` — `useImportTemplate` (get_import_template GET /imports/templates/{kind}?format=json), `templateUrl(kind, "xlsx"|"csv")` for downloads, `useUploadImport` (upload POST /imports multipart `file`, `kind`), `useImport` (get_import), `useConfirmMapping` (confirm_mapping POST /imports/{id}/confirm-mapping `{columns}`), `useImportRows` (list_import_rows, `status` filter, 100 per page), `useFixImportRow` (update_import_row PATCH /imports/{id}/rows/{n} `{values}`, If-Match = row version), `useConfirmImport` (confirm_import POST /imports/{id}/confirm).
- **Steps (URL `?step=kind|upload|map|fix|confirm|result&import=<id>`):**
  1. **Choose type:** parties, products, contacts; open-balance kinds (`PLANNED_KINDS`: price lists, open orders, shipments, invoices, realisation entries, LCs) shown "Coming soon" (backend "change" in API_PLAN). Template download (XLSX/CSV) + field list from the template (`TEMPLATES[kind].fields`: required marks, notes, examples).
  2. **Upload:** drop zone (`.xlsx`, `.csv`, ≤ 10 MB; 413 `too_large`, 415 `unsupported_type`, 422 `empty`), client preview of CSV (`parseCsv`).
  3. **Map columns:** table "Your column → Maps to → Confidence" from `ImportRead.proposal`: field select (`FIELD_LABELS`, only the kind's fields), confidence (proposal `confidence`), source (synonym / values / ai) — AI-sourced rows carry the AI mark "Suggested by AI · 92% confident"; ambiguous columns flagged with alternatives ("'Notify' could be the notify party or a contact"). Summary "Mapped 11 of 12 columns". Guard `mappingProblem` (required / one-of / duplicate). Continue → confirm-mapping (nothing is created; rows are validated).
  4. **Fix invalid rows:** F0 GridEditor over `useImportRows({status:["invalid"]})`: cells editable for the kind's fields, per-cell errors from `RowError` (`field`, `message`), edited cells marked; duplicates tab ("Already in EximFlow" / "Same as an earlier row") with Skip; each fix PATCHes one row (optimistic, server re-validates).
  5. **Confirm:** "Import 146 rows" (`canConfirm`): valid rows created; repeating creates nothing.
  6. **Result:** created / invalid / duplicate counts (`summaryText`), links to the new records' lists (invalidates `["parties"]` / `["products"]`).
- **AI twin:** AI column mapping (feature `import_mapping`, `ImportTemplate.ai_mapping`) is the AI path; the manual mapping table is always available and is the same form.
- **Global:** headers in any language (synonyms cover Spanish, French, German, Portuguese, Hindi, Arabic, Chinese, Turkish on the server); country names or ISO codes (`countryCode`); numbers stay as typed strings.
- **Roles:** `master:write`.
- **Phone:** steps 1–3 work at 390 px (mapping as stacked cards); the fix grid becomes per-row cards with an edit sheet.
- **Acceptance:** the sample parties sheet (`SAMPLE_PARTIES_CSV`) maps 10 of 10 columns, validates to 3 ready / 3 to fix / 1 duplicate; fixing the Brazilian row's email and days makes it valid; confirm imports 4; confirming again says "already been completed".

## IMX-03 Export (Dialog, C0) — built by F0 patterns
- Exposed on every list via the patterns' Export button (`POST /exports`, `GET /exports/{id}`). This module only links to the history (IMX-01) from the "Export ready" toast and offers helpers `defaultColumns`, `allowedFilters`, `exportFileName` in `lib/api/data-exports/logic.ts` for the patterns' dialog if wanted.

## IMX-04 Full workspace export (Dialog, P1)
- **Data:** `lib/api/workspace` — `useDataRequests` (list_data_requests GET /workspace/data-requests; polls while an export runs), `useRequestWorkspaceExport` (create_workspace_export POST /workspace/exports; 409 `export_running`), get_data_request for the download link (409 `export_expired`).
- **Flow:** dialog explains what's included (records, files, audit) and that the link is emailed and valid 7 days; after request, a row in IMX-01 with progress (queued → running → ready, `exportDownloadable`) and the SHA-256 for integrity.
- **Roles:** owner only (`workspace:data`).

## TLY-01 Tally (Page, `/integrations/tally`, C7)
- **Data:** `lib/api/tally` — **all endpoints `// MOCK:`** until backend wave B3A: GET /integrations/tally, GET/PUT /integrations/tally/mappings, GET /integrations/tally/sync-log, POST /integrations/tally/sync-log/{id}/retry (API_PLAN §14), plus POST /integrations/tally/sync ("Sync now") and POST /integrations/tally/bridge-keys (pairing) which API_PLAN doesn't list yet.
- **Layout:** header with bridge status (`bridgeState`, `bridgeTone`: online/offline/never connected, version, machine, Tally company, last seen), last/next sync, counters (synced today, pending, failed); primary "Sync now" (409 `bridge_offline` explains starting the bridge). Sections: **Voucher mapping** (voucher types per EximFlow record `VOUCHER_LABELS`, ledgers `LEDGER_LABELS`, party ledgers per party or single, cost centre, auto-sync) with `mappingErrors` / `tallyNameError`, save with If-Match (`mappingBody`); **Sync log** (failed first `sortLog`, grouped failures `failureGroups` — "Ledger 'X' doesn't exist in Tally ×2" — with Retry `canRetry`, links to the invoice/payment); **Set up the bridge** (download link, one-time pairing key `useCreateBridgeKey`, shown once with copy).
- **Approvals:** posting vouchers is accounting, not sending outside; still, auto-sync is a setting the owner chooses and the page says what will post.
- **Roles:** `integrations:manage` to change; finance reads.
- **Acceptance:** mapping save with a stale version shows the conflict dialog; retrying a failed entry moves it to "retrying"; Sync now clears pending.

## Cross-cutting
- **i18n:** strings in `messages/en/data.json`.
- **Tests (stage 2):** `tests/e2e/data.spec.ts` — import wizard happy path with fixes, export history, Tally mapping + retry; phone; keyboard; axe.

## Stage 2: built (screen → file)

| Id | Route | Screen |
|---|---|---|
| IMX-01 + IMX-04 | `/settings/data` | `components/data/data-screen.tsx` |
| IMX-02 | `/settings/data/import?kind=&return=` (focus layout) | `components/data/import-screen.tsx` → F0 patterns' `ImportWizard`, served in mock mode by `lib/api/data-imports` |
| IMX-03 | every list's Export (F0 patterns) | history in IMX-01 |
| TLY-01 | `/integrations/tally` | `components/integrations/tally-screen.tsx` (namespace `data`) |

`lib/api/imports` and `lib/api/audit` belong to F0 patterns; this module's domains are `lib/api/data-imports` and `lib/api/workspace-audit`.
