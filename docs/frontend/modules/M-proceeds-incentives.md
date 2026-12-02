# M — Proceeds, refunds and incentives (module spec)

*2 Dec 2026. Build checklist for screen group M (SCREEN_INVENTORY §M "Realisation, incentives and licences").
Data: `lib/api/proceeds` (realisations, inward remittances, certificates, extension/write-off requests) and
`lib/api/incentives` (claims, scrips, licences, compliance calendar). i18n namespace: `proceeds`.*

## Global first

The inventory titles this group "India pack", but nothing here is India-by-default:

- **Realisation** exists only where the workspace's home pack has a realisation scheme
  (`RealisationRead.pack_code`, `stages[]`, `filing_name`, `deadline`). Stage names, reference labels and the
  certificate's name come from each record (`stages[].name`, `reference_label`, `filing_name`) and from the pack
  (`useCountryPack(home).realisation`). India today: *Payment received → IRM / FIRA / bank advice received →
  e-BRC filed → e-BRC issued*, deadline from effective-dated pack periods (15 months; 9 before the 2026 change).
  A pack without a scheme: the Realisation nav item and PAY-01 tile are hidden; direct URL shows "Your country
  pack doesn't track proceeds realisation" (empty state, not an error).
- **Inward remittances** use the pack's remittance scheme (`reference_label`, `bank_code_label`,
  `branch_code_label`, purpose codes). India: IRM number, AD code, IFSC, purpose P0102. Other packs: their own
  bank message or nothing (409 `remittances_not_in_pack` → empty state).
- **Incentives** are the pack's programmes (`programme_code`, `programme_name`, `declaration_fields`). India:
  RoDTEP, duty drawback, IGST refund. Other packs show their equivalents (e.g. a drawback programme) or the
  page reads "No export incentive programmes in your country pack".
- **Licences and compliance calendar** (P1) come from pack registrations and licence schemes (India: Advance
  Authorisation, EPCG; LUT, IEC update, RCMC). Labels from the pack; dates in the workspace time zone.
- Declaration words via `packTerm(home, "exportDeclaration")` ("Shipping bill", "EEI", "Export declaration
  (MRN)") — never hard-coded "SB".

## Shared rules

- Money display, hidden amounts, permissions, versions and live updates as in `L-money.md`. Reads need
  `finance:read` (realisation and incentives also accept `trade:read` for status, amounts hidden); writes
  `finance:write`.
- **Nothing is filed for you.** e-BRC data is drafted (`filing_draft`) for a person to check and submit;
  incentive declaration problems become correction requests to the customs broker through Approvals
  (`amendment_approval_id`). Extension/write-off letters are drafted, a person sends them.
- Live updates (`lib/api/proceeds/stream.ts`, `lib/api/incentives/stream.ts`): `realisation.*`, `remittance.*`,
  `certificates.*` → realisations + irms + ebrcs + payments summary; `incentive.*` → incentives + payments summary.

## Data map

| Module | Operations |
|---|---|
| `lib/api/proceeds` | `list_realisations` GET /realisations · `record_realisation_stage` POST /realisations/{realisation_id}/stages · `list_irms` GET /irms · `create_irm` POST /irms · `get_irm` GET /irms/{irm_id} · `allocate_irm` POST /irms/{irm_id}/allocations · `undo_irm_allocation` DELETE /irms/{irm_id}/allocations/{allocation_id} · `list_ebrcs` GET /ebrcs · `import_ebrcs` POST /ebrcs/import · MOCK `GET/POST /realisation-requests`, `PATCH /realisation-requests/{id}` |
| `lib/api/incentives` | `list_incentives` GET /incentives · `create_incentive` POST /incentives · `get_incentive` GET /incentives/{incentive_id} · `update_incentive` PATCH /incentives/{incentive_id} · MOCK `/scrips` CRUD + `/transfer` `/utilise` · MOCK `/licences` CRUD + `GET/POST /licences/{id}/links` · MOCK `GET /compliance/calendar` |

---

## RLS-01 Realisation — Page `/payments/realisation` (C6, rework)

**Purpose.** Per export declaration / invoice: the realisation deadline from pack rules, what is realised, what is
outstanding, and the next step.

**Layout.** List page. Header: pack scheme name ("Export realisation (FIRA, e-BRC)"), count, Export. Quick
filters: Open, Deadline in 30 days, Past deadline, Complete. Columns: declaration ref + date (mono), invoice
ref, buyer, amount, realised on, stage track (pips per `stages[]`, done/next), deadline (countdown tone; block
when `deadline_passed`), status pill. Row action: **Record next step** (the next manual stage), **Prepare e-BRC
data** when `filing_draft` exists (opens drafted fields to copy/download; never filed automatically).
Tabs: Register · Inward remittances (RLS-02) · Certificates (e-BRC import, RLS-04).

**Data.** `useRealisations({ status, stage, invoice_id, shipment_id })` (`list_realisations`, infinite),
`useRecordRealisationStage()` (If-Match optional). Logic: `realisationProgress()` (done/total, next stage,
deadline tone), `stageProblem()` (port of the backend: cancelled/complete refused, stage unknown, stage recorded
by payment is automatic, out of order → "Record X first").

**States.** Pack without scheme (empty state above); cancelled realisations (struck, "Payment match undone");
hidden amounts; 409 copy.

**Acceptance.** Record bank advice → filing draft appears; record e-BRC filed then issued → complete; recording
out of order shows "Record IRM / FIRA / bank advice received first."

## RLS-02 Inward remittances (IRM) — Tab `/payments/realisation/irm` (C6, new)

**Purpose.** Bank-reported inward remittances with amounts and mapping status.

**Layout.** Columns: reference (pack label, mono), remittance date, remitter + country flag, amount, purpose
(code + label), mapped, available, status (unallocated, partly, mapped), certificate eligible. Header: **Record
IRM** (dialog: fields with pack labels and format checks). Row → drawer with mappings + Map (RLS-03).

**Data.** `useRemittances({ status, customer_id, payment_id, q })`, `useRemittance(id)`, `useCreateRemittance()`.
Logic: `remittanceProblem()` (reference / bank code / branch code / purpose formats per pack scheme; precision;
linked payment's currency must match).

**Acceptance.** Duplicate reference refused; purpose "P0102" accepted, "X1" refused with "Purpose codes look like
P0102."

## RLS-03 Map IRM to shipping bill — Dialog (C6, new)

**Purpose.** Allocate remittance amounts to export declarations and/or invoices.

**Layout.** Grid: target (invoice picker or declaration by number + date + port), amount; running "available"
bar. Undo mapping with a reason from the drawer.

**Data.** `useAllocateRemittance(id)`, `useUndoRemittanceAllocation(id)`. Logic: `remittancePlanProblem()` (each line
names a target; sum ≤ available; invoice issued, same currency, not over its value).

**Acceptance.** Over-mapping refused with the available amount; undo returns the amount to available.

## RLS-04 Record e-BRC — Dialog (C6, rework)

**Purpose.** Enter certificate numbers for a realisation, or upload the issuer's file (India: DGFT e-BRC Excel).

**Layout.** Two paths: *Enter number* (records the last stage: `record_realisation_stage { stage: "ebrc_issued",
reference }`) and *Upload file* (`import_ebrcs` → result: rows, matched, unmatched, ambiguous, duplicates, issues
per line). Certificates tab lists `list_ebrcs` with match status and links to realisations.

**Data.** `useCertificates({ match_status, q })`, `useImportCertificates()` (multipart),
`useRecordRealisationStage()`.

**Acceptance.** Upload matches by declaration ref + realised amount; ambiguous rows listed for a person.

## RLS-05 Extension or write-off request — Dialog (P1, new · MOCK)

**Purpose.** Ask the bank for more time, or to write off / reduce an unrealised amount.

**Fields.** Type (extension, write-off, reduction), declarations (multi), reason, requested date (extension) or
amount (write-off/reduction). Generates the letter to the bank as a document draft (documents module); status:
draft, sent (after a person sends it through Approvals), approved by bank, rejected.

**Data.** `useRealisationRequests()`, `useCreateRealisationRequest()`, `useUpdateRealisationRequest()` —
`// MOCK: GET/POST /realisation-requests`, `PATCH /realisation-requests/{id}`. Logic:
`realisationRequestProblem()` (extension date after current deadline; write-off ≤ outstanding; at least one
declaration; reason required).

## INC-01 Incentives — Page `/payments/incentives` (C6, rework)

**Purpose.** Per export declaration: each programme's claim — expected, claimed, sanctioned/scroll, received,
blockers.

**Layout.** Header with totals per programme (expected/claimed/received per currency). Group by programme
(board-like sections) or table. Columns: declaration ref + date, shipment, programme, expected, claimed,
received, scrip/scroll ref, claim deadline (countdown), status pill (eligible, blocked, claimed, sanctioned,
received, rejected, expired), blockers (messages; "Ask the customs broker to amend" when action is
`amend_declaration`; "Waiting for approval" when `amendment_approval_id`).

**Data.** `useIncentives({ status, programme, shipment_id })`, `useIncentive(id)`, `useCreateIncentive()`.
Logic: `incentiveTotals()` (per programme per currency), `nextStatuses()`.

**AI twin.** The collections desk drafts amendment requests to the broker (Approvals); AI off → blockers still
shown, the person writes to the broker from the record.

**Acceptance.** Blocked claim shows blockers and the drafted amendment approval; pack with no programmes shows
the empty state.

## INC-02 Update claim — Dialog (C6, new)

**Fields.** Status (manual statuses only: claimed, sanctioned, received, rejected, expired), claimed amount,
sanctioned/scroll ref, received amount + credit date, claim deadline, declaration ref/date, broker, notes,
declaration facts (pack `declaration_fields`, PackForm).

**Data.** `useUpdateIncentive(id)` (If-Match). Logic: `incentiveUpdateProblem()` (eligible/blocked are computed:
409 `status_computed`; claimed refused while blockers exist: `claim_blocked`; received needs `received_amount`:
`credit_amount_required`; amounts need a currency; precision).

**Acceptance.** Mark received without amount → inline error before submit; with amount → status received,
summary "incentives due" drops.

## INC-03 RoDTEP scrips — Tab `/payments/incentives/scrips` (P1, new · MOCK)

**Purpose.** Duty credit scrips: balance, expiry, transfer (sale) or use against imports.

**Layout.** Columns: scrip no., issued, expiry (countdown), face value, utilised, transferred, balance, status.
Actions: Transfer (buyer, amount, price → realised %), Utilise (bill of entry ref, amount).

**Data.** `useScrips()`, `useTransferScrip()`, `useUtiliseScrip()` — `// MOCK: /scrips…`. Logic: `scripBalance()`, `scripStatus()`,
`scripProblem()` (no use beyond balance, after expiry, or on a fully used scrip).

## LIC-01 Licences — Page `/licences` (P1, new · MOCK)

**Purpose.** Advance Authorisation / EPCG (pack schemes) with export obligation due dates.

**Layout.** Columns: licence no., scheme, issued, import validity, EO period end (countdown), import entitlement
used %, EO fulfilled %, EODC status.

**Data.** `useLicences()` — `// MOCK: /licences` CRUD. Logic: `licenceProgress()`.

## LIC-02 Licence record — Page `/licences/[id]` (P1, new · MOCK)

Header facts; tabs: Import entitlement (items: allowed qty/value vs used via bills of entry), Export obligation
(required value/qty vs fulfilled via export declarations), Links, History. `useLicence(id)`,
`useLicenceLinks(id)`.

## LIC-03 Link to licence — Dialog (P1, new · MOCK)

Link an export declaration line (fulfils EO) or a bill of entry line (uses entitlement). `useLinkLicence(id)` —
`// MOCK: POST /licences/{id}/links`. Logic: `licenceLinkProblem()` (import beyond entitlement refused; link after
licence expiry refused; duplicate line link refused).

## CMP-01 Compliance calendar — Page `/compliance` (P1, new · MOCK)

**Purpose.** Renewals and obligations due: LUT renewal, IEC annual update, RCMC, certificate and licence expiry,
EO due, realisation deadlines.

**Layout.** Calendar (month) + agenda list grouped by week; each item: kind, subject, due date (countdown tone),
source link. Filter by kind.

**Data.** `useComplianceCalendar({ from, to })` — `// MOCK: GET /compliance/calendar`. Logic:
`calendarBuckets()` (overdue, this week, this month, later).

## Phone and responsive notes

Realisation and incentives lists become cards (declaration ref, invoice, amount, stage pips, deadline). Mapping
grid stacks per line with a sticky "available" bar. Calendar becomes the agenda list on phones.

## Test plan (stage 2)

Unit (done in stage 1): stage order guards, deadline tone, remittance validation and plan, certificate import
matching, incentive status guards and totals, scrip/licence/request guards, calendar buckets, mock adapters.
E2E (`tests/e2e/proceeds.spec.ts`): allocate a payment → realisation starts → record bank advice → filing draft →
e-BRC issued → complete; IRM map + undo; incentive blocked → fix declaration facts → eligible → claimed →
received; pack without scheme shows empty states; viewer hidden amounts; phone.

## Stage-1 data layer (done) — where things are

| Need | Module |
|---|---|
| Realisation schemes (stages, effective-dated periods), stage guards, filing draft, progress | `lib/api/proceeds/logic.ts` (`REALISATION_SCHEMES`, `stageProblem`, `applyStage`, `realisationProgress`) |
| Remittance schemes and mapping checks, certificate CSV and matching, requests | `lib/api/proceeds/logic.ts` |
| Programmes and blocker rules per pack, claim guards, totals, scrips, licences, calendar | `lib/api/incentives/logic.ts` (`PROGRAMMES`, `evaluateBlockers`, `incentiveUpdateProblem`) |
| Hooks | `lib/api/proceeds/hooks.ts`, `lib/api/incentives/hooks.ts` |
| Mock state | shared money mock (`lib/api/payments/mock/db.ts`; P1 in `p1.ts`) |

## Stage-2 screens (built) — where things are

| Id | Route | Component |
|---|---|---|
| RLS-01 | `/payments/realisation` (`?invoice=` filters to one invoice) | `components/money/proceeds/realisation-screen.tsx` (record next step, filing-data drawer with copy/CSV) |
| RLS-02/03 | `/payments/realisation/irm` (`?new=1&payment=` prefills from a receipt) | `components/money/proceeds/remittances-screen.tsx` (record, map to invoices or declarations, undo) |
| RLS-04 | `/payments/realisation/certificates` | `components/money/proceeds/certificates-screen.tsx` (upload and match, enter a number) |
| RLS-05 | `/payments/realisation/requests` | `components/money/proceeds/requests-screen.tsx` (draft → Approvals → sent → bank decision; letter at `/print/bank-letter/<id>`) |
| INC-01/02 | `/payments/incentives` | `components/money/incentives/incentives-screen.tsx`, `claim-dialogs.tsx` |
| INC-03 | `/payments/incentives/scrips` | `components/money/incentives/scrips-screen.tsx` |
| LIC-01 | `/licences` | `components/money/licences/licences-screen.tsx` |
| LIC-02/03 | `/licences/[id]` | `components/money/licences/licence-screen.tsx` |
| CMP-01 | `/compliance` | `components/money/licences/compliance-screen.tsx` (agenda by urgency, month calendar on desktop) |

Packs without a realisation scheme, remittance messages or programmes get an empty state (`NoScheme`, "No
programmes for your country"), never an error. Stage names and codes come from each record, labels from the pack.

**Completion audit (2 Dec).** An unmatched or ambiguous certificate row opens *Enter number* with its number and issue
date filled in (`?record=number&number=…`): the person picks the realisation it completes. Compliance kind chips come
from the whole calendar, so picking one kind keeps the others on offer. Flows for scrips (use, transfer), requests,
certificates, licence links and the calendar are in `tests/e2e/money-more.spec.ts`.

