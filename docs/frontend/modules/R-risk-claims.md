# R — Risk and claims (module spec)

*2 Dec 2026. Build checklist for screen group R (SCREEN_INVENTORY §R: CLM-01, CLM-02, INS-01, SCR-01) plus the pieces
other modules render from this data (PTY-10 screening slice on the party, the insurance panel on a shipment, PRN-16).
Plan: FRONTEND_PLAN §3 (design), §5 (patterns), §6 (AI), §7 (global), §12 (done). Data: `lib/api/{risk,claims}`.
i18n namespace: `risk` (claims, screening and insurance all live in it). Stage 1 (this file + data layer) is done;
stage 2 builds the screens against these hooks.*

## Ground rules for every risk screen

- **Nothing is in openapi.json yet.** Every endpoint below is planned (API_PLAN §15, §7, §3 PTY-10/SCR-01) or follows
  the backend's screening design on branch `feat/screening` (plan G1-screening, ADRs 0234/0235). The http adapters
  call the planned paths with `request()` and carry `// MOCK: <METHOD path> not in openapi.json`; types are
  hand-written in `lib/api/{risk,claims}/types.ts`. When the backend ships them: `pnpm api:types`, swap each type for
  `Schema<"…">`, swap `request()` for `api.*`, delete the `// MOCK:` line. Proposed operationIds are given in the
  data map so `x-screens` can be checked both ways.
- **Money** is a decimal string + ISO code. Totals, uplifts, premiums, payouts, nets and conversions use
  `lib/api/risk/decimal.ts` (BigInt, scale 8, ISO 4217 minor units, half away from zero). Display through
  `lib/format.ts` only. Never sum across currencies: register totals are per currency (`sumByCurrency`).
  Claims carry `claimed_base` + `fx_rate` (workspace base currency): show with `formatBaseEquivalent`.
- **Versions.** Claims, policies, declarations and screening matches are versioned; every write sends
  `If-Match: W/"<version>"` (hooks take `version`); 412 → ConflictDialog; 428 is a bug.
- **Errors by kind.** 422 → field errors (`err.fieldErrors`, keys like `claimed.amount`, `survey.report_evidence_id`);
  409 with `code` → a state guard (`not_allowed`, `settlement_pending`, `time_barred`, `already_decided`,
  `cancel_instead`, `withdraw_first`, `duplicate_policy_no`, `currency_locked`, `not_editable`…): show the catalogue
  text for that code next to the action; `has_dependents` → ArchiveDialog with `err.dependents`.
  Copy: `risk.<area>.issues.<group>.<code>`, the same English as the mock's `detail` (coverage test keeps them equal).
- **Approvals (hard rule 4).** Lodging a claim or declaring a shipment to an insurer is the person's own send (their
  click is the approval, as with shipping instructions, ADR 0096). Money leaving the company — a **refund** or a
  **write-off** — is never final on one person's say: `PUT …/settlement` leaves it `approval.status = pending` and a
  *second* person with `claims:settle` approves (`settlementApprovalRefusal` → `same_person`). The UI says
  "Waiting for a second approval" and never implies the money went.
- **Screening holds.** Other modules get `409 screening_unresolved` when confirming an order or finalising a
  document for a party with an undecided match. They render the shared hold banner (`risk.screening.hold.*`) with a
  link to SCR-01 filtered to that party (`?party_id=…&has_pending=true`). `SCREENING_HOLD_CODE` is exported.
- **Permissions.** Reads: `trade:read` (claims, insurance), `master:read` (screening). Writes: `trade:write`
  (claims, declarations), `master:write` (screen now), `settings:manage` (policies), and two P1 permissions not in
  the generated enum yet: `screening:decide` and `claims:settle` (owner, finance; `riskPermissionsFor(role)` in mock
  mode). Gate with `usePermission`; hide actions, don't disable-with-no-reason.
- **Live updates.** `registerRiskStream()` / `registerClaimsStream()` (on import): `screening.*`,
  `screening_match.*` → log + the party's slice + party record; `insurance_policy.*` → policies;
  `insurance_declaration.*` → declarations + that policy's usage + the shipment; `claim.*` → register, board, record,
  its policy's open-claims count, the shipment.
- **Global.** Nothing assumes India. Lists screened are global (US, UK, UN, EU, CA, AU, CH). Claims and policies in any
  currency; the time bars are international conventions (Hague-Visby carrier notice 3 days / suit 1 year); credit
  insurance periods come from the policy. Names render in original script (Arabic, Cyrillic, Chinese) with `dir=auto`.
- **Synthetic data.** Fixtures cover DE, AE, BR, KE, VN, US, EE, TR, ID, AZ buyers; CN, PE, IN suppliers; SG/DE
  forwarders; IN/AE brokers; GB/FR insurers; a DK carrier. Every listed sanctions entry is invented.

## Data map

| Hook / module | Planned endpoint (proposed operationId) | Screens |
|---|---|---|
| `useScreeningLists` · `riskApi.listScreeningLists` | `GET /screening-lists` (`list_screening_lists`) | SCR-01 |
| `useScreenings(filters)` | `GET /screenings?q&status&party_id&trigger&list&has_pending&from&to&cursor&limit` (`list_screenings`) | SCR-01 |
| `useScreening(id)` | `GET /screenings/{screening_id}` (`get_screening`) | SCR-01 drawer |
| `usePartyScreenings(partyId)` | `GET /parties/{party_id}/screenings` (`list_party_screenings`) | PTY-10, SCR-01 |
| `useRunScreening()` | `POST /parties/{party_id}/screenings {context?}` (`screen_party`) | SCR-01, PTY-10 |
| `useDecideMatch(screeningId)` | `POST /screening-matches/{match_id}/decide {decision, reason}` + If-Match (`decide_screening_match`) | SCR-01 |
| `usePolicies` / `usePolicy` | `GET /insurance-policies` · `GET /insurance-policies/{policy_id}` | INS-01 |
| `useCreatePolicy` / `useUpdatePolicy` / `useArchivePolicy` | `POST /insurance-policies` · `PATCH …/{policy_id}` · `DELETE …/{policy_id}` | INS-01 |
| `useDeclarations` / `useDeclaration` | `GET /insurance-declarations?policy_id&shipment_id&status` · `GET …/{declaration_id}` | INS-01, SHP insurance panel |
| `useCreateDeclaration` / `useUpdateDeclaration` / `useArchiveDeclaration` | `POST /insurance-declarations` · `PATCH …/{id}` · `DELETE …/{id}` | INS-01 |
| `useTransitionDeclaration(id)` | `POST /insurance-declarations/{id}/transitions {to: declared│certified│cancelled}` | INS-01, PRN-16 |
| `useClaims(filters)` / `useClaimBoard(groupBy)` | `GET /claims?q&kind&direction&status&party_id&shipment_id&policy_id&open&include_archived[&group_by]` (`list_claims`) | CLM-01 |
| `useClaim(id)` | `GET /claims/{claim_id}` (`get_claim`) | CLM-02 |
| `useCreateClaim` / `useUpdateClaim` / `useArchiveClaim` | `POST /claims` · `PATCH /claims/{id}` · `DELETE /claims/{id}` | CLM-01/02 |
| `useTransitionClaim(id)` | `POST /claims/{id}/transitions {to, reason?}` (`transition_claim`) | CLM-02 |
| `useSettleClaim(id)` | `PUT /claims/{id}/settlement` (`settle_claim`) | CLM-02 |
| `useDecideSettlement(id)` | `POST /claims/{id}/settlement/decide` — inferred | CLM-02 |
| `useAddRecovery(id)` | `POST /claims/{id}/recoveries` — inferred | CLM-02 |
| `useAddEvidence(id)` / `useRemoveEvidence(id)` | `POST /claims/{id}/evidence` (multipart) · `DELETE …/evidence/{evidence_id}` — inferred | CLM-02 |

Pure logic (unit-tested): `lib/api/risk/logic/{screening,insurance,matcher}.ts`, `lib/api/claims/logic.ts`.

---

## SCR-01 Screening log — Page `/compliance/screening` (P1, new)

**Purpose.** Every sanctions / denied-party check across parties and shipments, and the place an owner or finance
person decides potential matches so held orders and documents can move.

**Layout.** List page pattern (§5.1) under Compliance. Header "Screening log" + subtitle; secondary action
**Screen a party** (party picker → `useRunScreening`). Summary strip (`screeningSummary`): *Matches needing a decision*
(warn tone when > 0, click = quick filter), *Parties on hold*, *Screenings this month*. Quick filters: **Needs a
decision** (`has_pending=true`, default when any exist), All, Potential match, Clear. Filter builder: list (7 codes),
trigger, party, date range. Search `q` (party, listed name, order/shipment ref). Table columns: When (relative +
exact on hover, mono), Party (PartyChip + flag), Trigger (label; context ref chip → SO/shipment), Lists (count +
version tooltip "UK · version 2026-11-28"), Result (StatusLabel: Clear ok / Potential match warn), Matches
(`pending_count` of `match_count`), Screened by ("System" when null). Footer: "Lists last updated" with each list's
`current_version.fetched_at`. Row → **match drawer** (record pattern drawer):
- header: party, trigger + context, screened at, lists and versions;
- one card per match (`sortMatches`): matched name with the screened name side by side (highlight shared tokens via
  `normaliseName`), score "94% similar" (`scorePercent`), match type pill (`matchTone`), list + version, entity type,
  programmes, countries (flags), listed on, remarks, source link;
- pending card actions: **Clear match** / **Confirm match** → decide dialog (reason textarea, ≥ 10 chars, live count;
  help text per choice from `risk.screening.decide.*`); decided card shows who, when and the reason.

**Interactions.** `J/K` move rows, `Enter` opens the drawer, `C` clear / `F` confirm on the focused pending match
(only with permission). Decision is optimistic (`useDecideMatch`): the card flips, counts drop, rollback on error.
URL holds filters and the open screening id. "Screen a party" shows the result drawer straight away.

**States.** Skeleton rows; empty (`risk.screening.empty`); no matches needing a decision → calm ok banner; 412 on a
match → ConflictDialog ("Someone decided this match"); 409 `already_decided` → refresh card; forbidden (viewer) → no
decide buttons + `risk.screening.noPermission` hint; offline; lists outdated (`isOutdated`) → info chip "Re-screen
due" per party.

**Roles.** Read `master:read`; Screen a party `master:write`; decide `screening:decide` (owner, finance).

**AI twin.** None in the decision (hard rule 6: deterministic matching). Later, behind a switch: "Why might this be a
match?" explanation (backend not in scope). AI off changes nothing.

**Global.** Lists and names are global; original-script names (`name_kind = original_script`) render with
`dir="auto"` and the script font; dates in the viewer's zone.

**Acceptance.** (1) Owner opens "Needs a decision", opens Baltica Petrotrade, sees the exact match on its former
name, confirms with a reason → card shows Confirmed by Asha; party state `confirmed`. (2) Finance clears Al Noor's
strong match → hold banner disappears on the party. (3) Operations sees no decide buttons. (4) "Screen a party" on
Lakeshore → Clear in < 1 s (mock). (5) Phone 390: table becomes cards, drawer full-screen, decide buttons sticky at
the bottom with 44 px targets.

## PTY-10 Screening result (party record slice; owned by Parties, data from here)

The party record's Screening tab/dialog uses `usePartyScreenings(partyId)` + `useRunScreening()` and
`partyScreeningState(screenings, confirmedCount, lists)` for the header chip (never / clear / held / confirmed /
outdated). Note for the Parties module: `lib/api/parties` modelled PTY-10 as a *manual* log (`lists`, `result`,
`note`); the backend's design (G1) is automatic screening with list versions and per-match decisions. Use these hooks
for the backend shape; keep the manual record only if the owner still wants hand-entered checks.

## INS-01 Insurance policies — Page `/settings/insurance` (P1, new)

**Purpose.** The workspace's marine (open cover, single voyage) and credit insurance policies, what's declared under
each, and per-shipment declarations.

**Layout.** Settings page (shell §4) with two tabs: **Policies** and **Declarations**.
- *Policies*: cards (not a table; few rows) per policy: kind pill, policy no (mono), insurer + broker, period with
  status (`policyStatus`: upcoming / active / expiring ≤ 30 days warn / expired neutral), currency. Marine: clauses
  chips, per-shipment limit, annual limit with a usage bar (`usagePct`, `remainingCapacity`), rate %, deductible,
  uplift, declare-within days. Credit: insured %, max credit days, notification and waiting periods, discretionary
  limit, buyer-limits table (party chip, country, limit, status `limitTone`, valid to). Actions: **Add policy**
  (create drawer, kind first → kind-specific fields), Edit (drawer), Archive (ArchiveDialog lists open declarations
  and claims from `has_dependents`).
- *Declarations*: list pattern. Columns: Ref, Shipment (chip), Buyer, Route, Departure, Invoice value, Insured value,
  Premium, Status (`draft` neutral, `declared` info, `certified` ok, `cancelled` neutral), Certificate no, Late flag.
  Filters: policy, status, search. Row → drawer with the calculation shown step by step: invoice value (+ freight
  when the Incoterm excludes it) → CIF/CIP (`cifValue`, formula footnote for FOB/CFR) → × (1 + uplift) = insured value
  → × rate = premium (min premium noted). Actions by state: Edit (draft), **Declare to insurer** (draft), **Record
  certificate** (declared; certificate no.), **Cancel declaration** (reason ≥ 10; certified only before departure),
  Delete (draft only), Print PRN-16.

**Interactions.** Live recalculation in the create/edit drawer with `declarationFigures` + `validateDeclaration`
(client-side, same codes as the server) so problems show before saving (over per-shipment limit, over annual limit,
mode not covered, currency, freight needed, outside the period, already declared). Transitions optimistic.

**States.** Skeleton cards; empty (`risk.insurance.empty`) with Add policy; expired policies grouped last and muted;
archived hidden unless "Show archived" (`records:archived`); 409 `currency_locked`, `not_editable`,
`cancel_instead`, `already_departed`; late declaration warn chip ("Declared late").

**Roles.** Read `trade:read`; policies write `settings:manage` (nav item is gated the same); declarations
`trade:write`.

**AI twin.** "Draft with AI" on a declaration (`POST /ai/drafts {kind: "insurance_declaration", subject: shipment}`)
fills shipment, route, goods, invoice value from the shipment as ghost values; nothing saves itself. AI off → the
same fields prefilled from the shipment by hand-picking it.

**Global.** Any currency per policy; declarations must be in the policy currency (convert first — the drawer
offers the FX rate from Settings). Clauses are Institute Cargo Clauses (international). Labels in the catalogue.

**Acceptance.** (1) Ops declares EXP-2026-0421 under the open cover: insured 46 178.00, premium 34.63 USD (CIP
41 980 × 1.10 × 0.075 %), status Declared, the policy's usage rises. (2) An invoice above the per-shipment limit shows
the limit error before saving. (3) Archiving the open cover lists its open declarations. (4) Sales (no
settings:manage) sees policies read-only. (5) Phone: cards stack, drawer full-screen.

## CLM-01 Claims — Page `/claims` (P1, new)

**Purpose.** Every claim: buyers' claims against us (quality, quantity) and claims we file (transit damage with an
insurer or carrier, credit insurance, supplier quality), with status, amounts and deadlines.

**Layout.** List page pattern. Header "Claims" + subtitle; primary **New claim** (create drawer). Summary strip
(`registerSummary`): *Open against us* (count + exposure per currency), *Open filed by us* (count + expected per
currency), *Recovered this year* (per currency). Views: Table · Board (group by `status` (default), `kind`,
`direction`; `useClaimBoard`, per-group claimed totals per currency, `show_empty`). Quick filters: Open, Against us,
Filed by us, Needs approval (settlement pending), Time bar within 30 days. Filter builder: kind, direction, status
(multi), party, shipment, policy. Search `q` (ref, title, counterparty, buyer, shipment/invoice/order ref).
Columns: Ref (mono, pinned), Title, Kind, Direction pill, Counterparty (party chip + role), Shipment chip, Status
(`statusTone`), Claimed, Agreed/Settled, Net (`netOf`), Time bar (countdown tone from `claimDeadlines`), Owner.

**Interactions.** Row → CLM-02. Board drag between columns is **not** allowed (moves need guards and reasons) — board
is read-only; actions happen on the record. Export (CSV/XLSX) via the export pattern. Keyboard `N` new claim.

**States.** Skeleton; empty (`risk.claims.empty`); filtered-empty; archived (`include_archived`, owners/admins);
forbidden for viewers' create.

**Roles.** Read `trade:read`; create `trade:write`; amounts visible to all trade roles (no cost hiding: claims are
customer-facing values).

**AI twin.** **Draft with AI** on New claim: from a buyer's complaint email or a surveyor's report
(`POST /ai/drafts {kind: "claim", subject: message|document}`) — fills kind, direction, counterparty, shipment,
claimed amount, incident date and description as ghost values with evidence links; the person reviews and saves.
AI off: the same drawer by hand.

**Global.** Per-currency totals; base equivalents with rate; counterparties anywhere.

**Acceptance.** (1) Register shows 11 live claims; "Against us" exposure lists USD and AED lines separately. (2)
Board by status shows Draft → Withdrawn in machine order. (3) Quick filter "Needs approval" shows CLM-2026-0028.
(4) Phone: cards with ref, counterparty, status, claimed; filters in a sheet.

## CLM-02 Claim record — Page `/claims/[id]` (P1, new)

**Purpose.** Work one claim from first notice to settlement and recovery, with its evidence and deadlines.

**Layout.** Record page pattern (§5.2). Header: ref, title (inline edit), kind + direction pills, status, counterparty
chip, linked shipment / order / invoice chips, owner. **Status rail** of the machine (draft → lodged → survey →
negotiating → agreed → settled; rejected / withdrawn off-ramps) with the next actions (`nextStatuses`) as buttons
(**Lodge claim**, **Start survey**, **Move to negotiation**, **Record agreement**, **Mark rejected**, **Withdraw**),
each disabled with the guard's reason when `transitionIssues` returns codes (e.g. "Add at least one piece of
evidence"). **Deadlines** card (`claimDeadlines`): each with due date, days left, tone; hard ones labelled "Time bar".
**Amounts** card: Claimed (+ base equivalent), Assessed, Agreed, Settled, Recovered, Net (`netOf`); for insurer claims
the expected payout (`marinePayout` with the policy's deductible and the declaration's insured value) or credit
indemnity (`creditIndemnity` with the buyer's limit) shown as "Expected from insurer". Sections (tabs on desktop,
accordion on phone):
1. *Details* — description, quantity affected, dates (incident, discovered, notified, due date for credit), policy
   picker (insurer claims; credit vs marine enforced), owner.
2. *Evidence* — file drop (`addEvidence`, 25 MB, PDF/images/XLSX/DOCX/EML), list with kind, uploader, time; remove
   only while draft; open in the PDF viewer.
3. *Survey* — surveyor, appointed/inspected dates, location, report (pick from evidence), assessed loss, findings.
4. *Root cause* — cause select + corrective action (required before agreeing a buyer's claim).
5. *Settlement* — when agreed: method (per direction, `METHODS_BY_DIRECTION`), amount (prefilled = agreed, locked
   currency), date, reference; credit note → link to the created note; refund / write-off → "Waiting for a second
   approval" panel with **Approve payout** / **Reject payout** (reason) for another `claims:settle` person.
6. *Recoveries* — table + **Record recovery** (source, from, amount ≤ cap `recoverableCap`, date, reference).
7. *History* — `events` timeline (status moves with reasons, survey, evidence, settlement, recovery) + the shared
   History/Comments/Tasks panels when `claim` becomes a SubjectType.

**Interactions.** Every move/edit sends the loaded version; conflict → ConflictDialog. Moves needing a reason
(reject, withdraw, dispute a rejection) open a reason dialog (≥ 10 chars). Optimistic status with rollback.
Keyboard: `E` edit, `L` lodge, `.` actions menu.

**States.** Skeleton matching layout; not found; archived (read-only banner + Restore for admins when the API adds
it); settled/rejected/withdrawn read-only with the outcome summary; `settlement_pending` banner; time-barred draft
shows a block banner and no Lodge button; forbidden edits hidden; offline.

**Roles.** Edit/move `trade:write`; settlement, payout approval, recoveries `claims:settle`; archive `trade:write`
(drafts and closed claims; 409 `withdraw_first` otherwise; `has_dependents` lists the credit note / recoveries).

**AI twin.** "Draft with AI" on Survey (reads a surveyor's report into surveyor, dates, assessed loss, findings with
evidence highlights) and on Details (from the complaint). Purser prompt: "What's our exposure on open quality claims
with Verde Campo?". AI off: manual fields.

**Global.** Currency of the claim everywhere; base equivalent with rate and date; counterparties in any country;
dates in workspace zone with the port's zone shown for incident dates at a port.

**Acceptance.** (1) CLM-2026-0033 (draft, no evidence): Lodge disabled with "Add at least one piece of evidence";
upload a photo → Lodge works; event added. (2) CLM-2026-0029: set agreed 1 800 → Record agreement → Record settlement
(paid by insurer) as finance → Settled; Net 500.00 USD. (3) CLM-2026-0028: Meera (who proposed) can't approve
(`same_person` text); Asha approves → Settled. (4) CLM-2026-0015: recovery above 2 400 refused with "That would
recover more than the loss." (5) Stale version → ConflictDialog. (6) Phone: rail scrolls horizontally inside its
box, actions in a sticky bottom bar.

## Shipment insurance panel (owned by Shipments; data from here)

`useDeclarations({ shipment_id })` → status, insured value, premium, certificate; "Declare" opens the INS-01 drawer
prefilled. `useClaims({ shipment_id })` → claims chip list. PRN-16 prints a `certified`/`declared` declaration.

## Open questions for the owner / backend

1. Permission names for deciding matches and settling claims (`screening:decide`, `claims:settle` assumed).
2. Does archiving a settled claim with a credit note stay blocked (assumed: yes, the note points to it)?
3. Should `claim` become a generic `SubjectType` so History/Files/Comments/Tasks work on claims without the
   dedicated evidence endpoints?
4. Declarations in a currency other than the policy's: convert in the UI (assumed) or let the API convert?
5. Navigation: `/compliance/screening` is reached from Compliance (`nav.ts` `compliance` item lists SCR-01); no
   separate nav line is added.

## Stage 2 — built (2 Dec 2026)

| Screen | Route | Implementation |
|---|---|---|
| SCR-01 Screening log | `/compliance/screening` | `components/risk/screening/screening-screen.tsx`, `screening-drawer.tsx` (match cards, C/F keys, decide by reason), `screen-party-dialog.tsx` |
| INS-01 Insurance policies | `/settings/insurance` | `components/risk/insurance/insurance-screen.tsx` (policy cards, declarations table), `policy-drawer.tsx`, `declaration-form.tsx` (live premium), `declaration-drawer.tsx` (declare/certify/cancel; Print → `/print/insurance-declaration/<id>`, PRN-16 owned by print) |
| CLM-01 Claims | `/claims` | `components/risk/claims/claims-screen.tsx` (table, board, per-currency tiles, CSV), `claim-create-drawer.tsx` (Draft with AI) |
| CLM-02 Claim record | `/claims/[id]` | `components/risk/claims/claim-screen.tsx`, `claim-sections.tsx`, `claim-dialogs.tsx` |

Shared: `components/risk/kit.tsx` (P1 permission check `useRiskCan`, reason dialog, reset-on-open, URL params, CSV),
`lib/api/risk/lookups.ts` (parties, shipments, a shipment's documents: typed `list_parties` / `list_shipments` /
`list_documents` in http, the shared synthetic world in mock), `lib/api/claims/drafts.ts` (mock AI drafts for `claim`,
`claim_survey`, `insurance_declaration`). `Claim.settlement_pending` was added to the list row so "Needs approval"
filters without loading each record. Navigation: a `screening` line under Ship. e2e: `tests/e2e/risk-portals.spec.ts`.

### Completion audit (2 Dec 2026)

Clicked through every R screen in mock mode at 390/768/1024/1440/1920/2560 in light and dark. Fixes: the screening
log and claims register put the decision columns (result, matches / status, claimed) first so they're in view at 768;
claims hide Net by default so the register fits 1440, and a time bar more than 30 days out reads as a date. The
cover usage line uses compact amounts. Dialogs (reason, screen a party, claim moves, certify) use the primitive's
own footer and a padded `DialogBody`. e2e: "Layout across widths" in `tests/e2e/risk-portals.spec.ts`.
