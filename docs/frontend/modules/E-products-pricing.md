# E — Products and pricing (PRD-01…PRD-06, PRL-01…PRL-04)

*2 Dec 2026. Module spec and build checklist for stage 2 (screens). Plan: [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §5 (patterns, §5.6 GridEditor), §7 (global), §10; parallel rules: [PARALLEL_BUILD.md](../../build/PARALLEL_BUILD.md). Owner: `fe/products` (i18n namespace `products`).*

## Where things are

| What | Where |
|---|---|
| Data layer (done, stage 1) | `lib/api/products/` (products, classification, DG, units, packings, specs, suppliers, price history), `lib/api/price-lists/` |
| Hooks the screens use | `lib/api/products/hooks.ts`, `lib/api/price-lists/hooks.ts` |
| Pure logic (checks, maths, guards, view models) | `lib/api/products/logic.ts`, `lib/api/price-lists/logic.ts`, exact decimals in `lib/api/products/decimal.ts` |
| Messages | `messages/en/products.json` (`category.*`, `status.*`, `scope.*`, `validity.*`, `candidate.*`, `guards.*`, `dg.*`, `errors.<code>`) |
| Screens (stage 2) | `app/(app)/products/**`, `app/(app)/price-lists/**`, `components/products/**` |
| E2E (stage 2) | `tests/e2e/products.spec.ts` |

Every logic function returns **issue codes** (`{ code, field, params }`), never English; the screen renders `t("errors." + code, params)` and puts it on the field named by `field` (dot paths match the API's 422 `loc`, e.g. `conversions.2.factor`, `breaks.1.min_quantity`). Server 422s arrive as `ApiError.fieldErrors` keyed the same way, and the mock adapters put the same code in the message, so one renderer handles both.

## Navigation and routes

Sidebar group **Masters**: Parties · **Products** · **Price lists** (SCOPE §6). Routes from SCREEN_INVENTORY:

| Route | Screen |
|---|---|
| `/products` | PRD-01 list (Table · Board) |
| `/products/[id]` | PRD-03 record, tab PRD-03a Details |
| `/products/[id]/classification` | PRD-03b |
| `/products/[id]/packing` | PRD-03c |
| `/products/[id]/dg` | PRD-03d |
| `/products/[id]/specs` | PRD-03e (P1) |
| `/products/[id]/certificates` | PRD-03f (P1) |
| `/products/[id]/suppliers` | PRD-03g (P1) |
| `/products/[id]/prices` | PRD-03h |
| `/price-lists` | PRL-01 |
| `/price-lists/[id]` | PRL-02 editor |

Dialogs (PRD-02, PRD-04, PRD-05, PRD-06, PRL-03, PRL-04) open over their page; on phones they are full-screen sheets with sticky bottom actions.

## Roles (backend app/core/permissions.py)

| Permission | Who | Effect here |
|---|---|---|
| `master:read` | everyone | see products and price lists |
| `master:write` | owner, admin, sales, operations, purchasing | create, edit, archive, duplicate; grid save; bulk change; clone |
| `records:archived` | owner, admin | "Archived" filter; Restore |
| `trade:read` | everyone but finance-only setups | price history tab |
| costs (`finance:read` or `trade:write`) | not viewers | approved suppliers' last price (else "Hidden for your role") |

Guards: `productGuards(product, perms)` and `priceListGuards(list, perms)` decide which actions render. Hidden, not disabled, when a role can't act; disabled with a reason when the record's state blocks it (e.g. Activate on an empty list → `guards.activateEmpty`).

---

## PRD-01 Products (Page, C1)

**Purpose.** The catalogue: find a product, see its HS code and DG flag at a glance, create, import, export.

**Layout.** List page pattern (W-01, `docs/frontend-patterns.md`). Header: title, count, view tabs **Table · Board**, primary **New product**, more menu (Import, Export, Archived — the last only with `records:archived`). Filter bar chips: Category, Dangerous goods, HS chapter, Origin; search (SKU, name, HS, CAS, technical name, customs description). Table columns: SKU (mono, pinned), Name (+ "Variant" tag when `variant_of_id`), Category, HS (`formatHs`, mono), DG (warn tone pill "DG"), Origin (flag + ISO), Unit, Net weight/unit, Updated. Board: `group_by` category · HS chapter · DG · origin, column counts, `show_empty` for category and DG. Phone: cards (SKU + name, HS, DG pill, origin flag); filters in a sheet.

**Data.**
- `list_products` `GET /products` → `useProducts(query)` (cursor, infinite), `useProductBoard({ group_by, show_empty, … })`. Query: `category`, `is_dg`, `q`, `hs_chapter` (`"none"` for missing), `origin_country` (`"none"`), `include_archived`.
- Row view model: `toProductRow(product)`; board key: `productGroupKey`.
- Export: `create_export` `POST /exports` (F0 patterns' ExportButton, resource `products`). Import: `/imports` wizard kind `products` (P-data module).

**Interactions.** Row click opens PRD-03; ⌘K "New product"; `N` opens PRD-02; multi-select bulk bar: Export, Archive (each archive may 409 → ArchiveDialog lists dependents per product).

**States.** Skeleton rows matching the table; empty ("Products are what you sell and buy. Add one or import from Excel." + New product + Import); filtered-empty with Clear filters; error with retry; archived view banner.

**AI twin.** "Find duplicates with AI" is not in scope; the AI hook here is the import wizard's column mapping (Suggested by AI) owned by P-data.

**Global.** No India assumption: origin any ISO country; HS is the 6-digit WCO base, national codes live per country on PRD-03b.

**Acceptance.**
1. Search "pepper" shows SPC-BP-550 and SPC-BP-500 (variant tag on the second).
2. Board by DG shows 3 DG products; by HS chapter ends with "Not stated".
3. A viewer sees no New/Archive; an owner sees Archived; a sales user doesn't.
4. 390 px: cards, no horizontal scroll, New product as sticky bottom action.

## PRD-02 New product (Dialog, C1)

**Fields.** SKU (no spaces, ≤ 64), Name, Category (9 enums, default Other), Unit (UN/ECE picker from `lib/api/reference`, required), HS code (HSCodePicker PRD-05; stored digits only), HS country, Origin country (CountryPicker), CAS number (normalised on blur with `normalizeCas`, check digit with `validateCas`), Technical name, Grade, Net weight per unit + weight unit, Is DG (checkbox; if on, offer "Add DG details next").

**Data.** `create_product` `POST /products` → `useCreateProduct()`; body built with `productCreate(d)` (fills `category`, `is_dg` defaults the contract requires). Idempotency-Key held per dialog until success.

**Checks.** `checkProductDraft(d)` live per field; server 422 `fieldErrors` on the same fields; 409 `sku_taken` on SKU.

**Interactions.** "Create product" (primary), "Create and add another"; Esc closes with dirty guard. After create: toast with "Open" link; when Is DG is on, open PRD-03d.

**Acceptance.** Typing CAS `64 19 8` shows "The check digit should be 7, not 8"; `64-19-7` passes. Creating a taken SKU shows the 409 on the SKU field.

## PRD-03 Product record (Page, C1)

**Header.** SKU chip (mono, copy), name, category pill, DG pill (with `dgSummaryParts` tooltip), "Variant of <SKU>" link when `variant_of_id`, archived banner (read-only; Restore for `records:archived`). Primary: **Edit** (drawer). More menu: **Duplicate as variant** (dialog: new SKU prefilled with `nextVariantSku`, name), **Archive**, Copy link, History (W-06), Files (W-07).

**Tabs.** Details · Classification · Units and packing · Dangerous goods · Price history · (P1) Specifications · Certificates · Suppliers. Counts on tabs where cheap (packings, classifications). URL-addressable per the routes table.

**Data.** `get_product` `GET /products/{product_id}` → `useProduct(id)`; `update_product` `PATCH` → `useUpdateProduct(id)` (optimistic, If-Match = `version`; 412 → ConflictDialog W-05); `delete_product` `DELETE` → `useArchiveProduct(id)` (409 `has_dependents` → ArchiveDialog with refs: open sales orders, open purchase orders); `restore_product` → `useRestoreProduct(id)`; `duplicate_product` `POST /products/{id}/duplicate` → `useDuplicateProduct(id)` (copies DG, codes, units, live packings).

**Right rail.** Where used: price lists containing it (`list_price_lists?product=`), open POs (`list_purchase_orders` filtered client-side until a product filter exists), comments.

**Acceptance.** Archiving SPC-CRD-8MM lists SO-26-0055 in the dialog; duplicating CHM-IPA-99 opens the new variant with DG UN1219 and two packings.

## PRD-03a Details (Tab, C1)

Read view with inline edit per field (W-02 editing rules): commercial description, customs description, technical name, CAS no. (validated), grade, attributes (key/value editor), images (files on subject `product`, `ProductDetail.images`; upload through W-07 Files with the `product` subject). Save via `useUpdateProduct` with `productPatch(before, after)` so only changed fields travel.

**AI twin.** "Draft customs description with AI" (F7 surface, `POST /ai/drafts`, MOCK until it ships): ghost text in the field, Tab to accept. Never saves itself.

## PRD-03b Classification (Tab, C1)

**Purpose.** HS 6 + national export and import codes per country (pack), with the pack's export policy and incentive rates, effective-dated.

**Layout.** As-of date picker (default today) in the tab header. A card per country: flag + country, pack name; Export code / Import code (mono, `formatted`), tariff line description and unit; Export policy pill (Free ok · Restricted warn · Prohibited block · STE warn) with conditions and source; incentive rates table (programme, rate %, cap, valid to, verified); warnings list (`hs6_differs`, `not_in_schedule`, `no_pack_data`, and the policy note). "Add country" opens the edit dialog.

**Edit dialog.** Country (CountryPicker), Export code and Import code (each with the HSCodePicker in tariff mode, PRD-05), Notes. `validateTariffCode` per field; server answers `tariff_code_invalid` with `details.field`.

**Data.** `list_product_classifications` `GET /products/{id}/classifications?date=` → `useClassifications(id, date)`; `get_product_classification` → `useClassification(id, country, date)`; `put_product_classification` `PUT …/{country}` → `useSaveClassification(id)`: **create** with `version: null` (201; a stale create answers 412 `classification_missing`), **replace** with the row's `version` (428 without, 412 when stale).

**Global/pack notes.** Fields and labels come from the pack (ITC-HS 8 in India, HTS 10 in the US, CN 8 in the EU…); the UI never hard-codes a schedule. India pack shows RoDTEP; packs without data show "No export policy or incentive data for <country> yet" (`no_pack_data`).

**Acceptance.** SPC-BP-550 IN shows 0904.11.10, Free (default basis, with the confirm-policy note) and RoDTEP 1.00 %; adding BR import 2905.12.00 to IPA creates v1; saving again with a stale version shows W-05.

## PRD-03c Units and packing (Tab, C1)

**Units block.** Base unit (read-only, from the product). Conversions table: unit (UnitPicker), factor ("1 XBG = 25 KGM"), "fixed" badge for SI ratios. `checkConversions(base, rows, unitFacts(UNITS))` live; fixed ones fill themselves. Save → `useSaveProductUnits(id)` with the **product's** version (`put_product_units` `PUT /products/{id}/units`); 409 `unit_in_use` names the packings counted in a removed unit.

**Packings block.** Cards (phone) / table (desktop): name, package type (+ inner count), qty per package + unit, net / tare / gross + unit, L×W×H + unit, CBM (6 dp), per pallet, per container type, Default pill. Row actions: Edit (PRD-04), Make default, Archive (409 while live price lists use it → ArchiveDialog lists price lists). "Plan a quantity" mini-calculator: `planPacking(specOf(packing), qty)` shows packages (+ last part), net/gross, CBM, pallets, containers.

**Data.** `get_product_units`, `put_product_units`; `list_product_packings` (`include_archived` toggle), `get_product_packing`, `create_product_packing`, `update_product_packing`, `delete_product_packing` → `useProductUnits`, `useSaveProductUnits`, `usePackings`, `useCreatePacking`, `useUpdatePacking` (optimistic; making one default un-defaults the rest in the cache), `useArchivePacking`.

## PRD-04 Packing configuration (Dialog, C1)

Fields: name, package type (PackageTypePicker, UN/ECE Rec 21), quantity per package + unit (product's units only), inner package type + count (together), net / tare / gross (any two; the third derives — show it as derived), weight unit, length / width / height (+ CMT/MMT/INH…), packages per pallet, container fill rows (ISO 6346 type + packages), default, notes. `checkPacking(draft, ctx)` on every change shows issues on fields and the derived figures (`derived.gross_weight`, `derived.volume_cbm`). On edit, a changed weight re-derives the right one (`rederiveWeights`), matching the server. Body built with `packingCreate(d)`.

**Acceptance.** Net 25 + gross 25.2 shows tare 0.2; 60×40×15 cm shows 0.036000 m³; net 10, tare 1, gross 12 shows "Gross weight must equal net plus tare (11)".

## PRD-03d Dangerous goods (Tab, C1)

Form: UN number (4 digits), proper shipping name, IMDG class (ImdgClassPicker, `list_imdg_classes`), subsidiary risks (multi), packing group (I/II/III), flash point °C, EmS, marine pollutant. `checkDangerousGoods(w)` → errors (block save) and warnings (amber, e.g. `packing_group_expected`, `flash_point_expected`, `ems_format`). Empty state when `useDangerousGoods` returns null (the API's 404): "Not dangerous goods" + "Add DG details". Saving (`put_dangerous_goods`, no If-Match in the contract) marks the product DG; clearing "Is DG" on the product removes the details (confirm dialog says so). Body via `dgWrite(d)`.

**AI twin.** "Read from SDS with AI": upload an SDS PDF (W-07), the AI fills the form as ghost values with evidence (section 14 of the SDS highlighted). F7 owns the extraction surface; this tab hosts it. MOCK until `/ai/drafts` exists.

## PRD-03e Specifications (Tab, P1) · PRD-06 Specification parameter (Dialog)

Parameters with method, unit and limits (min / max / text) in order; used by QC-02 to generate a CoA. Dialog checks: parameter required; a limit required; max ≥ min. Hooks `useProductSpecs`, `useCreateSpec`, `useUpdateSpec`, `useDeleteSpec`. **MOCK: `/products/{id}/specs` not in openapi.json.**

## PRD-03f Certificates and SDS (Tab, P1)

Files on the product (W-07, subject `product`) with a label (Halal, GMP, REACH, SDS…) and an expiry date; expiring ≤ 60 days warn, expired block. API_PLAN: via `/files` + expiry field (expiry field not yet in `FileLinkRead`; show it from the link label until it is — note in the report).

## PRD-03g Suppliers (Tab, P1)

Approved suppliers: supplier chip (flag), last price + currency (Hidden for your role without costs), lead time days, MOQ, preferred (one per product), approved on, notes. Hooks `useProductSuppliers`, `useAddProductSupplier`, `useUpdateProductSupplier`, `useRemoveProductSupplier`. **MOCK: `/products/{id}/suppliers` not in openapi.json.**

## PRD-03h Price history (Tab, C1)

**Layout.** Buyer summary strip (one card per buyer + currency + unit: last price, range min–max, count, last ref and date) above a table of entries newest first: date, kind (Quotation/Sales order), ref (chip → record), buyer (chip with flag), Incoterm + place, quantity + unit, unit price (tabular, 4 dp kept), discount %, status label. Filters: buyer, currency, kind, date range, include drafts.

**Data.** `get_product_price_history` `GET /products/{id}/price-history` → `usePriceHistory(id, query)` (cursor; `buyers` on the first page).

**Acceptance.** CHM-IPA-99 shows Rheinwerk with last 1.385 EUR, range 1.385–1.42, 3 entries.

## PRD-05 HS code picker (Dialog, C1)

Owned by F0 ui (`components/ui` HSCodePicker over `lib/api/reference`: `search_hs` `GET /reference/hs`, `search_tariff` `GET /reference/tariff/{country}`). Two modes: WCO (section → chapter → heading, search by code or words) and national tariff for a country (8–10 digits with description and unit). This module consumes it on PRD-02, PRD-03a and PRD-03b; if it isn't merged when stage 2 starts, a local `components/products/hs-picker.tsx` stand-in marked `// F0-STANDIN: replace with components/ui HSCodePicker`.

---

## PRL-01 Price lists (Page, C1)

**Layout.** List page: name + ref (mono), status pill (Draft neutral · Active ok · Inactive neutral, archived banner), currency, basis (Incoterm + place), validity (`validityState` → "Valid until 30 Mar" / "Starts 1 Jan" / "Ended 3 Nov"; ≤ 14 days to `valid_to` warn via `daysToExpiry`), applies to (scope chip: Buyer's own · Country · General, then buyer chips / country flags), lines count. Filters: status, currency, buyer, product, search. Primary **New price list** (dialog: name, currency, Incoterm + place, validity, buyers, countries → `useCreatePriceList`, opens PRL-02). Phone: cards. Row view model `toPriceListRow(list, today)`.

**Data.** `list_price_lists` → `usePriceLists(query)`; `create_price_list` → `useCreatePriceList`.

## PRL-02 Price list editor (Page, C1)

**Header.** Name (inline), ref, status with actions **Activate** (disabled with reason when empty) / **Deactivate**, currency (locked once there are lines: `guards.canChangeCurrency`; 409 `currency_has_lines` otherwise), Incoterm + place, validity range, buyers (PartyPicker, buyers only), countries (multi CountryPicker), notes. Header edits → `useUpdatePriceList(id)` with `checkHeader` first. More menu: Bulk price change (PRL-03), Clone (PRL-04), Archive / Restore, History, Export.

**Lines grid (GridEditor, plan §5.6).** Columns: Product (in-cell ProductPicker; shows SKU + name, "Archived" tag when `product_archived`), Packing (that product's packings), Unit (product's convertible units), MOQ, Unit price (4 dp), Breaks (expandable sub-rows: min quantity → price), Notes. Keyboard: arrows/Tab/Enter, Ctrl+D fill down, Delete clears, Ctrl+Z. **Paste from Excel**: `parsePastedTable(text)` → column mapping on paste (SKU, price, MOQ… mapped by header names; numbers through `normalizePastedNumber` with the locale's decimal separator). Per-cell validation: `validateGrid(rows, ctx)` (ctx from `mockConverter`-equivalent: the product's units read with `useProductUnits` in http mode) → red cell + message. Save the whole grid: `useSavePriceListLines(id)` (`put_price_list_lines` `PUT /price-lists/{id}/lines`, rows → `toLinesWrite`); optimistic; the server's 422 `details.position` maps back to the row. Dirty-state guard on navigation. Running bar: lines, products, lowest/highest price.

**Preview panel.** "What does a buyer pay?": buyer, quantity, unit, date → `usePriceLookup` (`lookup_price` `GET /price-lists/lookup`) showing match, explanation and the candidates with outcomes (`candidate.*`).

**States.** Archived = read-only grid; conflict 412 on save → W-05 (their grid vs yours, row by row); loading skeleton rows.

**Acceptance.**
1. Pasting three rows "SKU ⇥ 1,234.50" creates three lines with prices 1234.50.
2. Two lines for the same product/packing/unit mark the second "Another line has the same product…".
3. Activating PL-26-0005 (one line) works; activating a new empty list shows the reason, no request.
4. Lookup for Rheinwerk / CHM-IPA-99 / 12,800 kg picks PL-26-0002 with "buyer's own list".

## PRL-03 Bulk price change (Dialog, C1)

Method (Percent / Amount), value, filter (all, category, products, selected lines), include breaks, rounding (mode half-up / up / down, step 0.01 / 0.05 / 1 / 10 / custom). Live preview table (old → new, Δ) from `previewBulkUpdate(lines, req)` locally on every keystroke, confirmed by `useBulkPricePreview(id, body)` (server preview, no version). "Apply to N prices" → `useApplyBulkUpdate(id)` with the list's version (428 without). Errors: `nothing_matched`, `price_negative` (with count), `step_positive`. Summary line from `changeSummary`.

## PRL-04 Clone price list (Dialog, C1)

New name, currency (default the source's), exchange rate (required iff the currency changes: `checkClone`), rounding, validity, copy buyers and countries (checkbox). Result is a draft; opens it. `useClonePriceList(id)` (`clone_price_list`). Archived products/packings are skipped (say so in the confirmation when any are).

**Acceptance.** Cloning "Solvents — Europe 2026" into GBP at 0.855 with step 0.01 up gives 1.24 for the 1.45 drum line.

---

## Data layer summary (stage 1, built)

| Domain | Interface | Adapters | Hooks |
|---|---|---|---|
| Products | `ProductsApi` (`lib/api/products/api.ts`) | `httpProductsApi` (typed client on real paths), `mockProductsApi` (in-memory, backend rules) | `useProducts`, `useProductBoard`, `useProduct`, `useCreateProduct`, `useUpdateProduct`, `useArchiveProduct`, `useRestoreProduct`, `useDuplicateProduct`, `useClassifications`, `useClassification`, `useSaveClassification`, `useDangerousGoods`, `useSaveDangerousGoods`, `useProductUnits`, `useSaveProductUnits`, `usePackings`, `useCreatePacking`, `useUpdatePacking`, `useArchivePacking`, `usePriceHistory`, specs and suppliers hooks |
| Price lists | `PriceListsApi` | `httpPriceListsApi`, `mockPriceListsApi` | `usePriceLists`, `usePriceList`, `useCreatePriceList`, `useUpdatePriceList`, `useSavePriceListLines`, `useBulkPricePreview`, `useApplyBulkUpdate`, `useClonePriceList`, `useArchivePriceList`, `useRestorePriceList`, `usePriceLookup` |

Mode: `productsApi()` / `priceListsApi()` read `getApiMode()` per call. In mock mode every operationId above is also registered with `defineMockOp`, so other modules calling `callOp("list_products")`, `callOp("lookup_price")` (quotation editor) or `useOp(...)` get the same data.

**MOCK endpoints (not in openapi.json):** `GET/POST /products/{id}/specs`, `PATCH/DELETE /products/{id}/specs/{spec_id}`, `GET/POST /products/{id}/suppliers`, `PATCH/DELETE /products/{id}/suppliers/{link_id}`. AI drafts (`POST /ai/drafts`) belong to F7.

**Stream invalidation:** registered with `lib/api/stream/registry` at import (`registerProductStream`: `product.*` → products and price lists; `registerPriceListStream`: `price_list.*`).

**Fixtures (synthetic, global):** 17 products across chemicals, spices, rice, textiles, ceramics, pumps, flanges, pharma, electronics (origins IN, CN, TR, VN; one archived, one variant); national codes for IN, US, EU, AE, BR, VN, KE; 8 price lists in EUR/USD for buyers in DE, AE, KE, US, FR and country lists for the EU and GCC.

## Audit notes (2 Dec 2026)

- PRD-03f: mock product files are seeded per product (`lib/api/products/file-seeds.ts`, through `seedFilesMockFor`): IPA has an expired ISO, a REACH certificate expiring in 38 days and a current SDS. Labels written in the viewer's language parse back to their kind.
- PRD-03c: packings render as reflowing cards (figures grid) at every width instead of a wide table.
- PRD-03h: buyer, quantity and unit price stay visible with the rail open; kind, Incoterm, discount and status are in the column picker.
- Lists fit 1440 px without inner scrolling (unit column on products starts hidden).
