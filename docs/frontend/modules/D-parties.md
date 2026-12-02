# D — Parties (module spec)

*2 Dec 2026. Build checklist for screen group D (23 screen ids) on top of F0. Sources: SCREEN_INVENTORY §D,
API_PLAN §3, `openapi.json` (`x-screens`), backend services `party_service.py`, `bank_account_service.py`,
`party_document_requirement_service.py`, `party_summary_service.py`, `memory_service.py`; plan §3.5, §5, §7, §10.*

Parties are everyone the company trades with or works through: buyers and consignees, suppliers, forwarders,
customs brokers, shipping lines, banks, insurers, inspection agencies, truckers. One record per legal entity,
with several **roles**. Global from day 1: the party's **country** drives its registrations (tax/trade ids
validated by that country's pack), address format and language; nothing assumes India.

---

## 0. Data layer (built in stage 1)

Everything below is done and tested; stage 2 builds screens on it only.

| Piece | Where |
|---|---|
| Types (generated contract + hand-written P1) | `lib/api/parties/types.ts` |
| Interface (one method per operation) | `lib/api/parties/api.ts` (`PartiesApi`) |
| http adapter (typed client `api.*`; `request()` for `// MOCK:` P1 endpoints) | `lib/api/parties/http.ts` |
| Mock backend (rules, permissions, 412/428/409, fixtures) | `lib/api/parties/mock/state.ts`, `mock/fixtures.ts`, `mock/ids.ts` |
| Mock behind generic ops (`callOp("list_parties")`, `useInfiniteOp`) | `lib/api/parties/mock/register.ts` (registered on import of `lib/api/parties`) |
| Mode switch per call | `lib/api/parties/adapter.ts` (`partiesApi`) |
| Query keys + live updates | `lib/api/parties/keys.ts` (`partiesKeys`, `partyEventKeys`; registered with `lib/api/stream` on import; mock writes emit the backend's events via `emitMockStreamEvent`) |
| Hooks | `lib/api/parties/hooks.ts` (re-exported from `@/lib/api/parties`) |
| Pure logic | `lib/api/parties/logic/*` (`@/lib/api/parties/logic`) |
| Catalogue | `messages/en/parties.json` (namespace `parties`) |
| Legacy layer for today's screens | `lib/api/parties/legacy/*` — delete with the old `components/parties/*` in stage 2 |

**Hooks.** `useParties(filters)` (infinite, `items`/`loadMore`/`hasMore`) · `usePartyBoard(groupBy, filters)` ·
`useParty(id)` · `usePartySummary(id)` · `useCreateParty` · `useUpdateParty(id)` · `useArchiveParty` ·
`useRestoreParty` · `useContacts/useAddContact/useUpdateContact/useArchiveContact/useRestoreContact` ·
`useAddresses/useAddAddress/useUpdateAddress/useArchiveAddress` ·
`useBankAccounts/useCreateBankAccount/useUpdateBankAccount/useArchiveBankAccount/useVerifyBankAccount` ·
`useDocumentRequirements/useCreate…/useUpdate…/useArchiveDocumentRequirement` · `usePartyFacts/useDecideFact` ·
P1: `useMergeParties`, `usePartyScreenings/useRecordScreening`, `useCreditLimits/useCreateCreditLimit/useUpdateCreditLimit`, `usePartyExposure`.
Versioned writes take the loaded record (`{ version }`) and send `If-Match`; creates keep one Idempotency-Key per
logical create. Edits are optimistic with rollback.

**Logic** (all unit-tested): `validateParty`, `validateTaxIds`/`taxIdTypesFor`/`packFor`/`tradeDocumentIds`
(GSTIN/PAN/IEC, EIN, EU VAT per member state + EORI, USCC, JP corporate number, VN MST, KE PIN, and shapes for
BD, CA, EG, ID, KR, MA, MX, NG, TH, ZA; global pack keeps any id), `validateIban`/`validateBic`/`normalizeBankValues`,
`maskTail`, `bankAccountState`, `isPayable`, `recentlyChanged`/`coolingEndsAt`, `verifyRefusal`, `changesBankDetails`,
`validateContact`/`toE164`/`normalizeEmail`/`withPrimary`, `validateAddress`/`addressLines`/`withDefault`/`groupAddresses`,
`findDuplicates`/`nameSimilarity`, `matchesQuery`, `toPartyRow`, `toOverview`, `validateRule`/`conditionsText`/`setsText`,
`toFactView`/`sortFacts`/`decided`, `computeExposure`/`activeLimit`/`wouldExceed`, `compareForMerge`/`mergedParty`,
`validateScreening`/`screeningState`, exact decimals (`percentOf`, `toCurrencyAmount` by ISO 4217 minor units).

**Mock demo data.** 27 synthetic parties in DE, NL, KR, AE, US, BR, KE, VN, JP, FR, IT, ES, GB, MX, ZA, IN, CN, TR,
PL, CH: one inactive (Tessitura Lombarda), one archived (Cerámicas del Turia), one obvious duplicate
(Rhein-Chemie Handels GmbH ↔ Rhein Chemie). 12 bank accounts covering every safeguard state: verified & payable,
unverified entered by purchasing (finance can verify), entered by the owner (owner can't verify), verified but
changed 30 h ago (cooling), archived. 20 document rules, 14 learned facts (proposed/confirmed/rejected/expired,
one that adds a rule when confirmed, one conflicting), screenings, credit limits (insurer, ECA, bank guarantee,
superseded). The mock answers as the signed-in demo person (`lib/auth/demo.ts`), with that role's permissions.

### Endpoints

| operationId | Method + path | Screens |
|---|---|---|
| `list_parties` | GET `/parties` (`role, country, q, include_inactive, include_archived, group_by, show_empty, cursor, limit`) | PTY-01 (and every party picker) |
| `create_party` | POST `/parties` | PTY-02 |
| `get_party` | GET `/parties/{party_id}` (PartyDetail: + addresses, contacts) | PTY-03 |
| `update_party` | PATCH `/parties/{party_id}` (If-Match) | PTY-03, PTY-03e, PTY-03 registrations |
| `delete_party` | DELETE `/parties/{party_id}` (If-Match; archives; 409 `has_dependents`) | PTY-01 bulk, PTY-03 |
| `restore_party` | POST `/parties/{party_id}/restore` | PTY-03 archived banner |
| `get_party_summary` | GET `/parties/{party_id}/summary` | PTY-03a, PTY-03g, PTY-03h |
| `list_contacts` · `get_contact` · `add_contact` · `update_contact` · `delete_contact` · `restore_contact` | `/parties/{party_id}/contacts[/{contact_id}[/restore]]` | PTY-03b, PTY-04 |
| `list_addresses` · `get_address` · `add_address` · `update_address` · `delete_address` | `/parties/{party_id}/addresses[/{address_id}]` | PTY-03c, PTY-05 |
| `list_party_bank_accounts` · `get_party_bank_account` · `create_party_bank_account` · `update_party_bank_account` · `archive_party_bank_account` | `/parties/{party_id}/bank-accounts[/{bank_account_id}]` (PATCH/DELETE If-Match) | PTY-03d, PTY-06 |
| `verify_party_bank_account` | POST `/parties/{party_id}/bank-accounts/{bank_account_id}/verify` | PTY-07 |
| `list_party_document_requirements` · `create_…` · `update_…` · `delete_…` | `/parties/{party_id}/document-requirements[/{document_requirement_id}]` (PATCH/DELETE If-Match) | PTY-03f, PTY-08 |
| `party_memory` | GET `/parties/{party_id}/memory` | PTY-12 |
| `confirm_memory` · `reject_memory` | POST `/memory/{memory_id}/confirm|reject` (`{note?}`) | PTY-12 |
| `get_view_preference` · `put_view_preference` · `reset_view_preference` · `get_team_view_preference` · `put_team_view_preference` | `/me/view-preferences/{page}`, `/view-preferences/{page}/team` (page `parties`) | PTY-01 (F0 patterns own these hooks) |
| `audit_log` | GET `/audit?subject_type=party&subject_id=` | PTY-03k (W-06) |
| `list_files` · `upload_file` · `upload_document` | `/files?subject_type=party&subject_id=`, POST `/documents` with `subject_type=party` | PTY-03i (W-07) |
| `list_communication_log` | GET `/messages?subject_type=party&subject_id=` | PTY-03j |
| `list_requirements` · `list_quotations` · `list_sales_orders` (`customer_id`), `list_purchase_orders` (`supplier_id`), `list_shipments` (`customer`) | orders / shipments | PTY-03g (owned by those modules' hooks) |
| `list_invoices` (`customer_id`) · `list_payments` (`payer_party_id`) · `payments_ageing` | money | PTY-03h (owned by L-money hooks) |
| `create_export`, `upload` / imports (kinds `parties`, `contacts`) | `/exports`, `/imports` | PTY-01 more menu (P-data wizard) |
| `get_country_pack` / `useCountryPack(code)` | GET `/country-packs/{code}` | registrations PackForm labels |
| **MOCK** `POST /parties/{party_id}/merge` | not in openapi.json | PTY-09 |
| **MOCK** `GET/POST /parties/{party_id}/screenings` | not in openapi.json | PTY-10 |
| **MOCK** `GET/POST /parties/{party_id}/credit-limits`, `PATCH …/{credit_limit_id}`, `GET /parties/{party_id}/exposure` | not in openapi.json | PTY-11, PTY-03e |

### Permissions (backend `Permission`)

| Action | Needs |
|---|---|
| See parties, contacts, addresses, rules, facts, masked bank accounts | `master:read` |
| Create/edit/archive party, contacts, addresses, document rules; merge; confirm/reject facts; record screening | `master:write` |
| See archived (`include_archived`), restore party or contact | `records:archived` (owner, admin) |
| Add/edit/archive party bank accounts | `bank:write` (owner, admin, purchasing, finance) |
| See full bank numbers | `bank:reveal` (owner, finance) — others get `masked: true` values `••••1234` |
| Verify a bank account | `bank:verify` (owner, finance) **and** not the person who entered or last changed it |
| Receivables and order value on the summary | `finance:read` → else `receivables_visible: false` ("Hidden for your role") |
| Set credit limits (P1) | `finance:write` |

Hide what a role can't do (`<Can>` / `usePermission`); never rely on hiding: every 403 shows the plain reason.

---

## 1. Screens

Common to every screen: loading skeleton matching the layout; error state with retry and trace id; archived
banner (read-only, owners/admins see **Restore**); 412 → ConflictDialog (W-05) with field diff; 403 → plain
reason; offline banner; strings in `parties` namespace; formatting via `lib/format`; screen id comment at the top
of the component; responsive matrix (phone cards / sheets full screen / sticky bottom action).

### PTY-01 Parties — Page `/parties` (C0, rework)

- **Purpose.** Find anyone you trade with or work through; see who needs attention (unverified bank accounts,
  facts to review, overdue receivables).
- **Layout.** ListPage (W-01): header "Parties" + count, primary **Add party**, more menu (Import from Excel,
  Export, Show archived — owners/admins). Layouts: Table · Board (by role, country, status). Quick filter chips:
  Customers, Suppliers, Service providers, Needs attention. Filter builder: role, country (pack-aware), status,
  currency, Incoterm. Search box (name, tax id, email domain). Saved views (mine / team default via view prefs).
- **Table columns.** Name (display + legal on hover, country flag, "outside" icon) · Roles (chips) · Country ·
  Primary registration (`tradeDocumentIds(country, tax_ids)[0]`, mono) · Default currency/Incoterm · Payment terms ·
  Credit limit (Money) · Preferred channel · Status. Pinned name column; row click opens PTY-03; row hover: Edit,
  Archive. Multi-select bulk bar: Archive (bulk; per-row 409 dependents summarised), Set role, Export.
- **Board.** `usePartyBoard(groupBy)`; columns with counts; a party with two roles appears in both role columns;
  `show_empty` from the view. Drag only between **status** columns (sets `is_active` via `update_party`);
  role/country columns aren't drop targets (a party can have several roles; country changes re-validate tax ids —
  use the record).
- **Data.** `useParties(filters)` infinite; `usePartyBoard`. View prefs (`page = "parties"`) via F0 patterns.
- **States.** Empty workspace: "Everyone you trade with, in one place" + Add party + Import from Excel. No results:
  clear filters. Archived toggle hidden without `records:archived`.
- **AI twin.** "Needs attention" chip counts proposed facts per party (from `party_memory` once a bulk count exists
  — until then show on the record only); Purser "Ask about this party" entry on hover (T module).
- **Global.** Country names and flags from reference data; role names from the catalogue; no India columns.
- **Acceptance.** Search "AAKCG4821Q" finds Gujarat Dyestuff; filter Suppliers + country IN; board by role shows
  Elbe Forwarding in both Freight forwarder and Customs broker; archive Rhein Chemie → dependents dialog listing
  EXP-0418, EXP-0421, SO-0233…; archive Hanoi Garments → disappears, Show archived (owner) shows it; phone shows cards.

### PTY-02 New party — Dialog (C0, new)

- **Purpose.** Add a party in under a minute, without creating a duplicate.
- **Layout.** Drawer/dialog (W-03), grouped: **Identity** (legal name, display name, roles multi-select, country),
  **Registrations** (PackForm from the country: `taxIdTypesFor(country)` rows + "Other registration"),
  **Contact points** (website, email domains), **Defaults** (currency, Incoterm + place, payment terms days,
  preferred channel, language). Primary "Add party"; secondary "Add and add another".
- **Interactions.** Country change re-renders registrations (keeps typed values, re-validates). Each id validates
  as typed (`validateTaxId`), warnings (unofficial check digit) shown amber but don't block. Typing the legal name
  or an id runs `findDuplicates` against the loaded list (and `list_parties?q=`): "Probably the same party:
  Rhein Chemie Handels GmbH (same EORI, same email domain) — Open it / Add anyway".
- **Data.** `useCreateParty` (Idempotency-Key). 422 maps `fieldErrors` (`tax_ids.0.value`) onto rows.
- **Roles.** `master:write`.
- **AI twin.** "Fill from a document or email" (document_reading) proposes fields with evidence; never saves alone.
- **Acceptance.** Creating "DE136695988" shows the checksum error before submit; a duplicate warning for
  "Rhein-Chemie Handels"; retry after network error creates one party.

### PTY-03 Party record — Page `/parties/[id]` (C0, rework)

- **Layout.** RecordPage (W-02). Header: name (display) + legal name, role chips, country flag, status pill,
  owner (later), key facts row (default currency, Incoterm, payment terms, credit limit / exposure ring when P1),
  primary action by role: customer → **New quotation**, supplier → **New purchase order**, service provider →
  **Message**. Secondary: Edit, Merge… (P1), Record screening (P1). More: Archive, Copy link, Print.
- **Tabs (URL-addressable).** Overview · Contacts · Addresses · Bank · Terms · Documents (rules, customers) ·
  Activity · Money · Files · Messages · History. Counts on tabs (contacts, addresses, bank with unverified dot,
  rules, facts to review). Right rail: Learned facts (PTY-12), next deadlines, related records, comments.
- **Data.** `useParty`, `usePartySummary`; tabs lazy-load their hooks.
- **States.** Archived: banner "Archived on … — Restore" (`useRestoreParty`, `records:archived`), all edits hidden.
  Inactive: subtle "Inactive" pill, still editable. 404 → not-found page.
- **Acceptance.** Deep link to `/parties/{id}/bank` opens the Bank tab; archived Cerámicas del Turia is read-only
  with Restore for owner, not for operations.

### PTY-03a Overview — Tab (C0)

- Key facts (registrations via `tradeDocumentIds`, website, email domains, language, preferred channel), defaults,
  open work counts (`toOverview(summary)`: quotations, sales orders, purchase orders, active / in-transit shipments),
  receivables and overdue by currency (Money; "Hidden for your role" when `receivables === null`), last contact
  (relative), attention list (`overdue_invoices`, `unverified_bank_accounts` → link to Bank tab), notes.
- AI: summary line from Purser (T) when on; manual twin is this tab.

### PTY-03b Contacts — Tab `/parties/[id]/contacts` (C0)

- List (cards on phone): name + initials avatar, title, channels (email / phone / WhatsApp, preferred marked),
  language, primary badge. Actions: Add contact, Edit, Make primary (optimistic `withPrimary`), Archive (undo toast
  → `restore_contact`, owners/admins).
- Data: `useContacts`, `useAddContact`, `useUpdateContact`, `useArchiveContact`, `useRestoreContact`.
- Rules: one primary; archived contacts aren't listed (`list_contacts` returns live only), restore from the undo
  toast or History.
- Acceptance: making Katrin primary moves the badge instantly; archiving the primary leaves no primary.

### PTY-03c Addresses — Tab `/parties/[id]/addresses` (C0)

- Grouped by kind (`groupAddresses`): Registered office, Billing, Shipping/consignee, Pickup/factory, Other; default
  per kind starred; lines printed in the country's order (`addressLines`). Actions: Add, Edit, Make default
  (optimistic `withDefault`), Archive.
- Data: `useAddresses`, `useAddAddress`, `useUpdateAddress`, `useArchiveAddress`.
- Acceptance: a second default shipping address un-stars the first.

### PTY-03d Bank accounts — Tab `/parties/[id]/bank` (C0)

- **Purpose.** Hold payee and refund accounts safely: nothing is paid to details that changed without a second
  person confirming them.
- **Layout.** One card per account grouped by currency: label, bank name, holder, identifier
  (`accountIdentifier`: grouped IBAN or masked `••••1234`), SWIFT, routing, intermediary, default badge, **state
  badge** (`bankAccountState`: Verified / Needs verifying / Changed recently — "Payable from 14:20 on 5 Dec"
  via `coolingEndsAt` / Archived), verified by + method + note + date.
- **Actions.** Add account (PTY-06), Edit (warns: "Changing these details means a second person must verify them
  again"), Make default (doesn't reset verification), Verify (PTY-07, only when `verifyRefusal(account, me)` is
  null; otherwise the button is disabled with the refusal text), Archive (If-Match).
- **Data.** `useBankAccounts`, `useCreateBankAccount`, `useUpdateBankAccount` (optimistic reset to unverified),
  `useArchiveBankAccount`, `useVerifyBankAccount` (not optimistic; settles approvals).
- **Roles.** `bank:write` to add/edit; `bank:reveal` for full numbers (others see masked values and a lock icon);
  `bank:verify` + second person to verify.
- **AI twin.** A learned fact "Bank account changed to …" (Gujarat Dyestuff fixture) is shown as a *proposal*
  with evidence and **never** applied; the person edits the account, then a second person verifies.
- **Acceptance.** Operations sees `••••3000`; owner editing the Rhein Chemie IBAN flips it to Needs verifying; the
  owner can't verify the Deccan Castings account they entered ("Someone other than…"); finance can, and it shows
  "Changed recently" until 72 h pass; summary count of unverified accounts updates.

### PTY-03e Terms and credit — Tab `/parties/[id]/terms` (C0; credit P1)

- Defaults form (inline edit, If-Match): default currency, Incoterm + place, payment term (picker from payment
  terms) or days, preferred channel, language, credit limit amount + currency (pair rule). P1: credit limit history
  (`useCreditLimits`), exposure meter (`usePartyExposure`: open orders + receivables vs limit, utilisation %,
  Near ≥ 80 % warn / Over block), "Set limit" → PTY-11.
- Acceptance: setting only the amount shows "Set the credit limit amount and its currency together".

### PTY-03f Document requirements — Tab `/parties/[id]/documents` (C2, rework)

- Customers only (`canHaveDocumentRules`). Table sorted by stage (`sortRules`): document (name via
  `documentTypeName`), when (mandatory / `conditionsText`), needed by stage, provider, lead time, sets
  (`setsText`), legalisation, wording/labelling notes. Toggle "Show archived" (owners/admins).
- Actions: Add rule (PTY-08), Edit, Archive (If-Match). After each write toast "Updated 2 open shipments"
  (`shipments_refreshed`, catalogue `documentRules.refreshed`).
- AI: rules learned from facts show "From a learned fact" with link to the fact.
- Acceptance: adding a second CI rule shows "This customer already has a rule for that document. Change it instead."

### PTY-03g Orders and shipments — Tab `/parties/[id]/activity` (C1)

- Sections: Enquiries (`list_requirements?customer_id`), Quotations (`list_quotations?customer_id`), Sales orders
  (`list_sales_orders?customer_id`), Purchase orders (`list_purchase_orders?supplier_id`), Shipments
  (`list_shipments?customer`). Counts from `usePartySummary`. Uses the owning modules' hooks (F, G, H); this module
  only composes. "New quotation" / "New purchase order" prefilled with the party.

### PTY-03h Money — Tab `/parties/[id]/money` (C5)

- Receivables by currency and overdue (summary), invoices (`list_invoices?customer_id`), receipts
  (`list_payments?payer_party_id`), ageing buckets for this party, average days to pay (from L module).
  "Hidden for your role" without `finance:read`.

### PTY-03i Files and KYC — Tab `/parties/[id]/files` (P1)

- W-07 Files drawer embedded: registration certificates, licences, KYC documents with expiry dates
  (`list_files?subject_type=party&subject_id=`, `upload_file` / `upload_document` with `subject_type=party`).
  Expiring within 30 days warn, expired block.

### PTY-03j Messages — Tab `/parties/[id]/messages` (C3)

- Communication log (`list_communication_log?subject_type=party&subject_id=`), composer from N module with
  recipients from this party's contacts (preferred channel first). Nothing sends without the approval rules (N).

### PTY-03k History — Tab `/parties/[id]/history` (C0)

- W-06 on `audit_log?subject_type=party&subject_id=`: party fields, contact/address child changes (`contact.<id>.<field>`
  keys → "Contact Jonas Albrecht · phone"), bank events (masked values only), document rules, merges. AI changes
  carry the AI mark.

### PTY-04 Contact — Dialog (C0)

- Fields: name, title/role, email, phone, WhatsApp (E.164 with country code helper defaulting to the party's
  country), preferred channel, language, primary, notes. `validateContact` inline; 422 `fieldErrors` mapped.
- Acceptance: "Add at least an email, phone or WhatsApp number" when all empty; preferring WhatsApp without a
  number is refused.

### PTY-05 Address — Dialog (C0)

- Kind, line 1, line 2, city, region (label from `addressFormat(country).region`, required where the country
  requires it), postal code (placeholder from the country's example, validated), country (defaults to the
  party's), default for this kind. `validateAddress`.
- Acceptance: US address without state is refused; NL postal "3011 ag" saves as "3011 AG".

### PTY-06 Bank account — Dialog (C0)

- Fields: label, currency, country, account holder, bank name + address; **IBAN** when `usesIban(country)` (length
  hint `ibanLength`), else account number + routing (`ROUTING_TYPES[country]`: IFSC, ABA, sort code, BSB…);
  SWIFT/BIC (must be from the account's country — `bic_country_mismatch`), intermediary bank + SWIFT (may be
  foreign); default. `normalizeBankValues` inline; server 422 `bank_invalid` / `bank_number_required` mapped.
- Editing shows the reset warning before save when `changesBankDetails` is true.
- Acceptance: IBAN with a typo → "The IBAN check digits don't match"; a German IBAN with a French BIC refused.

### PTY-07 Verify bank change — Dialog (C0)

- Shows what changed and who changed it (details_changed_by/at), the full values (only for `bank:reveal`), the
  rule ("Call them on a number you already had, not one from the email that changed the details"), method
  (`VERIFICATION_METHODS`), note (3–500). Primary **Verify account**. Refusals from `verifyRefusal` shown before
  opening; server 403 `second_person_required` / 409 `already_verified` handled.
- Settles pending approvals about the account (invalidates `["approvals"]`).
- Acceptance: as in PTY-03d.

### PTY-08 Document rule — Dialog (C2, rework)

- Document type (picker: `availableTypes` first, then all `DOCUMENT_TYPES`), custom name, Always / Only when…
  (conditions builder: Incoterms, destination countries/regions, transport modes, payment methods, LC present,
  preference claimed, HS prefixes, product categories/flags), needed by stage, provider, lead time, originals,
  copies, legalisation, wording, labelling, notes. `validateRule`; 409 `document_requirement_exists`.

### PTY-09 Merge duplicates — Dialog (P1, MOCK endpoint)

- Pick the surviving record (default: older / more complete), field table from `compareForMerge` with per-field
  choice (defaults `defaultTakeFromDuplicate`), union preview (`mergedParty`: roles, ids, domains), what moves
  (contacts, addresses, bank accounts, open work), conflicting tax ids warning (`conflictingTaxIds`).
  **Merge** → `useMergeParties`; result toast "Merged; 3 contacts and 2 shipments moved"; duplicate archived.
- Refusals `mergeRefusal`. Entry points: PTY-02 duplicate warning, record More menu, PTY-01 bulk (exactly 2 selected).
- Acceptance: merging Rhein-Chemie (duplicate) into Rhein Chemie leaves one primary contact and archives the duplicate.

### PTY-10 Screening result — Dialog (P1, MOCK endpoint)

- Lists checked (`SCREENING_LISTS` + pack lists), date, result (Clear / Possible match / Match), note (required
  unless clear), reference. Record shows state from `screeningState` (Not screened / Clear / Screen again after
  90 days / Possible match / Match: trade blocked). `useRecordScreening`, `usePartyScreenings`.

### PTY-11 Credit limit — Dialog (P1, MOCK endpoint)

- Amount + currency (MoneyInput), source (Set by you / Credit insurer / Export credit agency / Bank), provider and
  policy ref (required unless internal), valid from/to, conditions. A new limit starting today supersedes the active
  one; the party's `credit_limit_*` follows. `useCreateCreditLimit`, `useUpdateCreditLimit` (If-Match).

### PTY-12 Learned facts — Panel on `/parties/[id]` (AI)

- Right-rail panel "Learned from your history": proposed facts first (`sortFacts`), each with AI mark, "Suggested by
  AI", "91% confident", evidence chips (`factEvidence`: shipment/message refs, open on click), review-by date,
  conflict marker. Actions **Confirm fact** / **Forget it** with optional note → `useDecideFact` (optimistic);
  confirmed/forgotten collapse into "Decided" list. Confirming a document fact adds the rule (rules tab refreshes).
- AI off (`useAiFeature("memory")` off): panel hidden; manual twin is Notes + Document rules.
- Roles: `master:write` to decide (`decisionRefusal`), everyone with `master:read` sees.
- Acceptance: confirming "Their customs broker… notify party" on Rhein Chemie adds a BL draft rule; deciding twice
  is refused.

---

## 2. Global and pack notes

- Registrations = `tax_ids` rendered by PackForm from the party's country: types and hints from
  `taxIdTypesFor(country)`, display names preferably from `useCountryPack(packCodeFor(country)).tax_ids`. EU members
  share VAT + EORI; countries without a deep pack (BR, GB, TR, CH…) accept any typed id as written. Labels follow
  the pack (GSTIN, EIN, TRN, USCC, MST…). The backend re-validates and answers 422 with the same codes.
- Addresses: country formats (`ADDRESS_FORMATS`), postal-first countries, region names (state, province, emirate,
  prefecture, county); unknown countries free text.
- Banking: IBAN registry for 89 countries; non-IBAN countries use account number + local routing type.
- Money: credit limits and exposure in the limit's currency, exact decimals, ISO minor units (JPY 0, KWD 3).
- Phones in E.164; names, cities in any script (Vietnamese, Japanese fixtures).
- RTL: Arabic contacts render with `dir="auto"` on names; numbers and references stay LTR.

## 3. Stage-2 checklist (done)

- [x] `components/parties/*` and `app/(app)/parties/**` rebuilt on the new hooks; `lib/api/parties/legacy` deleted.
- [x] Routes: `/parties` (`?new=1` opens PTY-02), `/parties/[id]` (tabs in `?tab=`), `/parties/[id]/[tab]` redirects to
      the tab (contacts, addresses, bank, terms, documents, activity, money, files, messages, history).
- [x] Playwright `tests/e2e/parties.spec.ts` (desktop + phone, keyboard, axe); samples in `tests/e2e/samples/parties.json`.

## 4. Where each screen lives

| Id | Screen | File |
|---|---|---|
| PTY-01 | Parties list + board | `components/parties/parties-screen.tsx` |
| PTY-02 | New party | `components/parties/new-party-drawer.tsx` (registrations: `registrations.tsx`) |
| PTY-03 | Party record (+ Edit details) | `components/parties/party-record.tsx`, `edit-party-drawer.tsx`, `use-party-write.tsx` |
| PTY-03a | Overview | `party-overview.tsx` |
| PTY-03b / PTY-04 | Contacts / Contact | `party-contacts.tsx` |
| PTY-03c / PTY-05 | Addresses / Address | `party-addresses.tsx` |
| PTY-03d / PTY-06 / PTY-07 | Bank / Bank account / Verify | `party-bank.tsx` |
| PTY-03e / PTY-11 | Terms and credit / Credit limit | `party-terms.tsx` |
| PTY-03f / PTY-08 | Document rules / Rule | `party-documents.tsx` |
| PTY-03g | Orders and shipments | `party-activity.tsx` (+ `linked-records.tsx`) |
| PTY-03h | Money | `party-money.tsx` |
| PTY-03i | Files and KYC | `party-files.tsx` |
| PTY-03j | Messages | `party-messages.tsx` (mock stand-in for `list_communication_log`: `lib/api/parties/mock/communication.ts`) |
| PTY-03k | History | `party-history.tsx` (mock party updates write to the audit mock) |
| PTY-09 | Merge duplicates | `merge-dialog.tsx` |
| PTY-10 | Screening | `screening.tsx` |
| PTY-12 | Learned facts | `learned-facts.tsx` |

Shared: `shared.tsx` (labels, `Section`, `FormDrawer` used by every PTY dialog), `tabs.ts` (server-safe tab list).

## 5. Completion audit (2 Dec 2026)

Every id above was clicked through in mock mode at 390, 768, 1024, 1440, 1920 and 2560, light and dark, as owner,
operations, finance and viewer. Changes from the audit:

- Files (PTY-03i) and History (PTY-03k) show party-shaped demo data: KYC form, registration certificate for the
  party's first id, licences for service providers; history of real party fields (payment terms, Incoterm, contact
  phone, website proposed by AI, bank verification with the masked tail only). Seeded through
  `seedFilesMockFor` / `seedAuditMockFor` (`lib/api/parties/mock/subject-seeds.ts`).
- Orders and shipments / Money (PTY-03g/h): an operation without demo data is not called; the section links to
  its list straight away with the summary count (no skeleton, no retries).
- Merge (PTY-09) offers the likely duplicates of this record (same registration, name or email domain) above the
  search.
- List columns fit 1440 and widen from 1700 px; Import goes to the IMX-02 route (`/settings/data/import?kind=parties`).
- New quotation / New purchase order show only with `trade:write`.
- e2e adds merge, screening, credit limit and the linked tabs (`PTY-09/10/11 and linked tabs`).
