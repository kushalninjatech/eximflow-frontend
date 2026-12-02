# U · Print layouts (PRN-01…PRN-20)

*Group U of the screen inventory: every document EximFlow prints, as a pixel-precise A4/Letter page in the buyer's language. Built in wave F0 (`fe/print`).*

## Routes

| Route | What |
|---|---|
| `/print/gallery` | All twenty layouts with live first-page thumbnails, search (`/`), group filter, "Preview in" language |
| `/print/<kind>/<id>?lang=<en·es·fr·de·ar·pt·zh>&paper=<A4·Letter>` | One document, print-ready: no shell, slim toolbar that disappears on paper |

Route group `app/(print)` has no shell. `@page` follows the chosen paper; each sheet is one printed page (`break-after: page`).

## Screens

| Id | Kind | Samples (mock) |
|---|---|---|
| PRN-01 | `quotation` | India→UAE CIF (en) · Germany→France DAP with 2% discount (fr) |
| PRN-02 | `proforma-invoice` | India→Peru, 30% advance, bank details (es) · Vietnam→USA, LC beneficiary details, Letter (en) |
| PRN-03 | `purchase-order` | Indian supplier, INR, IGST 5%, lakh/crore words · Sweden→USA SEK, Letter · Brazil→Germany (de) |
| PRN-04 | `commercial-invoice` | India→Germany 34 lines, 4 pages, LUT (de) · India→Saudi Arabia IGST paid (ar, RTL) · Germany→China by air (zh) · Brazil (pt) · USA→Canada EAR, Letter |
| PRN-05 | `packing-list` | 40 lines across 2 containers, 3 pages (de) · Kenya→Netherlands air (en) |
| PRN-06 | `shipping-instructions` | to order of bank, 3/3 originals · sea waybill, prepaid |
| PRN-07 | `vgm` | Method 1 with weighbridge · Method 2 reefer |
| PRN-08 | `bill-of-exchange` | 60 days after BL under LC · EUR 1.25 M, 90 days after sight (pt) |
| PRN-09 | `bank-covering-letter` | negotiation under LC (UCP 600) · D/P collection (URC 522) |
| PRN-10 | `beneficiary-certificate` | LC statements · German |
| PRN-11 | `shipment-advice` | to the buyer (de) · to the insurer under open policy |
| PRN-12 | `certificate-of-origin` | India–UAE CEPA with origin criteria · non-preferential chamber (fr) |
| PRN-13 | `non-hazardous-declaration` | three products with CAS · Letter (es) |
| PRN-14 | `cha-authority` | letter of authority to the customs broker, six acts |
| PRN-15 | `dg-declaration` | IMDG form, class 3 + class 9 marine pollutant |
| PRN-16 | `insurance-declaration` | CIF + 10% · air cargo EUR |
| PRN-17 | `certificate-of-analysis` | all pass (de) · one result out of spec |
| PRN-18 | `customs-invoice` | Canada customs invoice (fr, Letter) · Vietnam→UAE value declaration (ar, AED) |
| PRN-19 | `labels` | carton labels with handling marks · bag labels (es) |
| PRN-20 | `bank-letter` | realisation extension · write-off · LC amendment request (de) |

Mock-only ids for states: `demo-forbidden` (403 → "Hidden for your role"), `demo-error` (503 → retry); any other unknown id → "This document doesn't exist"; an unknown kind explains itself.

## Code

| Path | What |
|---|---|
| `lib/print/types.ts` | Data shape per kind (`PrintDataOf<K>`); money as decimal strings, quantities with units |
| `lib/print/registry.ts` | kind → layout component + samples + meta (`KIND_META`: screen id, group, phase, compose type, default paper) |
| `lib/print/decimal.ts` | Exact BigInt decimals, ISO 4217 minor units (JPY 0, KWD 3), half-away-from-zero rounding, locale formatting |
| `lib/print/words.ts` | Amounts in words: English (international + lakh/crore), Spanish, French, German, Portuguese, Arabic (counted-noun forms), Chinese financial numerals |
| `lib/print/paginate.ts` | Pure pagination: repeated headers, carried/brought-forward totals, totals never alone, signature keeps the block before it |
| `lib/print/i18n.ts` | Document-language context (`docContext(lang)`): ICU catalogue via next-intl `createTranslator` with English fallback, dir, number/date locale, country names, `amount`, `kg`, `qty`, `words` |
| `lib/print/packs.ts` | Per-pack letterhead registrations and declarations (India LUT/IGST/RoDTEP, EU VAT export/REX, US EAR, UAE/Vietnam/Brazil/Kenya zero-rating) — data, not code |
| `lib/print/totals.ts` | Line amounts rounded per line, subtotal, charges, total, advance/balance; packing totals |
| `lib/print/api.ts` | `PrintApi` with mock + http adapters, `usePrintDocument(kind, id)` |
| `lib/print/samples/*` | Synthetic issuers under seven packs and buyers in 15+ countries |
| `components/print/paged.tsx` | `PagedDocument`: measures blocks off screen (portal, 100 mm ruler), paginates, renders sheets |
| `components/print/blocks.tsx` | Letterhead, party/reference grids, totals + words, declarations, bank details, signature with seal |
| `components/print/layouts/*` | One component per kind |
| `components/print/print.css` | Paper typography in mm/pt; paper stays white in dark mode; print media rules; RTL bidi isolation |
| `messages/<lang>/print.json` | `ui.*` (English, chrome), `kinds.*`, `doc.*`, `decl.*` in en, es, fr, de, ar, pt, zh |

## Data

- http: `GET /print-data/{kind}/{id}` → `PrintDataOf<kind>`. **Not in openapi.json** (`// MOCK:` in `lib/print/api.ts`). The backend renders HTML today (`GET /generated-documents/{id}/html`, `POST /documents/generate/preview`); the structured payload is what lets the web app paginate and translate. Requested from the backend.
- mock: `lib/print/samples`, through `mockResponse` (latency, deep copies).

## Behaviour

- Language: defaults to the document's buyer language; `?lang=` switches labels, numbers, dates, country names and amount in words; Arabic prints right to left with Latin data isolated.
- Paper: A4 / Letter segmented control (`?paper=`); pages re-paginate.
- Zoom: fit to width by default (≤ 100%), `+`/`−` steps, `0` fits; sheets are scaled with transforms so on-screen pagination is exactly the printed one.
- Print: button, `P`, or ⌘P; the toolbar and phone print bar hide on paper.
- States: loading (sheet-shaped skeleton), forbidden, not found, error with retry, unknown kind; gallery empty search. A document that can't be shown keeps only the way back in the toolbar (no language, paper, zoom or print), and `P` does nothing until the document is here. The sample switcher is a demo aid: shown only for sample ids, from 1024 px.
- Labels (PRN-19) follow the label stock in `perSheet`: 2-up prints one wide label per row, 4-up and 6-up two per row, each as tall as its share of the sheet.
- The off-screen measuring copy is `position: fixed` at the viewport origin so a right-to-left document never widens the page.
- Responsive: phone (sticky print bar, scaled paper, no horizontal scroll), tablet (two-row toolbar), laptop, monitor, TV (body zoom).

## Tests

- Unit: `lib/print/__tests__` — decimals, words (7 languages), pagination, totals, packs, samples, catalogue completeness and placeholders.
- Component: `components/print/__tests__` — every sample through its layout, multi-page carry rows, language switching, states, gallery filters.
- e2e: `tests/e2e/print.spec.ts` — preview for every kind, then every sample of every kind (numbered sheets, no page-body overflow, no horizontal scroll), seven languages (RTL included), paper switch, print media, keyboard (zoom/print, pickers), states (toolbar without document controls), gallery, axe (WCAG 2.2 AA, serious/critical, paper excluded); runs on desktop, phone, tablet, monitor and TV projects; `E2E_SHOTS=<dir>` captures 390/1024/1440 in light and dark.

## Open

- Logo images on the letterhead (monogram today) and barcodes from the backend render (labels show a visual stand-in).
- UI chrome strings (`ui.*`) are English; document strings are in all seven languages. Other UI locales land with F8.
- Pack print rules move to `lib/packs.ts` once `GET /country-packs` exposes them (`F0-STANDIN` in `lib/print/packs.ts`).
