# Building screens with the shared patterns

*F0 patterns, 2 Dec 2026. The recipe every module follows for a list page, a record page, a create flow, a line-item grid and a document surface. Everything below imports from `@/components/patterns`. Working demos of every pattern: `/ui/patterns` (dev server), source in `components/patterns/demo/`.*

Read with: [`FRONTEND_PLAN.md`](../FRONTEND_PLAN.md) §5 (the what), [`build/PARALLEL_BUILD.md`](../build/PARALLEL_BUILD.md) (the rules).

## 0. Rules that apply to every screen

| Rule | How |
|---|---|
| Screen id at the top of the screen component | `// SO-01 Sales orders` and pass `screen="SO-01"` to `ListPage` / `RecordPage` (rendered as `data-screen`) |
| Data only through your domain's hooks | `lib/api/<domain>/index.ts`: hooks over `useOp` / `useInfiniteOp` / `useOpMutation` (typed by `operationId`), mock handlers via `defineMockOp` |
| Every string through `t()` in your namespace | `messages/en/<namespace>.json`; ICU plurals `{count, plural, one {# order} other {# orders}}` |
| Money, quantities, totals | Decimal strings only. `MoneyText`, `sumDecimals`, `mulDecimals`, `formatDecimal`; never `Number()` maths for display |
| States | loading = the pattern's skeleton; error = `ErrorPanel` (maps 403/404/429/5xx); empty = `ListEmpty`; archived = `archived` prop; cost-hidden = `HiddenForRole`; conflict = `useRecordWrite`; AI off = hide the AI slot |
| Colour = meaning | `StatusLabel tone`, `text-block-ink`/`warn-ink`/`ok-ink`; no inline hex; `bg-panel`/`bg-subtle`/`bg-canvas`, never `bg-white` (dark mode) |
| Phones | Patterns already switch: tables → cards, drawers → full screen, sticky bottom actions. Don't add `hidden md:flex`; use `max-md:hidden` |

## 1. List page (W-01)

The page owns the URL state; the domain hook turns it into a query; `ListPage` draws the header, filter bar, saved views, view tabs, export, archived toggle and the loading/empty/error states; `DataTable` (or `Board`, `Calendar`, `Timeline`) draws the rows.

```tsx
// SO-01 Sales orders
"use client";
import { ListPage, DataTable, useListState, MoneyText, DateText, type FilterField, type TableColumn, type QuickFilter, type GroupDef } from "@/components/patterns";
import { RefChip, PartyChip } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useSalesOrders, SO_STATUSES, type SalesOrderRow } from "@/lib/api/sales";

const FIELDS: FilterField<SalesOrderRow>[] = [
  { id: "status", label: "Status", type: "enum", options: SO_STATUSES, value: (r) => r.status },
  { id: "customer", label: "Customer", type: "ref", param: "customer_id", value: (r) => r.customer.id, loadOptions: searchParties },
  { id: "owner", label: "Owner", type: "user", options: members, value: (r) => r.owner_id },
  { id: "total", label: "Total (base)", type: "money", value: (r) => r.total_base.amount, group: "Money" },
  { id: "order_date", label: "Order date", type: "date", value: (r) => r.order_date, group: "Dates" },
  // Pack-aware: the label follows the workspace's country pack ("Shipping bill" in India, "EEI" in the US).
  { id: "declaration_no", label: "Export declaration", packTerm: "exportDeclaration", type: "text", group: "Customs" },
];

const QUICK: QuickFilter[] = [
  { id: "mine", label: t("quick.mine"), clauses: [{ field: "owner", op: "in", values: ["me"] }] },
  { id: "due_week", label: t("quick.dueWeek"), clauses: [{ field: "ship_by", op: "next_days", values: ["7"] }] },
];

const GROUPS: GroupDef<SalesOrderRow>[] = [
  { id: "status", label: "Status", value: (r) => r.status, labelOf: statusLabel, order: SO_STATUSES.map((s) => s.value) },
  { id: "customer", label: "Customer", value: (r) => r.customer.id, labelOf: (_k, r) => r.customer.name },
];

export function SalesOrdersScreen() {
  const t = useT("sales");
  const list = useListState<SalesOrderRow>({ page: "orders", fields: FIELDS, quickFilters: QUICK, defaults: { sort: [{ id: "order_date", desc: true }] } });
  const orders = useSalesOrders(list.apiQuery);          // useInfiniteOp("list_sales_orders", { query: list.apiQuery })

  const columns: TableColumn<SalesOrderRow>[] = [
    { id: "number", header: t("col.number"), kind: "ref", value: (r) => r.number, cell: (r) => <RefChip value={r.number} href={`/sales-orders/${r.id}`} size="sm" />, card: "title" },
    { id: "customer", header: t("col.customer"), kind: "party", value: (r) => r.customer.name, cell: (r) => <PartyChip name={r.customer.name} country={r.customer.country} /> },
    { id: "status", header: t("col.status"), kind: "status", value: (r) => r.status, cell: (r) => <StatusLabel tone={toneOf(r.status)}>{labelOf(r.status)}</StatusLabel> },
    { id: "total", header: t("col.total"), kind: "money", money: (r) => r.total, base: (r) => r.total_base, sum: true },   // footer + group sums in base currency
    { id: "ship_by", header: t("col.shipBy"), kind: "date", value: (r) => r.ship_by, cell: (r) => <DateText value={r.ship_by} /> },
    { id: "incoterm", header: t("col.incoterm"), value: (r) => r.incoterm,
      edit: { type: "select", options: INCOTERMS, save: (r, v) => update.mutateAsync({ path: { sales_order_id: r.id }, body: { incoterm: v }, ifMatch: etagOf(r) }) } },
  ];

  return (
    <ListPage
      list={list} screen="SO-01" title={t("title")} noun={t("noun")}     // noun: "sales orders"
      count={orders.first?.total ?? null}
      views={["list", "board", "calendar"]}
      primaryAction={{ label: t("new"), href: "/sales-orders/new", shortcut: "C" }}
      importAction={{ href: "/import?kind=sales_orders" }}
      exportResource="sales_orders" exportColumns={…}
      groupOptions={GROUPS} sortOptions={[{ id: "order_date", label: t("col.orderDate") }, { id: "total", label: t("col.total") }]}
      loading={orders.query.isLoading} error={orders.query.error} onRetry={() => orders.query.refetch()}
      isEmpty={orders.items.length === 0}
      empty={{ title: t("empty.title"), body: t("empty.body") }}       // one line on what the list is for
    >
      {(view) => view === "board" ? <Board … /> : view === "calendar" ? <Calendar … /> : (
        <DataTable
          label={t("title")} list={list} rows={orders.items} columns={columns} getRowId={(r) => r.id}
          groups={GROUPS} sorting="server" rowHref={(r) => `/sales-orders/${r.id}`}
          rowActions={(r) => [{ id: "open", label: t("open"), href: … }, { id: "archive", label: t("archive"), tone: "danger", onSelect: () => setArchiving(r) }]}
          bulkActions={[{ id: "edit", label: t("setField"), run: (rows) => setBulk(rows) }, …]}
          hasMore={orders.hasMore} loadingMore={orders.isLoadingMore} onLoadMore={orders.loadMore} totalCount={orders.first?.total}
          persistKey="sales-orders"
        />
      )}
    </ListPage>
  );
}
```

What you get without writing it: search (`/` focuses it), quick chips, the typed filter builder, group / sort / density menus, saved views (personal and team, via `/saved-views`), remembered layout (`/me/view-preferences/{page}` for the pages in the contract), the **Archived** toggle, **Export** (job + toast + download), **Import** link, the bulk bar, keyboard rows (J/K or ↑/↓, Enter opens, X selects, Esc clears), column resize / reorder (drag or header menu) / hide / reset, pinned first column, sticky header and totals, virtualisation over 80 rows, phone cards.

URL keys: `v` view · `q` search · `f` filter (repeated, `field:op:values`) · `qf` quick filters · `g` group · `s` sort (`-eta,ref`) · `d` density · `arch` archived · `sv` saved view. Two lists on one page: `useListState({ prefix: "lines" })`.

**API query.** `list.apiQuery` maps clauses with the defaults below; a field whose endpoint differs passes `toQuery`.

| Operator | Query |
|---|---|
| `in` / `not_in` | `status=a&status=b` / `status_not=…` |
| text `contains`, `eq` | `param=value` |
| number `gte`/`lte`/`between` | `param_min`, `param_max` |
| date `on`/`before`/`after`/`between`/`next_days`/`last_days` | `param_from`, `param_to` (YYYY-MM-DD, workspace days) |
| `empty` / `not_empty` | `param_empty=true/false` |
| plus | `q`, `sort`, `group_by`, `include_archived=true` |

**Mock adapters** filter with the same declaration: `rows.filter((r) => matchAll(r, clauses, FIELDS, { me: userId }))`, or the whole thing with `list.apply(rows)` for small client-side lists.

**Board, Calendar, Timeline** (`@/components/views`) take plain props; build columns from the same rows. A board move that the backend forbids returns a reason from `move.check` (the card shakes back and the reason is said); `move.onMove` persists with `ifMatch`.

## 2. Record page (W-02) with inline edit, conflicts, archive, history, files, comments, tasks

```tsx
// SO-02 Sales order
export function SalesOrderScreen({ id }: { id: string }) {
  const t = useT("sales");
  const order = useSalesOrder(id);                           // useOp("get_sales_order", { path: { sales_order_id: id } })
  const subject = { type: "sales_order", id } as const;
  const write = useRecordWrite({
    record: order.data, noun: t("nounOne"),
    fields: [{ key: "incoterm", label: t("col.incoterm") }, { key: "ship_by", label: t("col.shipBy") }],
    save: (patch, ifMatch) => callOp("update_sales_order", { path: { sales_order_id: id }, body: patch, ifMatch }),
    reload: () => callOp("get_sales_order", { path: { sales_order_id: id } }),
    onSaved: () => client.invalidateQueries({ queryKey: ["orders"] }),
  });
  const o = order.data;
  return (
    <>
      <RecordPage
        screen="SO-02" noun={t("nounOne")} loading={order.isLoading} error={order.error} onRetry={order.refetch}
        back={{ label: t("title"), href: "/sales-orders" }}
        header={{
          ref: o.number, title: o.title, party: { name: o.customer.name, country: o.customer.country, role: t("customer") },
          status: <StatusLabel tone={…}>{…}</StatusLabel>,
          facts: [{ label: t("total"), value: <MoneyText value={o.total} /> }, { label: t("shipBy"), value: <DateText value={o.ship_by} /> }],
          primary: { label: t("issueProforma"), onClick: issue, disabledReason: o.lines.length ? null : t("needsLines") },   // the next step
          secondary: [{ label: t("history"), onClick: () => setHistory(true) }],
          onDuplicate: duplicate,                                   // more menu: Duplicate · Copy link · Print · Archive
        }}
        archive={{ noun: t("nounOne"), mode: "cancel", reasons: [...], onConfirm: (reason) => cancel(reason) }}   // 409 has_dependents → list with links
        archived={o.archived_at ? { at: o.archived_at, by, reason, canRestore: can("sales_orders:restore"), onRestore } : null}
        tabs={[
          { id: "overview", label: t("tab.overview"), content: <Overview write={write} order={o} /> },
          { id: "lines", label: t("tab.lines"), count: o.lines.length, content: <Lines … /> },
          { id: "files", label: t("tab.files"), count: files.items.length, content: <FilesPanel subject={subject} readOnly={!!o.archived_at} /> },
          { id: "tasks", label: t("tab.tasks"), content: <TasksPanel subject={subject} /> },
          { id: "history", label: t("tab.history"), content: <HistoryList subject={subject} /> },
        ]}
        rail={{ deadlines, ai: aiOn ? <AiActivity subject={subject} /> : undefined, related, comments: <CommentsPanel subject={subject} compact /> }}
      />
      {write.dialog}                                                 {/* W-05: field-by-field Keep mine / Take theirs */}
      <HistoryDrawer open={history} onClose={…} subject={subject} />
    </>
  );
}

function Overview({ write, order: o }) {
  return (
    <FieldList>
      <InlineField label={t("col.incoterm")} value={o.incoterm} display={o.incoterm} field={{ type: "select", options: INCOTERMS, required: true }} readOnly={!can("sales_orders:write") || !!o.archived_at} onSave={(v) => write.save({ incoterm: v })} />
      <InlineField label={t("unitCost")} value="" display="" hidden={!can("costs:read")} />    {/* "Hidden for your role" */}
    </FieldList>
  );
}
```

- Tabs are in the URL (`?tab=files`), arrow keys move between them, counts show when given.
- The rail sits beside content from 1280 px (toggle with `]`), always open from 1680 px, below content under 1280 px.
- Section edits: `<SectionDrawer title fields initial onSave={(v) => write.save(patchFrom(v))} />` — 422 errors land on fields; unsaved changes are guarded; ⌘Enter saves.
- On phones the primary and one secondary action stick to the bottom.
- Actions a role can't take: `hidden: true`. Data a role can't see: `InlineField hidden` / `<HiddenForRole />`. A 403 page: `ErrorPanel` says the missing permission in plain words (reads `details.permission`).

## 3. Create flows (W-03)

Small records in a drawer; every create sends one Idempotency-Key per attempt (`useCreateFlow` keeps it across retries, renews after success).

```tsx
<CreateDrawer
  open={open} onClose={close} noun={t("contact")}
  fields={[
    { name: "full_name", label: t("name"), type: "text", required: true, autoComplete: "name" },
    { name: "email", label: t("email"), type: "email" },
    { name: "phone", label: t("phone"), type: "phone", help: t("phoneHelp") },
    { name: "is_primary", label: t("primary"), type: "checkbox" },
  ]}
  initial={{ party_id: party.id }}                 // prefill from context
  keepOnAnother={["party_id"]}                     // "Create and add another" keeps these
  create={async (v, idempotencyKey) => {
    const c = await callOp("add_contact", { path: { party_id: party.id }, body: toBody(v), idempotencyKey });
    return { id: c.id, ref: c.full_name };
  }}
/>
```

Large records: a page with an autosaved local draft (restored on the next visit), extra sections (lines) and a sticky action bar.

```tsx
const flow = useCreateFlow({ fields: HEADER_FIELDS, initial: prefillFrom(searchParams), draftKey: "quotation:new", create: (v, key) => createQuotation(v, lines, key) });
<CreatePage title={t("newQuotation")} noun={t("quotation")} back={{ label: t("quotations"), href: "/quotations" }} flow={flow} onCreated={(r) => router.push(r.href!)}>
  <RecordForm fields={HEADER_FIELDS} form={flow.form} summary={flow.summary} />
  <GridEditor … />
</CreatePage>
```

Field types: `text textarea number decimal money date datetime select email phone url checkbox custom`. Validation: `required`, `pattern {regex, message}`, `min/max`, `scale` (decimals; money uses the currency's minor units), `maxLength`, `validate(value, values)`. Pickers plug in through `render` (`CustomFieldProps`). AI-filled fields: `ai: { confidence }` shows "Suggested by AI · 97% confident".

## 4. Grid editor (§5.6) — line items

```tsx
const columns: GridColumn<Line>[] = [
  { key: "product", header: t("product"), type: "picker", width: 170, aliases: ["sku", "item"],
    picker: { search: searchProducts, onPick: (row, o) => ({ product_id: o.value, description: o.data.name, hs_code: o.data.hs, unit: o.data.unit, unit_price: o.data.price }),
              resolve: (text) => productBySku(text), display: (r) => r.sku ?? "", createLabel: (q) => t("createProduct", { name: q }), onCreate } },
  { key: "description", header: t("description"), type: "text", required: true, width: 230 },
  { key: "quantity", header: t("qty"), type: "decimal", scale: 3, required: true, min: "0.001", aliases: ["qty", "menge"] },
  { key: "unit", header: t("unit"), type: "select", options: UNITS },
  { key: "unit_price", header: t("price"), type: "money", currency: () => doc.currency, required: true },
  { key: "amount", header: t("amount"), type: "computed", scale: 2, compute: (r) => lineAmount(r.quantity, r.unit_price, doc.currency) },
];
<GridEditor label={t("lines")} columns={columns} rows={lines} onChange={setLines} newRow={blankLine} rowNoun={t("line")}
  totals={(rows) => [{ label: t("subtotal"), value: `${formatDecimal(sumDecimals(rows.map(amount)), { scale: 2 })} ${doc.currency}`, emphasis: true }]} />
```

Keyboard: arrows, Shift+arrows (range), Tab / Shift+Tab (Tab at the end adds a row), Enter / F2 edit, typing replaces, Enter commits and moves down (adds a row at the end), Esc cancels, Delete clears, ⌘C / ⌘X / ⌘V (TSV — Excel, Sheets, Numbers), ⌘D fill down, ⌘Z / ⇧⌘Z, ⇧⌘Enter insert row, ⇧⌘⌫ delete rows, ⌘A select all. Paste with a header row (or more columns than fit) opens the column mapping, guessed from headers and `aliases`. Pasted SKUs resolve through `picker.resolve`; unknown ones are flagged "Pick from the list". Values are normalised (`1.234,50` → `1234.50`); invalid cells are underlined red, the bar counts them and "N cells need attention" jumps to the next. Blank rows are ignored (`isBlankRow`) — strip them before saving. Save with ⌘Enter from the page. On phones each row is a card.

## 5. Document surfaces (§5.7)

**Generated documents** (DOC-04/06/07/08, QUO-04, PI-02, PO-03): a data form on the left, the live preview on the right (`POST /documents/generate/preview`, which answers HTML — the surface fetches it as text in http mode), **Finalize** (locks), **Revise** with a reason (next version), **Versions** and **Compare** tabs. Phones switch between Data and Preview.

```tsx
const form = useForm(FIELDS, initialFrom(documentData));
// Save the draft data as the person edits (debounced), then bump previewKey so the preview refreshes.
<GeneratedDocumentSurface
  screen="DOC-04" title={t("pi")} documentId={doc.id} docNumber={doc.doc_number} version={doc.version}
  locked={!!doc.locked_at} lockedAt={doc.locked_at}
  request={{ type: "PI", sales_order_id: so.id }}
  previewKey={dataVersion}
  form={(locked) => <RecordForm fields={FIELDS} form={form} disabled={locked} />}
  actions={<Button onClick={sendForApproval}>{t("sendForApproval")}</Button>}
  onFinalized={refetch} onRevised={refetch}
/>
```

**Received documents** (DOC-05): the PDF (F0 ui `PdfViewer`) with an evidence box per field, and the fields ordered for review (needs review first, lowest confidence first). Each field says where it came from — *Read by AI · 71% confident* with the quote, or *Typed by / Confirmed by* a person — and is confirmed or corrected with a reason (`If-Match` on the field). Keys: ↑/↓ (or J/K), Enter confirms, E corrects.

```tsx
<ReceivedDocumentReview screen="DOC-05" documentId={doc.id} title={doc.original_filename} readOnly={!can("documents:write")} onAllReviewed={next} />
```

Hooks for custom layouts: `useDocumentPreview`, `useFinalizeDocument`, `useReviseDocument`, `useDocumentVersions`, `useDocumentDiff`, `useDocumentFields`, `useConfirmField`, `useCorrectField`, `useDocumentFileUrl`.

## 6. Sub-resources on any record

| Component | API | Notes |
|---|---|---|
| `HistoryList` / `HistoryDrawer` (W-06) | `GET /audit?subject_type=&subject_id=&actor_id=` | filters People / AI / System, person, field; AI changes link to the run (`/ai/runs/{id}`) |
| `FilesPanel` (W-07) | `/files`, `/file-links` | drag-drop, 25 MB, preview images/PDF, relabel, versions (`v2`), remove = unlink |
| `CommentsPanel` (W-08) | `/comments`, `/comments/{id}/revisions` | `@` mentions → `mentioned_user_ids`, ⌘Enter posts, edit history |
| `TasksPanel` | `/tasks?subject_type=&subject_id=` | add with due + owner, status, checklist, archive/restore |

All take `subject={{ type, id }}` (`SubjectType` from the contract) and `readOnly`.

## 7. Bulk edit, export, import

- `BulkEditDialog` (W-14): `fields` (select/text/date/number), `apply(row, field, value)` per row (4 at a time), shows failures with reasons; others still change.
- `ExportDialog` / `useExportWithToasts()`: `POST /exports` → toast → `GET /exports/{id}` until ready → toast with **Download**. ListPage wires it from `exportResource`.
- `ImportWizard` (IMX-02, focus layout): template (download XLSX/CSV) → upload → match columns (by name, or *Suggested by AI* with confidence; AI off → by name only) → fix invalid rows in a GridEditor (each edit is re-checked on the server) → confirm. Mount it in `app/(focus)/import/…`: `<ImportWizard kind="parties" closeHref="/parties" resultHref={() => "/parties"} />`.

## 8. System states

`ListPageSkeleton`, `RecordPageSkeleton`, `GridSkeleton`, `FormSkeleton` (match the final layout; no spinners on pages) · `ErrorPanel` (403 → `NoAccess` naming the permission, 429 → countdown, else what happened + Try again + reference id) · `RateLimitPage`, `MaintenancePage` · `Banner` · `useOptimisticMutation({ queryKey, mutationFn, apply })` — instant cache change, rollback + toast with **Try again** on failure.

## 9. PackForm (plan §7)

Registrations and tax ids render from the country pack (`useRegistrationTypes`, `useCountryPack`): the pack's labels, its hint as help, format checks (pack `pattern`, or `KNOWN_FORMATS` for IEC, GSTIN, EORI, VAT, EIN, TRN, KRA PIN, MST, CNPJ, USCC, RFC), "one per line" for multiple values, an expiry date for registrations that lapse. Identifiers are saved upper-case without spaces.

```tsx
<PackForm country={company.country} section="registrations" required={["IEC"]} initial={values} onSave={save} />
const { fields } = usePackSchema(party.country, "tax_ids");   // FieldSpec[] to mix into your own RecordForm
```

## 10. Accessibility and status text

- Status in tables and rails: `StatusText` (dot in the status colour, label in the `-ink` tone, ≥ 4.5:1 in both themes). `StatusLabel` from components/ui uses the lighter tone; prefer `StatusText` on white panels until that is aligned.
- Secondary text: `text-ink-4` or darker; `text-ink-5` only on icons and decoration.
- Forms set `noValidate`: our messages replace the browser's bubbles. Every field has a label; errors are `role="alert"` and linked with `aria-describedby`.
- The e2e spec `tests/e2e/patterns.spec.ts` runs axe on the list and record pages; copy its `axe()` helper for your module spec.

## 11. What the patterns use from F0 core and ui

`useT` (`components/patterns/i18n.ts` wraps it as `usePatternsT`), `lib/packs` + `/country-packs`, `useAiFeature`, `lib/api/core` (typed ops, mock store, errors, ETag, Idempotency-Key, cursor lists), `components/ui` (RefChip, PartyChip, Avatar, DiffView, Dialog, Sheet, DropdownMenu, PdfViewer, toast with undo). Icons, including the list/record/grid ones (`IconColumns`, `IconSort`, `IconGroup`, `IconDensity`, `IconArchive`, `IconRestore`, `IconPrint`, `IconRail`, `IconRedo`, `IconSpreadsheet`…), all come from `@/components/ui/icons`; there is no separate patterns icon set. `components/patterns/_adapters/` only adapts ui primitives to the patterns' call sites (render-prop menu and popover triggers, `Avatar` sized in px, `DiffView` with masked fields, a bare native table checkbox); new screens import from `@/components/ui` and `@/components/patterns`, never from `_adapters`.
