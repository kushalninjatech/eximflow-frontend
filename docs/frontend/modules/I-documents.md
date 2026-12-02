# I — Documents and templates (module spec)

*2 Dec 2026. Build checklist for screen group I (17 screen ids: DOC-01…DOC-13, TPL-01…TPL-04) on top of F0.
Sources: SCREEN_INVENTORY §I, API_PLAN (documents rows), `openapi.json` (`x-screens`), backend services
`document_service.py`, `document_record_service.py`, `document_editor_service.py`, `document_field_service.py`,
`document_template_service.py`, `compose_service.py`, `compose/overrides.py`, `check_service.py`,
`check_workflow_service.py`, `extraction_service.py`, `core/field_status.py`, `core/copy.py`; plan §5.7, §6.2, §6.10, §7, §10, §12.*

Documents are every paper of a trade: the ones **we generate** from master data (proforma, invoice, packing list,
SI, VGM, certificate-of-origin data, insurance declaration, bank covering letter, bill of exchange, quotation,
supplier PO) and the ones **we receive** (booking confirmation, BL draft and BL, AWB, certificates, inspection and
phyto certificates, export declarations, a supplier's invoice). Generated documents have **data behind them**
(master data + a person's logged changes), a **document check** against the records and the LC, a **finalise**
that locks them and **revise** that makes the next version. Received documents have **fields read by AI with
evidence on the page** (or typed by a person), reviewed field by field. Global from day 1: documents print in the
**buyer's language** (template per language, per-buyer variant), labels of declarations and registrations come
from the country packs, nothing assumes India.

---

## 0. Data layer (built in stage 1)

Done and tested; stage 2 builds screens on it only.

| Piece | Where |
|---|---|
| Types (generated contract + hand-written MOCK shapes) | `lib/api/documents/types.ts` |
| Interface, one method per operation (operationId in the comment) | `lib/api/documents/api.ts` (`DocumentsApi`) |
| http adapter (typed client `api.*`; raw text/blob fetch for the 3 HTML/file endpoints; `request()` for `// MOCK:`) | `lib/api/documents/http.ts` |
| Mock backend (the rules below, permissions, 412/428/409, approvals, live events) | `lib/api/documents/mock/state.ts`, `mock/seed.ts`, `mock/world.ts`, `mock/compose.ts`, `mock/pages.ts`, `mock/ids.ts` |
| Mock behind the generic ops (`callOp("preview_document")`, `useOp("shipment_requirements")`) | `lib/api/documents/mock/register.ts` (on import) |
| Mode switch per call | `lib/api/documents/adapter.ts` (`documentsApi`) |
| Query keys + live updates | `lib/api/documents/keys.ts` (`documentsKeys`, `documentEventKeys`, registered with `lib/api/stream`) |
| Hooks | `lib/api/documents/hooks.ts` (re-exported from `@/lib/api/documents`) |
| Pure logic | `lib/api/documents/logic/*` (`@/lib/api/documents/logic`) |
| Catalogue | `messages/en/documents.json` (namespace `documents`: statuses, guards, reasons, problems) |
| Legacy layer for today's screens | `lib/api/documents/legacy/*` (DOC-01 board, DOC-13 review): delete with the old `components/documents/*` in stage 2 |
| Tests | `lib/api/documents/__tests__/*` (logic, mock adapter, http adapter, hooks, live updates) |

### Hooks

- **Catalogues:** `useDocumentTypes` · `useCanonicalFields`.
- **Documents:** `useDocuments(filters)` (cursor list: `items`/`loadMore`/`hasMore`) · `useDocument(id)` (pages + versions) ·
  `useUploadDocument` · `useUpdateDocument(id)` (pass `{ body, doc }`, If-Match = `documentEtag(doc)` = `row_version`) ·
  `useArchiveDocument` · `useReviewDocument(id)` · `useDownloadDocument` · `useRenderDocument(id)`.
- **Received fields, AI reading:** `useDocumentFields(id)` · `useCorrectField(id)` · `useConfirmField(id)` (both optimistic) ·
  `useExtraction(id)` (polls every 1.5 s while queued/running, then refreshes fields) · `useExtractDocument(id)` ·
  `useThresholds` · `useSetThreshold` · `useDeleteThreshold` · `useCalibrateThresholds`.
- **Generated:** `useGenerateDocument` · `useDocumentPreview(req)` (keeps the last HTML while the next loads; pass a debounced request) ·
  `useGeneratedDocuments(filters)` · `useGeneratedDocument(id)` · `useGeneratedHtml(id)` · `useExportGenerated` ·
  `useDocumentData(id)` · `useUpdateDocumentData(id)` (optimistic: data applied over `base` at once; findings from the server) ·
  `useFinalizeDocument(id)` · `useReviseDocument(id)` · `useDocumentVersions(id)` · `useDocumentDiff(id, against?)`.
- **Document check:** `useDiscrepancies(filters)` · `useDiscrepancy(id)` · `useRunShipmentCheck(shipmentId)` · `useCreateCheckRun` ·
  `useCheckRun(id)` · `useDecideDiscrepancy` (optimistic accept/dismiss) · `useRequestCorrection` · `useAiCheckShipment(shipmentId)` ·
  `useConsistency(shipmentId)`.
- **Required documents:** `useShipmentRequirements(shipmentId)` (key = `opKey("shipment_requirements")`, shared with shipments screens) ·
  `useAddRequirement` · `useUpdateRequirement` (optimistic) · `useWaiveRequirement` (optimistic) · `useUnwaiveRequirement` · `useRefreshRequirements`.
- **Templates:** `useTemplates(type)` · `useTemplate(id)` · `useBuiltinTemplates` · `useCreateTemplate` · `useUpdateTemplate(id)` (optimistic) ·
  `useArchiveTemplate` · `useRestoreTemplate` · `useTemplatePreview(req)` · `useBrand` · `useUploadBrandImage("logo" | "letterhead")` ·
  `useTemplateVariants(type)` · `useCreateVariant` · `useUpdateVariant` (optimistic) · `useArchiveVariant`.
- **Sets and courier:** `useDocumentSets(shipmentId)` · `useDocumentSet(id)` · `useCreateDocumentSet` · `useUpdateDocumentSet(id)` (optimistic reorder) ·
  `useMergeDocumentSet(id)` · `useSendDocumentSet(id)` · `useArchiveDocumentSet` · `useCourierDispatches(shipmentId)` · `useCourierDispatch(id)` ·
  `useCreateDispatch` · `useUpdateDispatch(id)` (optimistic status) · `useArchiveDispatch`.

Every create keeps one Idempotency-Key per logical create (retries are applied once); every versioned write sends
If-Match and the screen shows the conflict dialog on 412.

### Logic (all unit-tested)

| File | What |
|---|---|
| `logic/overrides.ts` | Port of the backend's `compose/overrides.py`: `allowed(path)`, `lockReason(path)` (identity/company/bank/lc/money/record — catalogue `editor.locked.*`), `apply`, `carried`, `changes`, `flatten`, `diff`, `withOverride` (back to master data removes it), `pathLabel` |
| `logic/guards.ts` | `writable`, `canEditMetadata` (generated fixed fields), `canArchive`, `canFinalize` (blocking findings / open blocking discrepancies; `documents:finalize`), `canRevise`, `validateRevisionReason`, `canEditData`, `canReview` (reason to send back), `canReviewFields`, `canExtract` (AI on, received, rendered), `canDecideDiscrepancy`, field status machine (`statusAfterConfirm/Correct`, `aiMayOverwrite`), `documentEtag` |
| `logic/fields.ts` | `fieldId`/`parseFieldId` (line rows), `allFields`, `summarize`, `replaceField`, `reviewQueue` (J/K order), `pendingCount`, `reviewProgress`, `confidenceTone`, `fieldTone`, `fieldOrigin`, `evidenceBoxes` (clamped, ordered; same shape as `PdfViewer` boxes), `firstBoxId`, `fieldIdOfBox`, `toFieldViews` (same shape as `FieldList` rows; mismatches vs the records), `normalizeText`, `autoAcceptReasons`/`statusFromSignals`/`sortedReasons`, `validateThreshold`, `calibrate` |
| `logic/templates.ts` | Strict template renderer/validator (`{{ path }}`, `{% for %}`, `{% if/else %}`, errors with line), `AGREEMENT_KEYS`, `validateLetterhead`, `findKeyClash`, `applyDefault`, `templateCandidates`/`pickTemplate` (port of `_pick_template`), `documentLocale` (document → buyer variant → buyer language → workspace), `availableLanguages`, `defaultVariantOptions`, `variantFor` |
| `logic/consistency.ts` | The check by hand: `agrees` per operator (exact, normalized/fuzzy text, numeric tolerance in exact decimals, as_set, date_order, presence), `applicableRules` (LC rules replace order rules), `evaluate`, `reconcile` (fixed / reopened / decisions kept), `countOpen`, `matrix` (DOC-09), `humanSource` |
| `logic/decimal.ts` | Exact BigInt decimals: `parseDecimal`, `sumDecimals`, `decimalEquals`, `withinTolerance`, `difference` |
| `logic/sets.ts` | `validateItems`, `renumber`/`moveItem`, `setTotals`, `notFinal`, `lcCoverage` (46A list), `suggestedOrder` (bank order), `setActions` |
| `logic/courier.ts` | Check digits: IATA AWB (mod 7), DHL (mod 7), FedEx 12-digit, UPS 1Z, TNT; `validateAwb`, `trackingUrl`, `dispatchMoveProblem`, `canArchiveDispatch`, `transitDays` |
| `logic/requirements.ts` | `validateCreate`, `refusedFields` (rules decide name/level/stage/provider), `validateWaive`, `statusFromDocument`, `isOverdue`, `sortForEditor`, `applyUpdate` |
| `logic/upload.ts` | `UPLOAD_MIME_TYPES`, `UPLOAD_MAX_BYTES` (25 MB), `validateFile`, `validateUploadMeta`, `guessTypeFromName` (multilingual: Rechnung, Factura, Packliste…) |
| `logic/status.ts` | Tones per status, `boardColumn`/`BOARD_COLUMNS`, `groupDocuments`, `FIELD_GROUP_ORDER`, `COMPOSE_TYPES`/`composeSubject`, `EXPORTABLE`, `sizeParts` |

### Mock demo data

Meridian Exports (India pack) with eight shipments: **EXP-0409** to Rhein Chemie, Hamburg (DE; CIF, LC sight, Nordbank),
**EXP-0415** to Al Noor Trading, Dubai (AE; advance), **EXP-0418** to Paulista Química, São Paulo (BR; D/P, Portuguese
documents), **EXP-0421** to Savanna Agro, Nairobi (KE; PVoC, phyto), **EXP-0402** to Saigon Coatings (VN; LC usance,
fully presented and couriered), **EXP-0425** to Great Lakes Polymers, Chicago (US; air), **EXP-0430** to Andes Industrial,
Lima (PE; LC, Spanish), and an import **IMP-0107** from Kansai Resin, Osaka (JP; JPY). About fifty documents: generated in every
status (proposed, blocked by the check, issued, superseded with a v2 revision), received with AI readings (needs review,
running, succeeded, skipped when AI is off), a received BL draft v2 replacing a rejected v1, a document a waiting message
attaches (archive → 409 has_dependents), a merged LC presentation. Fields carry evidence boxes on synthetic page images
(SVG) drawn where the words are. The document check's starter rules run over every shipment: open blocking
discrepancies on EXP-0409 (consignee vs the LC, HS code) and EXP-0421 (packages on the PVoC certificate), one accepted,
one dismissed. Templates in en/pt/es (+ an archived and a switched-off one), built-ins in en, es, pt, fr, de, ar, zh;
buyer variants for Paulista (pt-BR), Rhein (English though the buyer's language is German), Al Noor (ar), Andes (es).
Three document sets and three courier dispatches (delivered, in transit, prepared) with valid DHL/FedEx/UPS check digits.
Container numbers carry valid ISO 6346 check digits. The mock answers as the signed-in demo person with that role's
permissions; AI switches come from the `me` mock (`setMockWorkspaceAi`).

Test helpers: `resetDocumentsMock()`, `settleMockExtractions()`, `DOCUMENTS_MOCK_IDS` (shipment/document/template/party/set ids by key).

### Endpoints

| Area | operationId | Method + path (under `/api/v1`) | Screens |
|---|---|---|---|
| Catalogues | `list_document_types` · `list_canonical_fields` | GET `/document-types` · GET `/canonical-fields` | DOC-02, DOC-03 |
| List | `list_documents` | GET `/documents?shipment_id&sales_order_id&purchase_order_id&document_type_code&status&include_superseded&include_archived&cursor&limit` | DOC-01 |
| Upload | `upload_document` | POST `/documents` (multipart: file, document_type_code, doc_number, issued_on, links or subject_type+subject_id, replaces_document_id, source) | DOC-02, W-07 |
| Detail | `get_document` | GET `/documents/{document_id}` | DOC-05 |
| Metadata | `update_document` | PATCH `/documents/{document_id}` (If-Match = row_version) | DOC-02, DOC-05 |
| Archive | `archive_document` | DELETE `/documents/{document_id}` | DOC-05 |
| Review | `review_document` | POST `/documents/{document_id}/review` `{decision, reason}` | DOC-05 |
| Files | `download_document` · `get_page_image` · `render_document` | GET `…/download` · GET `…/pages/{n}.png` · POST `…/render` | DOC-01, DOC-05 |
| Fields | `get_document_fields` · `correct_document_field` · `confirm_document_field` | GET `…/fields` · PATCH `…/fields/{key}?row_index` · POST `…/fields/{key}/confirm` | DOC-05, DOC-13 |
| AI reading | `get_extraction` · `extract_document` | GET `…/extraction` · POST `…/extract` | DOC-13 |
| Thresholds | `list_thresholds` · `set_threshold` · `delete_threshold` · `calibrate_thresholds` | `/extraction/thresholds…` | DOC-13 (admin) |
| Generate | `generate_document` · `preview_document` | POST `/documents/generate` · POST `/documents/generate/preview` (text/html) | DOC-03, DOC-04 (+ QUO-04, PI-02, PO-03) |
| Generated | `list_generated_documents` · `get_generated_document` · `generated_document_html` · `export_generated_document` | `/generated-documents…` | DOC-03, DOC-04 |
| Data editor | `get_document_data` · `update_document_data` | GET/PUT `/documents/{id}/data` (If-Match = data.version) | DOC-04 |
| Finalise / revise | `finalize_document` · `revise_document` | POST `…/finalize` · POST `…/revise {reason}` | DOC-06, DOC-07 |
| Versions | `list_document_versions` · `diff_document_versions` | GET `…/versions` · GET `…/diff?against=` | DOC-08 |
| Check | `create_shipment_check_run` · `create_check_run` · `get_check_run` | POST `/shipments/{id}/check-runs` · POST `/check-runs` · GET `/check-runs/{id}` | DOC-09, SHP-03f |
| Discrepancies | `list_discrepancies` · `get_discrepancy` · `accept_discrepancy` · `dismiss_discrepancy` · `request_correction` | `/discrepancies…` | DOC-09, SHP-03f |
| AI check | `ai_check_shipment` | POST `/shipments/{id}/ai-check` | DOC-13 |
| Required docs | `shipment_requirements` · `add_shipment_requirement` · `update_shipment_requirement` · `waive_shipment_requirement` · `unwaive_shipment_requirement` · `refresh_shipment_requirements` | `/shipments/{id}/requirements…` | DOC-12 (+ SHP-03f) |
| Templates | `list_templates` · `get_template` · `list_builtin_templates` · `create_template` · `update_template` · `delete_template` · `restore_template` · `preview_template` | `/document-templates…` | TPL-01, TPL-02 |
| Brand | `get_brand` · `put_logo` · `put_letterhead` | `/workspace/brand` · `/workspace/logo` · `/workspace/letterhead` | TPL-02 (+ SET-02) |
| **MOCK** | — | GET `/shipments/{id}/consistency` | DOC-09 |
| **MOCK** | — | `/document-sets` CRUD + POST `…/{id}/merge` + POST `…/{id}/send` | DOC-10 |
| **MOCK** | — | `/courier-dispatches` CRUD | DOC-11 |
| **MOCK** | — | `/templates/{doc_type}/variants` CRUD | TPL-03 |

### Rules the mock enforces (and the screens must explain)

- **Archived or finalised documents are read-only** (409 `subject_archived` / `document_locked`); writes to an older version are 409 `not_current`.
- **Metadata:** If-Match required (428), stale is 412 with `current_version`; a generated document's type, number, date and links are fixed (409 `generated_document` with `fields`); one current document of a type per shipment (409 `duplicate_document` with `document_id`). Type and links apply to every version.
- **Archive** archives every version; refused when the current version is finalised (revise instead) or a waiting message attaches it (409 `has_dependents`, dependents list the message).
- **Review:** send back needs a reason (400); approving moves the shipment's required document to approved (a BL draft only to "in review").
- **Fields:** correcting a value with no field yet needs no If-Match; otherwise If-Match is required (428/412). Correct without a change = confirm; confirming keeps "corrected". Reading again never overwrites confirmed/corrected fields.
- **AI reading:** needs Document reading on (409 `ai_feature_disabled`), a received document (409 `not_generated`) with rendered pages. With AI off an upload isn't read (`skipped`) and the expected fields are listed as missing for a person to type.
- **Generate:** exactly one record (422 `subject_required` / `one_subject`) of the kind the type is drafted from (422 `wrong_subject`); an explicit template must match the type (422) and be on (409 `template_inactive`); a finalised current document is revised, not drafted again (409 `document_locked`); drafting again makes the next version with the same number; PI prints the order's PI number, quotations `QUO-…-R2`, supplier POs the PO ref; others take the next number in their series. Every draft is checked and **proposed for finalising (an approval)**. AI assist without Document drafting: "AI suggestion unavailable; drafted from your records only." Supplier POs need cost visibility (403 `costs_hidden`).
- **Data editor:** the override rules above (422 `override_path` / `override_unknown` / `override_invalid` with `paths`), If-Match on `data.version`, every change logged (who, when, old → new, reason), the check re-runs from master data: blocking findings → `blocked` + document `discrepancy`, none → `proposed` + `in_review`.
- **Finalise** needs `documents:finalize`; refused while blocking findings (generated) or open blocking discrepancies (received) exist (409 `blocking_discrepancy` with `blocking_rules`); closes the pending finalise approval; twice is a no-op.
- **Revise** only the current finalised generated document, with a reason; new version same number, overrides carried (the dropped ones reported), proposed again.
- **Diff** by data for generated versions, by fields for received ones; the default is the version it replaced (409 `no_earlier_version`); other lineages 422.
- **Discrepancies:** only open ones are accepted/dismissed (409 `discrepancy_not_open`); a run marks vanished ones fixed and reopens fixed ones found again; accepted/dismissed stay. **Correction requests go to Approvals**, never sent. The AI check drafts corrections only for documents others issue (ours: fix the data).
- **Required documents:** add once (409 `already_required`); the rules decide name/level/stage/provider of their own (409 `rule_requirement`); waive with a reason, not approved ones.
- **Templates:** `settings:manage`; one per type + variant + language (409 `template_exists` / `template_taken` on restore); one default per type + language; the source must render on sample data (422 with `kind` and `line`) and print the agreement keys for CI/PI/PL/quotation (422 `kind: agreement`); letterhead ≤ 6 lines × 120 chars.
- **Sets:** items are this shipment's current documents, 0–10 originals, 0–20 copies, at least one of them (422 `invalid_items`); merge only when every document is final (409 `documents_not_final`); send only merged sets, through Approvals (`send_document`); a set waiting for approval or sent can't change; a set whose originals are with a courier can't be archived (409 `has_dependents`).
- **Courier:** the tracking number must pass the courier's check digit (422 `awb_check_digit`); prepared → sent → delivered | returned with sensible dates; no tracking change once sent; no archive in transit.

### Permissions (backend `Permission`)

| Action | Permission | Roles (permissions-map) |
|---|---|---|
| Read everything here | `trade:read` | all |
| Upload, edit metadata, review, correct/confirm fields, generate, edit data, revise, archive, sets, dispatch | `documents:write` | owner, admin, sales, operations, purchasing |
| Finalise | `documents:finalize` | owner, admin, sales, operations, purchasing, finance |
| Run the check, decide discrepancies, request corrections, AI check, required documents | `trade:write` | owner, admin, sales, operations, purchasing |
| Templates, variants, brand, thresholds | `settings:manage` | owner, admin |
| Supplier PO generation | cost visibility (`finance:read` or `trade:write`) | — |

Viewers see everything read-only; actions they can't take are hidden (plan §5.8), and a 403 names the permission.

---

## 1. Screens

Every screen: screen id comment at the top of the component; `useT("documents")`; formatting via `lib/format.ts`;
states per plan §12 (loading skeleton, empty, error, archived, permission-hidden, conflict 412, AI off, offline);
phone layouts from 360 px; RTL via logical properties; dark mode by tokens.

### DOC-01 Documents — Page `/documents` (C2, rework)

**Purpose.** Every document across records: what needs a person (to review, blocked by the check), what's ready, what's done.
**Layout.** `ListPage screen="DOC-01"` with view tabs **Table · Board** (board columns = `BOARD_COLUMNS` via `boardColumn(status)`: To do · In review · Needs a fix · Ready · Done). Quick filters: *Needs my review* (status in_review), *Blocked* (discrepancy), *Received this week*, *Generated*. Filter bar fields: type (from `useDocumentTypes`), status, source (generated/received), shipment, sales order, purchase order, "Show older versions" (`include_superseded`), archived (`include_archived`). Group by status · type · shipment · source (`groupDocuments`). Columns: type + number (RefChip), shipment ref, party, source (AI mark on read-by-AI), status (`StatusLabel tone={DOCUMENT_STATUS_TONE}`), version (`v2`), issued on, received at (relative), size. Row actions: Open, Download, Archive. Primary: **Upload document** (DOC-02); secondary **Generate document** (DOC-03).
**Data.** `useDocuments(filters)` (`list_documents`), `useDocumentTypes`. Saved views via patterns (`/me/view-preferences/documents`).
**Interactions.** Board drag only where the API allows: a card can be dropped on *Ready* only through Approve (review) or Finalise, so drops open the right dialog; illegal drops shake and say why (`guards.*`). Download → `useDownloadDocument` then open the URL. Row click → DOC-05 (received) or DOC-04 (generated draft) / DOC-05 (generated final).
**States.** Empty: "Documents you upload or generate appear here" + Upload + Generate. AI off: the "Read by AI" filter and marks disappear.
**Phone.** Cards: type + number, shipment, status, received; sticky Upload.
**Acceptance.** Filters in the URL; board columns count; superseded hidden by default; archived toggle; a viewer sees no Upload/Generate.

### DOC-02 Upload document — Dialog (C2, new)

**Purpose.** Add a received document (or a new version of one) to a shipment, order, PO or any record.
**Layout.** `CreateDrawer`/dialog: drop zone (`Uploader`, accept `UPLOAD_ACCEPT`, 25 MB), type select (pre-filled by `guessTypeFromName`, person confirms), linked record (shipment / sales order / purchase order picker, prefilled from context), number, date, issuer (party picker). "Replaces" when opened from a document ("Upload a new version").
**Data.** `useUploadDocument` (`upload_document`, multipart, Idempotency-Key), `useDocumentTypes`.
**Validation.** `validateFile` (type/size/empty) and `validateUploadMeta` before sending; server 415/413/422 mapped to the same copy (`upload.problems.*`).
**After.** Toast with "Open"; when AI reading is on the document shows *Reading…* (`useExtraction` polls) and becomes *Read · needs your review* → DOC-13. AI off: "Type the key fields" link to DOC-05.
**Acceptance.** Upload another keeps the link; a retry after a network error uploads once; replace makes v{n+1} and the old one read-only.

### DOC-03 Generate document — Dialog (C3, new)

**Purpose.** Draft a document from a shipment's or order's data; show what's missing before drafting.
**Layout.** Type list grouped by record kind (`COMPOSE_TYPES`; only `we_generate` types), the record (prefilled from context), template (`useTemplates(type)` + built-ins; default = `pickTemplate` for the buyer's language; shows the language), document date, **AI assist** toggle (Document drafting on only), live preview thumbnail (`useDocumentPreview`). Missing data from a 422/409 (`detail` words from the API: "Record the booking first", "Add the containers first") shown as a checklist with links to fix it.
**Data.** `useGenerateDocument` (`generate_document`), `useDocumentPreview` (`preview_document`), `list_generated_documents` to show "INV/0430/26 v1 exists — drafting again makes v2".
**After.** Opens DOC-04 for the new version. The draft is *proposed for finalising* (an approval); nothing is sent.
**AI twin.** The AI-assist toggle (`ai_assist`): the explanation (`ai_explanation`) shows with the AI mark; when off or unavailable the draft is made from records only and says so.
**Acceptance.** Wrong record kind explained; a finalised type offers "Revise" instead; language follows the buyer (variant → party language → workspace).

### DOC-04 Document editor — Focus `/documents/[id]/edit` (C3, new)

**Purpose.** Change what a generated draft prints, with every change logged and checked, and see it live.
**Layout.** `GeneratedDocumentSurface` (patterns) — left: the data form built from `useDocumentData` (`data` vs `base`): sections Parties (consignee/notify lines, buyer PO), References, Terms, Lines (description, HS, marks, packages, weights — not prices), Transport; each field shows "Changed from master data" with the old value and a **Back to master data** action (`withOverride`/`withoutOverride`); read-only paths show a lock with `editor.locked.<lockReason>`. Right: live preview (`useDocumentPreview` before generation / `useGeneratedHtml` after, refreshed 450 ms after a save). Findings panel (blocking first) with the rule, explanation and suggested fix; a blocking finding links to the field. Tabs: Edit · Versions · Diff.
**Data.** `get_document_data`, `update_document_data` (If-Match = `data.version`; 422 `paths` mapped onto fields), `generated_document_html`, `finalize_document`, `revise_document`, versions/diff.
**Interactions.** Edit inline; save on blur or ⌘S (one PUT with the whole override map + optional reason); optimistic preview; 412 → conflict dialog (DiffView: theirs vs mine per path). Primary: **Finalise** (DOC-06), disabled with the reason from `canFinalize`. History of changes (`history`): who, when, old → new, reason.
**States.** Locked (final): read-only banner "Finalised on … by …" + **Revise** (DOC-07). Not current: banner with a link to the latest version. Archived: read-only + restore for owners/admins. Viewer: read-only.
**AI twin.** "Draft with AI" fills ghost values only where the AI has evidence (LC 45A quote for the goods description); accept per field, then save as usual.
**Acceptance.** Changing the consignee off the LC shows a blocking finding and disables Finalise; going back to master data clears it; bank, amounts and LC terms can't be edited (lock reason shown).

### DOC-05 Document viewer — Focus `/documents/[id]` (C2, rework)

**Purpose.** One document: its pages, its key fields, its versions, what it's linked to; download; review.
**Layout.** Header: type + number, version chip, status, source, issuer, linked shipment/order chips; actions **Approve** / **Send back** (review), **Upload new version** (DOC-02 replace), Download, more (Edit details, Archive, Copy link). Left: page images (`pages[].image_url`) or the PDF (`PdfViewer`, lazy) with evidence boxes (`evidenceBoxes`). Right: key fields (`FieldList` rows from `toFieldViews`), each with its source — typed by a person, or read by AI with "Suggested by AI · 93% confident" and "Check this" under the threshold; missing expected fields listed with "Add". Tabs: Fields · Versions (DOC-08) · Linked records · History.
**Data.** `get_document`, `get_document_fields`, `correct_document_field`, `confirm_document_field`, `review_document`, `update_document`, `archive_document`, `download_document`, `render_document` (when `render_status = failed`).
**Interactions.** Click a field → its box; click a box → its field. J/K next/previous field to check (`reviewQueue`), Enter confirm, E edit. Send back opens a reason dialog. Archive dialog shows dependents on 409.
**States.** Rendering (pages pending) skeleton + "Prepare pages again" on failure; finalised read-only; archived; viewer read-only.
**Acceptance.** Field edits survive reload (optimistic + server); confirming a corrected field keeps "Corrected"; approving updates the shipment's required documents.

### DOC-06 Finalise — Dialog (C3, new)

**Purpose.** Lock the document. Lists the records it's attached to and what will change (status → Issued/Approved, the pending approval closes).
**Data.** `finalize_document`; `canFinalize` explains refusals (blocking rules listed with links to the findings). 409 `blocking_discrepancy` shows `blocking_rules`.
**Permissions.** `documents:finalize` (finance can finalise but not edit).
**Acceptance.** After finalising the editor is read-only and Revise appears; the approval for this document disappears from Approvals.

### DOC-07 Revise — Dialog (C3, new)

**Purpose.** Make the next version of a finalised generated document with a reason; the old one stays read-only.
**Data.** `revise_document` (`reason` ≥ 3 chars, `validateRevisionReason`); result lists `dropped_overrides` ("Dropped changes that no longer apply: …").
**After.** Opens DOC-04 on the new version. Received documents: the action is "Upload new version" (DOC-02) instead (`canRevise` → `not_generated`).

### DOC-08 Version history — Drawer (C3, new)

**Purpose.** Every version with who, when, why, status and the number of changes; diff any two.
**Data.** `list_document_versions` (`override_count`, `generated_status`, `revision_reason`), `diff_document_versions?against=` (`basis: data | fields`; `changes[]` with `label`, old → new).
**Layout.** Timeline list (newest first), "Compare with previous" default; DiffView rows by `label` (`pathLabel` fallback); download any version.
**Acceptance.** v2 of INV/0421/26 shows the buyer PO change; BL draft v2 vs v1 shows the vessel name.

### DOC-09 Consistency view — Focus `/shipments/[id]/consistency` (P1, new)

**Purpose.** Invoice vs packing list vs BL vs LC vs export declaration, field by field; mismatches first.
**Layout.** Matrix: rows = fields (consignee, notify, HS codes, packages, gross/net weight, containers, ports, LC number, on-board date…), columns = sources (`MASTER`, `LC`, then each current document); cells coloured by state (`match`, `mismatch` block/warn by severity, `missing`, `not_applicable` blank); click a cell → the document at the evidence; row → its discrepancies with **Accept** / **Dismiss** (note) / **Request correction** (recipient = the issuer's party + contacts → Approvals). Header: last run time, counts, **Run the check** (manual twin) and **Check with AI** (DOC-13).
**Data.** MOCK `GET /shipments/{id}/consistency` (`useConsistency`; the matrix logic is `logic/consistency.matrix` and can be computed client-side from check runs if the endpoint stays missing), `create_shipment_check_run`, `list_discrepancies`, `accept_discrepancy`, `dismiss_discrepancy`, `request_correction`.
**Phone.** One card per field with the differing values listed.
**Acceptance.** Fixing the CI's data and running the check marks that discrepancy fixed; decisions survive new runs.

### DOC-10 Document set — Focus (P1, new; MOCK endpoints)

**Purpose.** Pick documents, order them, originals/copies, merge into one PDF, send through Approvals.
**Layout.** Left: the shipment's current documents (checkbox, final or not); middle: the set (drag to reorder, ⌥↑/⌥↓, originals/copies steppers, "Use bank order" = `suggestedOrder`), totals (`setTotals`), LC coverage (`lcCoverage`: required documents present/missing); right: merged PDF preview. Actions: Save, **Merge** (disabled with the list of non-final documents), **Send** (recipient + contacts → Approvals), Archive.
**Data.** MOCK `/document-sets` (`useDocumentSets`, `useCreateDocumentSet`, `useUpdateDocumentSet`, `useMergeDocumentSet`, `useSendDocumentSet`, `useArchiveDocumentSet`).
**Acceptance.** Can't merge with a draft invoice; sending creates an approval and locks the set; can't archive while a courier carries its originals.

### DOC-11 Courier dispatch — Dialog (P1, new; MOCK endpoints)

**Purpose.** Record originals sent by courier: courier, waybill, contents, sent and delivered dates.
**Layout.** Courier select (`courier.names.*`), tracking number with live check-digit validation (`validateAwb` → `courier.problems.*`), recipient (party picker; country), contents (from a set or documents with originals/copies), note; status actions *Mark sent* / *Mark delivered* / *Returned*; tracking link (`trackingUrl`); transit days.
**Data.** MOCK `/courier-dispatches` (`useCreateDispatch`, `useUpdateDispatch`, `useArchiveDispatch`).
**Acceptance.** A mistyped DHL number is refused before saving; no tracking change once sent.

### DOC-12 Required documents editor — Drawer (C2, new)

**Purpose.** For a shipment: add a document the rules don't ask for, set owner and due date, mark one not needed.
**Layout.** List from `useShipmentRequirements` (sorted by `sortForEditor`: overdue first), each row: name, provider, needed-by stage, status (`requiredStatus.*`), owner (member picker), due date, note, the rule reasons (pack code + rule name, "from Kenya pack v3"), *Added by hand* chip. Actions: Add (document type + stage + provider + level), Edit (owner/due/note; name/level/stage/provider only for hand-added ones — `refusedFields`), Mark not needed (reason, `validateWaive`), Needed after all (unwaive), Refresh from rules.
**Data.** `shipment_requirements`, `add_shipment_requirement`, `update_shipment_requirement`, `waive_shipment_requirement`, `unwaive_shipment_requirement`, `refresh_shipment_requirements`.
**Global.** Document names and reasons come from the packs (labels per country); nothing India-specific.
**Acceptance.** Adding a duplicate is refused; the shipment's "outstanding for customs" updates.

### DOC-13 Document review with AI evidence — Focus `/documents/[id]/review` (AI, exists → rework on the contract)

**Purpose.** Review what the AI read: every value with its evidence box, confidence and why it was left for a person; the check's findings beside.
**Layout.** `ReceivedDocumentReview` (patterns): pages with boxes left; right: groups (`FIELD_GROUP_ORDER`), each field with value, "Suggested by AI · 93% confident" or "Check this", reasons (`sortedReasons` → `reasons.*`), second opinion, a "Why?" popover (model, prompt version, run in a details disclosure); progress (`reviewProgress`), J/K/Enter/E keyboard. Findings for this document from `list_discrepancies?shipment_id` filtered by `subject_document_id`, with Accept/Dismiss/Request correction. Header: extraction status (`extraction.*`), **Read again**, **Check with AI** (shipment), Approve when nothing is left.
**Data.** `get_extraction` (`useExtraction` polling), `extract_document`, fields endpoints, `ai_check_shipment` (`ai_reviews`: equivalent names explained; `corrections`: approvals drafted for other issuers' documents), thresholds (admins: `list_thresholds`, `set_threshold`, `calibrate_thresholds` in a settings panel).
**AI off.** Document reading off → the screen becomes DOC-05's manual entry (fields typed by hand, no confidence); Document check off → "Run the check" only.
**Acceptance.** Seal numbers (62%) come first; confirming moves to the next; the AI never overwrites a confirmed value on "Read again".

### TPL-01 Document templates — Page `/settings/templates` (C1, new)

**Purpose.** One row per document type with its active template per language.
**Layout.** Table: type, default template per language (chips: EN · PT · ES…), variants count, last changed; row → TPL-02. Archived toggle (restore). Built-ins listed as "EximFlow standard" (copy to customise).
**Data.** `list_templates`, `list_builtin_templates`, `restore_template`; `settings:manage` for writes.

### TPL-02 Template settings — Page `/settings/templates/[type]` (C1, new)

**Purpose.** Letterhead, logo, signature/stamp, footer, field defaults, declarations text, source; live preview.
**Layout.** Left: name, language, variant, default switch, active switch, letterhead lines (≤ 6, `validateLetterhead`), logo/letterhead images (`get_brand`, `put_logo`, `put_letterhead`), source editor (code area with line numbers; errors from `validateTemplate` while typing and 422 `line` from the server), declarations text. Right: preview (`useTemplatePreview` → `preview_template`, sample data). Language picker previews the built-in for that language.
**Data.** `get_template`, `create_template`, `update_template` (If-Match), `delete_template`, `preview_template`, brand endpoints.
**Acceptance.** A typo in a value name shows the line; an invoice template that doesn't print the total is refused with the missing keys; making one default clears the other default of that language.

### TPL-03 Buyer variant — Dialog (P1, new; MOCK endpoints)

**Purpose.** Per-buyer overrides: language, base template, layout options (HS codes, net weight, origin per line, prices on the packing list, buyer PO, amount in words), wording (declaration, payment note, marks note, footer).
**Data.** MOCK `/templates/{doc_type}/variants` (`useTemplateVariants`, `useCreateVariant`, `useUpdateVariant`, `useArchiveVariant`); defaults `defaultVariantOptions(type)`.
**Document language per buyer.** The variant's `locale` wins over the party's `language` (PTY-03 edits that one, `update_party`); `documentLocale` resolves document → variant → buyer → workspace; `availableLanguages` limits the picker to languages with a template.
**Acceptance.** One variant per buyer and type; the Paulista invoice previews in Portuguese.

### TPL-04 Template designer — Focus `/settings/templates/[type]/design` (P2, built)

**Purpose.** Lay a document out from blocks instead of writing template source.
**Layout.** Palette of blocks (letterhead, title, number and date, parties, references, route, description of
goods, line items, totals, packing summary, terms, declaration, notes, signature, footer) · the page as a column of
block sketches with their real labels · the picked block's inspector (what it prints, ticked and ordered, labels in
the template's language, alignment, parties side by side, heading and text, stamp box) · live preview on sample data
with the picked block outlined. 1680 px and up: four columns; 1024–1679: palette, page, and Block/Preview tabs;
below 1024: Page/Block/Preview tabs and an "Add a block" sheet.
**Interactions.** Drag from the palette onto the page (drop line), drag blocks to reorder, ⌥↑/⌥↓ on a focused block,
arrow buttons (44 px on phones), Delete removes, ⌘Z/⌘⇧Z undo and redo (typing in one field is one step), ⌘S saves.
Blocks that print what the type must print (`AGREEMENT_KEYS`: number, date, buyer, total and currency; packages on
a packing list) show a lock and can't be removed or switched off.
**Source.** `layoutSource(layout)` writes an ordinary template (`{{ }}`, `{% for %}`, `{% if %}`; typed text is
escaped, braces included) with the layout in line 1 as `<!-- eximflow-layout:v1 base64 -->`. `readLayout(source)`
opens it again, and reports `edited` when the source was changed by hand after (the designer then asks before
replacing it) or `none` for a hand-written template. A template still on the EximFlow standard opens straight on
the standard blocks. Save = `update_template({source})` with If-Match, or `create_template` when the type only had
the standard. TPL-02 shows the declaration, footer and stamp box of a designer layout as fields.
**States.** Loading skeleton · error with retry · hand-written / edited choice · read-only (viewer, archived) ·
"must print" warning from `validateTemplate` · save errors with the server's line.

## 2. AI twins and evidence (plan §6.2, §6.3, §6.10)

| Where | AI | Manual twin |
|---|---|---|
| DOC-03/04 | AI assist on generation (LC 45A goods description, verified quote only) | Draft from records; edit data |
| DOC-05/13 | Document reading: values with evidence boxes and confidence; auto-accepted only when every signal agrees | Type the fields (`correct_document_field` on a field the AI didn't find) |
| DOC-09/13 | AI check: name/address equivalence, correction drafts into Approvals | Run the check; accept/dismiss; request correction |

No evidence, no value: a field without an evidence box is never auto-accepted (`no_evidence_box`). Every AI value has
the AI mark; "Why?" lists the reasons and the run.

## 3. Global and pack notes

- Documents print in the buyer's language (templates per language; built-ins en/es/pt/fr/de/ar/zh); Arabic documents render RTL (`dir="rtl"` in the source); codes, numbers and references stay LTR.
- Required documents, their names and reasons come from the country packs (CORE, IN, KE, EU…); export/import declaration labels via `packTerm` ("Shipping bill", "EEI", "Export declaration (MRN)").
- Amounts are decimal strings in the document's currency (JPY without decimals on the Kansai invoice); weights in kg with three decimals; dates via `lib/format.ts` in the workspace zone.
- Party ids, tax ids and addresses print as the party's country formats them; nothing defaults to India.

## 4. Stage 2: screens (built)

| Screen | Where | File |
|---|---|---|
| DOC-01 Documents | `/documents` (table · board; `?shipment=<id|ref>` filters to one shipment and shows its paperwork strip) | `components/documents/documents-screen.tsx`, `shipment-strip.tsx` |
| DOC-02 Upload | `/documents?upload=1[&shipment=<id>]`; new version from DOC-05 (`?upload=1` on the viewer) | `upload-dialog.tsx` |
| DOC-03 Generate | `/documents?generate=1[&type=CI][&shipment=<id>]` | `generate-dialog.tsx` |
| DOC-04 Editor | `/documents/[id]/edit` | `document-editor.tsx` |
| DOC-05 Viewer | `/documents/[id]` (`?versions=1`, `?revise=1`, `?upload=1`, `?box=`) | `document-viewer.tsx`, `page-viewer.tsx`, `field-review.tsx` |
| DOC-06 Finalise · DOC-07 Revise | dialogs from DOC-04/05 | `lifecycle-dialogs.tsx` |
| DOC-08 Versions | drawer (`?versions=1`) and the Versions/Compare tabs | `versions.tsx` |
| DOC-09 Consistency | `/shipments/[id]/consistency` (id or ref) | `consistency-screen.tsx`, `discrepancies.tsx` |
| DOC-10 Document set | `/document-sets/[id]`, `/document-sets/new?shipment=<id>` | `set-screen.tsx` |
| DOC-11 Courier | `/documents?dispatch=new|<id>&shipment=<id>` | `dispatch-dialog.tsx` |
| DOC-12 Required documents | `/documents?required=<shipment id>` | `requirements-drawer.tsx` |
| DOC-13 Review with AI evidence | `/documents/[id]/review` | `review-screen.tsx` (+ thresholds drawer for admins) |
| TPL-01 Templates | `/settings/templates` | `templates-screen.tsx` |
| TPL-02 Template settings | `/settings/templates/[type]` (`?template=<id>`, `?new=<builtin ref>`) | `template-screen.tsx` |
| TPL-03 Buyer variant | dialog on TPL-02 | `variant-dialog.tsx` |
| TPL-04 Designer (P2) | `/settings/templates/[type]/design` (`?template=<id>`, `?lang=<locale>` for a standard) — drag-and-drop layout from blocks, live preview | `template-designer.tsx`, `lib/api/documents/logic/layout.ts` |

Other modules link by URL: a shipment's documents tab links `/documents?shipment=<id>` and the dialogs above;
documents link back to `/shipments/<id>`, `/sales/orders/<id>`, `/purchasing/orders/<id>` and `/approvals`.

Notes:
- The screens use this module's hooks directly. The patterns' `GeneratedDocumentSurface` / `ReceivedDocumentReview`
  stay for other modules' simple cases; DOC-04/05/13 need the findings, overrides, lock reasons, change log, review
  queue, signals and the check beside the pages, so they compose the same primitives (Dialog, Drawer, DiffView,
  ExplainPopover, Confidence, ErrorPanel, HistoryList, ListPage, DataTable, Board) themselves.
- Record labels (shipment refs, parties, contacts) come from `lib/api/documents/records.ts`: the owning modules'
  endpoints in http mode, the documents demo world in mock mode (so ids line up).
- Old demo ids (`doc-bl-0409`…) still used by other modules' fixtures redirect to the contract documents in mock mode
  (`lib/api/documents/legacy-aliases.ts`). The pre-contract `legacy` layer is deleted.
- `tests/e2e/documents.spec.ts` covers the acceptance flows (desktop + phone); samples in `tests/e2e/samples/documents.json`.
