# S — External portals and share links (module spec)

*2 Dec 2026. Build checklist for screen group S (SCREEN_INVENTORY §S: POR-01…06) plus the workspace-side pieces they
need: the SHP-21 share dialog (rendered by Shipments, data from here), managing outside accounts, and reviewing what
outside people upload. Plan: FRONTEND_PLAN §2 (route group `(public)`), §3, §5, §7, §9 (security), §12.
Data: `lib/api/{share-links,portals}`. i18n namespace: `portals`. Stage 1 (this file + data layer) is done.*

## Ground rules

- **Route group `(public)`.** `/s/[token]` (POR-01) and `/portal/**` (POR-02…06) live under `app/(public)/` with the
  layout F0 shell owns (no app shell, no workspace navigation; the page brings its own slim header with the sending
  company's name/logo and a language switch). No Clerk session for `/s/[token]`: the token is the credential.
  `/portal` needs the outside person's own sign-in (see open question 1); in mock mode the viewer comes from
  `setPortalMockViewer()` or the `ef_portal_viewer` cookie (`forwarder` | `cha` | `buyer` | `supplier` | an id).
- **Nothing is in openapi.json yet.** API_PLAN §7 plans `POST /share-links`, `DELETE /share-links/{id}`,
  `GET /public/shares/{token}`; §15 plans `/workspace/external-users` CRUD and five `/portal/*` endpoints. Everything
  else here is *inferred* from the screens and marked so in `http.ts`. Types are hand-written in
  `lib/api/{share-links,portals}/types.ts`; swap for `Schema<"…">` when they ship.
- **Least exposure (plan §9).** The token is shown once (create response) and never listed again (`token_hint` = last
  4). Public pages never show drafts (`FINAL_DOCUMENT_STATUSES`), never commercial documents or values unless the link
  allows it (`show_commercial`), never money milestones (`DOCS_TO_BANK`, `PAYMENT_RECEIVED`). Downloads go through a
  short-lived URL (`publicDownload`, 5 minutes). Forwarders don't see commercial documents; buyers see their own PO
  refs; nobody outside sees supplier costs. Records not shared with an outside person answer **404**, not 403.
  `noindex` on every public page; no analytics with the token in the URL.
- **Approvals.** Inviting an outside person and creating a link are the person's own sends (their click is the
  approval). Nothing here pays or files. Outside uploads never become documents by themselves: they land as
  "received, pending review" and a workspace person accepts or asks for changes.
- **Errors.** 410 `share_expired` / `share_revoked` and 404 → the public page's three "gone" states
  (`usePublicShare().gone`). 401 `portal_access_ended`, 403 `portal_suspended` → portal access states. 422 field
  errors and 409 codes as in group R; copy `portals.share.issues.*`, `portals.portal.issues.<account|upload|milestone|po>.*`.
- **Live updates.** `share_link.*` → links; `external_user.*` → accounts; `portal_upload.*` → review list, the
  account's pending count, the portal shipment/PO and the internal shipment; `shipment.milestone_recorded` → the
  portal shipment, portal lists and public pages; `purchase_order.*` → portal POs. (One shared record store in the
  mock: a forwarder's milestone shows on the buyer's share link, as it will with the API.)
- **Global.** Portal language per outside person (`language`: de, ar, pt-BR, zh-CN, es, vi…), RTL for Arabic, every
  date in the viewer's zone with the port zone where it matters, currencies from data. Outside people are in SG, DE,
  IN, AE, BR, CN, PE, VN in the fixtures.

## Data map

| Hook | Endpoint (status) | Screens |
|---|---|---|
| `useShareLinks({shipment_id})` | `GET /share-links?shipment_id&status` (inferred) | SHP-21 |
| `useCreateShareLink()` | `POST /share-links` (planned) → `ShareLinkCreated` with `token`, `url` | SHP-21 |
| `useRevokeShareLink()` | `DELETE /share-links/{share_link_id}` (planned) | SHP-21 |
| `usePublicShare(token)` | `GET /public/shares/{token}` (planned) | POR-01 |
| `usePublicDownload(token)` | `GET /public/shares/{token}/documents/{document_id}/download` (inferred) | POR-01 |
| `useExternalUsers` / `useExternalUser` | `GET /workspace/external-users` · `GET …/{id}` (planned) | Outside access (settings) |
| `useInviteExternalUser` / `useUpdateExternalUser` / `useArchiveExternalUser` | `POST` · `PATCH` · `DELETE /workspace/external-users[/{id}]` (planned) | Outside access |
| `useResendInvite` | `POST /workspace/external-users/{id}/resend-invite` (inferred) | Outside access |
| `usePortalUploads` / `useReviewUpload` | `GET /portal-uploads` · `POST /portal-uploads/{id}/review` (inferred) | Review panel |
| `usePortalSession` | `GET /portal/me` (inferred) | all portal pages |
| `usePortalShipments` / `usePortalShipment` | `GET /portal/shipments` (planned) · `GET /portal/shipments/{id}` (inferred) | POR-02, POR-05 |
| `useUploadShipmentDocument(id)` | `POST /portal/shipments/{id}/documents` multipart (planned) | POR-03 |
| `useRecordMilestone(id)` | `POST /portal/shipments/{id}/milestones` (planned) | POR-04 |
| `usePortalOrders` | `GET /portal/orders` (planned) | POR-05 |
| `usePortalInvoices` | `GET /portal/invoices` (inferred) | POR-05 |
| `usePortalPurchaseOrders` / `usePortalPurchaseOrder` | `GET /portal/purchase-orders[/{id}]` (inferred) | POR-06 |
| `useAcknowledgePurchaseOrder(id)` | `POST /portal/purchase-orders/{id}/acknowledge` (planned) | POR-06 |
| `useReportCargoReady(id)` | `POST /portal/purchase-orders/{id}/cargo-ready` (inferred) | POR-06 |
| `useUploadPurchaseOrderDocument(id)` | `POST /portal/purchase-orders/{id}/documents` (inferred) | POR-06 |

Pure logic (unit-tested): `lib/api/share-links/logic.ts` (expiry, document eligibility, status, timeline, progress),
`lib/api/portals/logic.ts` (capabilities per kind, account validation, uploads, milestone order, PO guards, invoice
state).

---

## SHP-21 Share link — Dialog on the shipment (P1; rendered by Shipments)

**Purpose.** Give someone outside a read-only, expiring link to the shipment or to chosen documents.

**Layout.** Dialog (sheet on phone). Step 1 *What*: segmented Whole shipment / Chosen documents; for documents, a
checklist of the shipment's documents with status — drafts disabled with "Only final documents can be shared",
commercial ones disabled until **Show prices and values** is on. *Who*: recipient name (required), email (optional,
for the record; we don't send). *Options*: expiry presets 1 / 7 / 30 / 90 days (`EXPIRY_PRESETS`,
`expiryFromPreset`) or a date (1 hour…90 days), Allow downloads (on), message shown on the page. **Create link** →
step 2: the URL in a mono field with **Copy link** and the note "Copy the link now. For security it isn't shown
again." Below, *Existing links* (`useShareLinks`): recipient, created by/when, expires (countdown), views
("Opened 7 times", last viewed), status pill (`linkTone`), **Turn off link** (optimistic).

**States / errors.** 422 issues inline (`validateShareLink` runs client-side first); 409 `too_many_links` (20 active);
viewer: no create/turn-off. **Roles.** list `trade:read`; create/turn off `trade:write`.
**AI twin.** None (a link is a deliberate act). **Acceptance.** create a document set of the CoA for EXP-2026-0418,
open the URL in a private window, see one document; turn it off → the page says it was turned off.

## POR-01 Shared link view — Page `/s/[token]` (P1, new)

**Purpose.** What the outside person sees without an account: where the shipment is and its final documents.

**Layout.** `(public)` page, max width 960, centred. Header: sending company name/logo ("Shared by Meridian Exports"),
language switch. Hero: shipment ref (mono), buyer PO ref, mode icon, origin → destination with flags, ETD/ETA (and
ATD/ATA), carrier/vessel/voyage, latest milestone ("Sailed · 21 Nov, Nhava Sheva", `latestMilestone`), progress bar
(`progressPct`). *Shipment progress*: vertical timeline (`timeline()` → done / current / upcoming, "Later than
planned" warn when `late`), planned vs actual times with the place's zone. *Containers*: no., type, seal. *Documents*:
list (type, number, issued, size) with **Download** (short-lived URL; hidden when `allow_download` is off). When
`invoice_value` is present, show it in a small "Commercial" block. Footer: "This page is available until {date}",
the sender's note, "Powered by EximFlow".

**States.** Skeleton; **expired** (`gone = "expired"`: "This link has expired. Ask the sender for a new one."),
**turned off** (`revoked`), **not found** (`not_found`) — each a calm full-page state with no data; offline; download
refused (403 `download_disabled`). Never retry 404/410 (`retry: false`).

**Roles.** None (token). **AI twin.** None. **Global.** Page language from the browser or the switch; RTL; dates in
the viewer's zone with the port zone in a tooltip.

**Acceptance.** `/s/Rw7kQm2pX9vLc4Hn8sT3bZ6yJd5fGa2E` (demo token) shows EXP-2026-0412 without the commercial invoice
and without a value; `/s/Lk3s…` (priced link) shows the invoice and value; `/s/Ex9p…` expired state; `/s/Rv2k…`
turned-off state; axe clean; 390 px no horizontal scroll; `noindex` meta.

## POR-02 Partner portal: shipments — Page `/portal` (P2, new; CHA and forwarder)

**Purpose.** A customs broker or forwarder sees the shipments shared with them and what they owe on each.

**Layout.** `(public)` portal shell: slim top bar (sending company, the person's company and name, language,
sign out); tabs from `capabilities` (`portals.portal.nav.*`). Shipments list (cards on every width ≤ 1024, table
above): ref, route, ETD/ETA, phase, latest milestone, **Waiting for you** count (`open_requests`), pending uploads.
Search + phase filter. Shipment detail (drawer / page `/portal/shipments/[id]`): header, *Requests* checklist
(`requests`: kind, due, state open / being reviewed / done), *Milestones* (operational, with "Update milestone" for
the codes this kind may record), *Documents* (final, visible to this kind), *Your uploads* (status pill
`uploadTone`, review note when "Needs changes").

**States.** Empty ("Nothing shared with you yet."); `portal_suspended`; `portal_access_ended`; 404 on a shipment not
shared (generic not-found, no hint). **Roles.** Outside kind `cha` / `forwarder`.
**Acceptance.** Forwarder (Blue Harbour) sees four shipments, not EXP-2026-0412; Nordsee (selected access) sees only
EXP-2026-0412; CHA sees all six and a "Waiting for you: shipping bill" request on EXP-2026-0418.

## POR-03 Partner portal: upload — Dialog (P2)

Kind select limited to `capabilities.upload_kinds` (CHA: checklist, export declaration, other; forwarder: booking
confirmation, BL draft, other), file drop (25 MB; PDF, images, XLSX, DOCX — `uploadIssues`), note. Submit →
appears at once as "Received, pending review" (`useUploadShipmentDocument`, idempotent). Refused on closed shipments
(409 `shipment_closed`). **Acceptance.** CHA uploads SB for EXP-2026-0418 → request turns "Being reviewed"; a BL
draft kind isn't offered to a CHA.

## POR-04 Partner portal: milestones — Dialog (P2)

Milestone select from `nextMilestones(kind, milestones)` (already-recorded codes offered as corrections), date-time
(in the port's zone, shown with its name), location, note. Client-side `milestoneIssues`: not in the future (15 min
tolerance), in journey order (`MILESTONE_ORDER`), a correction needs a note. Optimistic; rollback on refusal.
**Acceptance.** Forwarder records Gate in for EXP-2026-0418 → the buyer's share link shows it; Sailed before Gate in
is refused with "That time doesn't fit the order of the journey."

## POR-05 Buyer portal — Page `/portal` (P2, new; buyer)

Tabs *Orders* (`usePortalOrders`: SO ref, their PO ref, date, status, total, shipped %, shipment chips, next ETA),
*Shipments* (as POR-02, read-only, public milestones, their PO refs), *Documents* (per shipment, final ones) and
*Invoices* (`usePortalInvoices`: number, order, issued, due, amount, paid, balance, status — `invoiceState` computes
balance and overdue in exact decimals; per-currency totals of balance). No uploads, no milestones.
**Acceptance.** Rheinwerk sees INV-2026-0331 overdue with balance 54 300.00 USD; Verde Campo sees only its own order.

## POR-06 Supplier portal — Page `/portal` (P2, new; supplier)

*Purchase orders* list (`usePortalPurchaseOrders`, waiting-for-answer first): ref, date, required by, delivery place
and Incoterm, total, status (`poTone`), promised date (warn "Later than the date we need it" when `promised_late`).
PO detail: lines (product, qty + unit, unit price, amount), totals; actions by state:
- *sent*: **Accept order** (promised date ≥ today) / **Decline order** (reason ≥ 10) — `acknowledgeIssues`;
- *acknowledged*: **Upload document** (CoA, packing list, other), **Report cargo ready** (date ≥ acceptance and
  ≤ 120 days, packages, gross weight kg — `cargoReadyIssues`; blocked with "Upload the certificate of analysis
  first" while a required CoA is missing);
- *cargo_ready / shipped / closed*: read-only with uploads and their review state.
Writes send the PO version (412 → "This order changed; reload"). **Acceptance.** Li Na accepts PO-2026-0171 for a
date after the required-by date (late warning), uploads the CoA, reports cargo ready.

## Outside access — Settings section (new screen, no inventory id yet; data ready)

Proposed under Settings › Users as a tab "Outside people" (`/settings/users?tab=outside`): list (`useExternalUsers`:
name, email, company chip, kind, access mode, status `userStatusTone` incl. expired invitation, last seen, pending
uploads), **Invite** drawer (email, name, kind → company picker filtered to the matching party role
`PARTY_ROLE_FOR_KIND`, access all-for-company / pick shipments or POs, language), row actions Pause / Restore access,
Resend invitation, Remove access (409 `has_dependents` while their uploads wait for review). Roles: `members:manage`.
Needs an inventory id (e.g. SET-06b) — see open question 3.

## Review of partner uploads (workspace)

Pending uploads (`usePortalUploads({status: "received_pending_review"})`) surface on the shipment file (Documents tab
"From partners", owned by Shipments/Documents) and on PO records (Purchasing): file, kind, who, when, note; **Accept**
(becomes a document in review on the shipment) / **Ask for changes** (note ≥ 10, shown to the partner). Roles:
`documents:write`. Optimistic.

## Open questions for the owner / backend

1. Outside sign-in: Clerk with a separate "external" organisation role, or magic links? (`GET /portal/me` assumed;
   http mode needs the session before POR-02…06 work end to end.)
2. Should a share link be able to require the recipient's email (one-time code) for sensitive document sets?
3. Inventory ids for "Outside people" and the upload review list.
4. Do forwarders see the commercial invoice (some lanes need it for destination customs)? Assumed no (CHA and buyer
   yes).
5. Milestone corrections by partners: keep the revision history (backend `MilestoneRevisionRead` exists) — the portal
   shows only the latest; the shipment's history shows the revisions.

## Stage 2 — built (2 Dec 2026)

| Screen | Route | Implementation |
|---|---|---|
| SHP-21 Share link | `/share-links` (dialog: `?new=1&shipment_id=&shipment_ref=`) | `components/portals/share-links-screen.tsx`, `share-link-dialog.tsx`. Shipments open it by URL. |
| POR-01 Shared link view | `/s/[token]` | `components/portals/public-share-screen.tsx` (noindex, no-referrer) |
| POR-02 Partner portal | `/portal`, `/portal/shipments/[id]` | `components/portals/portal-screen.tsx`, `portal-shipment-screen.tsx`, `portal-frame.tsx` |
| POR-03 Upload / POR-04 Milestones | dialogs | `components/portals/portal-dialogs.tsx` |
| POR-05 Buyer portal | `/portal?tab=orders|shipments|documents|invoices` | `components/portals/portal-screen.tsx` |
| POR-06 Supplier portal | `/portal?tab=purchase_orders`, `/portal/purchase-orders/[id]` | `components/portals/portal-po-screen.tsx` |
| Outside people + upload review (no id; `SET-06b` used as data-screen) | `/settings/outside-people` | `components/portals/outside-people-screen.tsx` |

Notes: outside pages format numbers and dates for the viewer (`useViewerFormat`: portal language or the browser's,
the browser's zone). In mock mode the portal header offers "View as" (forwarder, CHA, buyer, supplier) through the
`ef_portal_viewer` cookie. `/s` was added to the public prefixes; the Clerk public matcher now matches a prefix
exactly or as a parent path (`/s` must not open `/settings`). Navigation: `shareLinks` (Ship) and `outsidePeople`
(Settings) lines.

### Completion audit (2 Dec 2026)

Clicked through every S screen in mock mode (forwarder, CHA, buyer, supplier viewers) at 390–2560 in both themes.
Fixes: share link, upload, milestone and supplier PO dialogs had a nested footer and an unpadded body; the share
page route names truncate on phones and facts sit two to a row; portal route cells don't wrap; the share-links
status column fits. Outside pages now format in the page's language with the viewer's region
(`viewerFormatLocale`: a German buyer on the English page sees "en-DE", never a German or Chinese date inside an
English sentence). Shipments (fe/ship-core) renders its own SHP-21 dialog on the shipment; `/share-links?new=1`
stays the workspace-wide entry.
