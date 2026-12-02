/**
 * Mock adapter for price lists with the backend's rules (price_list_service.py): drafts on create, activating an
 * empty list 409, currency fixed once there are lines 409, validity order 422, buyers must be live parties,
 * whole-grid saves validated as a whole (product, packing, unit, duplicate), bulk changes with preview / apply
 * (If-Match required to apply), clone with an exchange rate, archive and restore (owners/admins), and the
 * ranked lookup. Packings used by live lists can't be archived (registered with the products mock).
 */
import { mockResponse } from "@/lib/api/core/mock";
import { cmp, toFixed, toPlain, tryDec } from "@/lib/api/products/decimal";
import { checkVersion, conflict, fieldError, matchesQuery, newId, notFound, nowIso, pageOf, requirePermission, todayIso, unprocessable } from "@/lib/api/products/mock-kit";
import { mockConverter, mockPacking, mockProduct, registerPackingUsers } from "@/lib/api/products/mock";
import { partyById, partyHasRole } from "@/lib/api/products/parties";
import { checkClone, convertPrice, evaluateLookup, previewBulkUpdate, type Candidate, type LineFacts, type ListFacts } from "./logic";
import { PL, priceListFixtures, type StoredLine, type StoredList } from "./fixtures";
import type { PriceListsApi } from "./api";
import type { PriceCandidateRead, PriceListDetail, PriceListLineRead, PriceListRead, PriceMatchRead } from "./types";

let lists: StoredList[] = priceListFixtures();
let refSeq = 100;

export function resetPriceListsMock(): void {
  lists = priceListFixtures();
  refSeq = 100;
}

/** Live (not archived) lists, for other mocks and the lookup. */
export function mockPriceLists(): StoredList[] {
  return structuredClone(lists);
}

registerPackingUsers((packingId) => {
  const refs = lists.filter((l) => !l.archived_at && l.lines.some((x) => x.packing_id === packingId)).map((l) => l.ref);
  return refs.length ? { subject_type: "price_list", label: "Price lists", count: refs.length, refs } : null;
});

const STATUS_LABEL = { draft: "Draft", active: "Active", inactive: "Inactive" } as const;

const CANDIDATE_LABEL: Record<PriceCandidateRead["outcome"], string> = {
  matched: "Used for this price",
  outranked: "Applies, but a more specific or more recent list wins",
  not_active: "List isn't active",
  not_valid_on_date: "List isn't valid on this date",
  buyer_not_covered: "List is for other buyers or countries",
  currency_mismatch: "List is in another currency",
  incoterm_mismatch: "List is on another Incoterm",
  packing_mismatch: "Line is for another packing",
  unit_not_convertible: "Line's unit doesn't convert to the asked unit",
  below_moq: "Quantity is below the line's minimum order",
};

const SCOPE_LABEL = { buyer: "buyer's own list", country: "list for the buyer's country", general: "general list" } as const;

function buyersOf(l: StoredList) {
  return l.buyer_ids.map((id) => {
    const p = partyById(id);
    return { id, name: p?.name ?? "Unknown party", country: p?.country ?? null };
  });
}

function read(l: StoredList): PriceListRead {
  return {
    id: l.id,
    ref: l.ref,
    name: l.name,
    status: l.status,
    status_label: STATUS_LABEL[l.status],
    currency: l.currency,
    incoterm: l.incoterm,
    incoterm_place: l.incoterm_place,
    valid_from: l.valid_from,
    valid_to: l.valid_to,
    buyers: buyersOf(l),
    countries: [...l.countries].sort(),
    notes: l.notes,
    cloned_from_id: l.cloned_from_id,
    line_count: l.lines.length,
    version: l.version,
    created_at: l.created_at,
    updated_at: l.updated_at,
    archived_at: l.archived_at,
  };
}

function lineRead(x: StoredLine): PriceListLineRead {
  const p = mockProduct(x.product_id);
  const k = x.packing_id ? mockPacking(x.packing_id) : undefined;
  return {
    id: x.id,
    product_id: x.product_id,
    sku: p?.sku ?? "",
    product_name: p?.name ?? "",
    product_archived: !!p?.archived_at,
    packing_id: x.packing_id,
    packing_name: k?.name ?? null,
    unit: x.unit,
    moq: x.moq,
    unit_price: x.unit_price,
    breaks: [...x.breaks],
    position: x.position,
    notes: x.notes,
  };
}

function detail(l: StoredList): PriceListDetail {
  return { ...read(l), lines: [...l.lines].sort((a, b) => a.position - b.position).map(lineRead) };
}

function requireList(id: string): StoredList {
  const l = lists.find((x) => x.id === id);
  if (!l) throw notFound("Price list");
  return l;
}

function requireWritable(id: string): StoredList {
  requirePermission("master:write");
  const l = requireList(id);
  if (l.archived_at) throw conflict("subject_archived", "This price list is archived. Restore it to change it.");
  return l;
}

function save(next: StoredList): StoredList {
  lists = lists.map((x) => (x.id === next.id ? next : x));
  return next;
}

function checkBuyers(ids: readonly string[] | null | undefined) {
  const unknown = (ids ?? []).filter((id) => !partyHasRole(partyById(id), "buyer"));
  if (unknown.length) throw unprocessable("buyer_unknown", "Some buyers aren't parties in this workspace.", { buyer_ids: unknown });
}

function checkValidity(from: string | null | undefined, to: string | null | undefined) {
  if (from && to && from > to) throw unprocessable("validity_order", "The list can't end before it starts.");
}

function num(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const d = tryDec(v as string);
  return d ? toPlain(d) : null;
}

function builtLines(lines: NonNullable<Parameters<PriceListsApi["saveLines"]>[1]>["lines"]): StoredLine[] {
  const unknown = [...new Set(lines.map((l) => l.product_id).filter((id) => !mockProduct(id)))];
  if (unknown.length) throw unprocessable("product_unknown", "Some products aren't in this workspace.", { product_ids: unknown });
  const archived = [...new Set(lines.map((l) => l.product_id).filter((id) => mockProduct(id)?.archived_at))];
  if (archived.length) throw unprocessable("product_archived", "Some products are archived. Restore them or remove their lines.", { product_ids: archived });
  const badPackings = lines.filter((l) => l.packing_id && (() => { const k = mockPacking(l.packing_id!); return !k || k.product_id !== l.product_id || !!k.archived_at; })()).map((l) => l.packing_id!);
  if (badPackings.length) throw unprocessable("packing_unknown", "Some packings don't belong to their line's product.", { packing_ids: badPackings });
  const seen = new Set<string>();
  return lines.map((l, position) => {
    const product = mockProduct(l.product_id)!;
    const unit = l.unit || product.unit;
    if (!mockConverter(product.id)!.convertible(unit)) {
      throw unprocessable("unit_not_convertible", `${unit} doesn't convert to ${product.sku}'s unit ${product.unit}.`, { position });
    }
    const key = `${l.product_id}|${l.packing_id ?? ""}|${unit}`;
    if (seen.has(key)) throw unprocessable("line_duplicate", "Two lines have the same product, packing and unit.", { position });
    seen.add(key);
    const price = num(l.unit_price);
    if (price === null || price.startsWith("-")) throw fieldError(["lines", position, "unit_price"], "price_invalid", "price_invalid");
    const breaks = (l.breaks ?? []).map((b, i) => {
      const q = num(b.min_quantity);
      const p = num(b.unit_price);
      if (!q || q.startsWith("-") || q === "0") throw fieldError(["lines", position, "breaks", i, "min_quantity"], "break_quantity_positive", "break_quantity_positive");
      if (p === null || p.startsWith("-")) throw fieldError(["lines", position, "breaks", i, "unit_price"], "price_invalid", "price_invalid");
      return { min_quantity: q, unit_price: toFixed(tryDec(p)!, 4) };
    });
    breaks.sort((a, b) => cmp(a.min_quantity, b.min_quantity));
    return { id: newId(PL.line), product_id: l.product_id, packing_id: l.packing_id ?? null, unit, moq: num(l.moq), unit_price: toFixed(tryDec(price)!, 4), breaks, position, notes: l.notes ?? null };
  });
}

function facts(l: StoredList): ListFacts {
  return { id: l.id, ref: l.ref, name: l.name, status: l.status, currency: l.currency, incoterm: l.incoterm, incoterm_place: l.incoterm_place, valid_from: l.valid_from, valid_to: l.valid_to, buyer_ids: l.buyer_ids, countries: l.countries, created_at: l.created_at };
}

function sourceRef(c: Candidate): string {
  let text = `${c.list.ref} ${c.list.name}`;
  if (c.break_min_quantity) text += `, from ${toPlain(c.break_min_quantity)} ${c.line.unit}`;
  return text.slice(0, 120);
}

function matchRead(c: Candidate): PriceMatchRead {
  return {
    price_list_id: c.list.id,
    price_list_ref: c.list.ref,
    price_list_name: c.list.name,
    scope: c.scope!,
    currency: c.list.currency,
    incoterm: c.list.incoterm,
    incoterm_place: c.list.incoterm_place,
    valid_from: c.list.valid_from,
    valid_to: c.list.valid_to,
    line_id: c.line.id,
    packing_id: c.line.packing_id,
    unit: c.line.unit,
    moq: c.line.moq,
    unit_price: c.unit_price!,
    break_min_quantity: c.break_min_quantity,
    quantity_in_line_unit: c.quantity_in_line_unit,
    unit_price_per_asked_unit: c.unit_price_per_asked_unit,
    source_ref: sourceRef(c),
  };
}

function explain(c: Candidate | null): string {
  if (!c || !c.unit_price || !c.scope) return "No active price list prices this product for this buyer, date and quantity.";
  const validity = !c.list.valid_from && !c.list.valid_to ? "open-ended" : `${c.list.valid_from ?? "…"} to ${c.list.valid_to ?? "…"}`;
  const brk = c.break_min_quantity ? ` from ${toPlain(c.break_min_quantity)} ${c.line.unit}` : "";
  return `${c.list.ref} ${c.list.name} (${SCOPE_LABEL[c.scope]}, ${c.list.currency}${c.list.incoterm ? ` ${c.list.incoterm}` : ""}, valid ${validity}): ${toPlain(c.unit_price)} per ${c.line.unit}${brk}.`;
}

export const mockPriceListsApi: PriceListsApi = {
  async list(q = {}) {
    requirePermission("master:read");
    if (q.include_archived) requirePermission("records:archived");
    const rows = lists
      .filter((l) => q.include_archived || !l.archived_at)
      .filter((l) => !q.status || l.status === q.status)
      .filter((l) => !q.currency || l.currency === q.currency)
      .filter((l) => !q.buyer || l.buyer_ids.includes(q.buyer))
      .filter((l) => !q.product || l.lines.some((x) => x.product_id === q.product))
      .filter((l) => matchesQuery(q.q, l.name, l.ref))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return mockResponse(pageOf(rows.map(read), q.cursor, q.limit));
  },

  async get(id) {
    requirePermission("master:read");
    return mockResponse(detail(requireList(id)));
  },

  async create(body) {
    requirePermission("master:write");
    if (!body.name?.trim()) throw fieldError("name", "name_required", "name_required");
    if (!/^[A-Z]{3}$/.test(body.currency)) throw fieldError("currency", "currency_invalid", "currency_invalid");
    checkValidity(body.valid_from, body.valid_to);
    checkBuyers(body.buyer_ids);
    refSeq += 1;
    const now = nowIso();
    const l: StoredList = {
      id: newId(PL.list),
      ref: `PL-26-${String(refSeq).padStart(4, "0")}`,
      name: body.name.trim(),
      status: "draft",
      currency: body.currency,
      incoterm: body.incoterm ?? null,
      incoterm_place: body.incoterm_place ?? null,
      valid_from: body.valid_from ?? null,
      valid_to: body.valid_to ?? null,
      buyer_ids: [...new Set(body.buyer_ids ?? [])],
      countries: [...new Set((body.countries ?? []).map((c) => c.toUpperCase()))].sort(),
      notes: body.notes ?? null,
      cloned_from_id: null,
      version: 1,
      created_at: now,
      updated_at: now,
      archived_at: null,
      lines: [],
    };
    lists = [l, ...lists];
    return mockResponse(detail(l));
  },

  async update(id, body, version) {
    const l = requireWritable(id);
    checkVersion(l.version, version);
    if (body.currency && body.currency !== l.currency && l.lines.length) {
      throw conflict("currency_has_lines", `This list has prices in ${l.currency}. Clone it into the new currency instead.`);
    }
    if (body.status === "active" && !l.lines.length) throw conflict("price_list_empty", "Add at least one line before activating this price list.");
    if (body.name !== undefined && body.name !== null && !body.name.trim()) throw fieldError("name", "name_required", "name_required");
    const from = body.valid_from !== undefined ? body.valid_from : l.valid_from;
    const to = body.valid_to !== undefined ? body.valid_to : l.valid_to;
    checkValidity(from, to);
    if (body.buyer_ids !== undefined) checkBuyers(body.buyer_ids);
    const next: StoredList = {
      ...l,
      name: body.name?.trim() ?? l.name,
      currency: body.currency ?? l.currency,
      incoterm: body.incoterm !== undefined ? body.incoterm : l.incoterm,
      incoterm_place: body.incoterm_place !== undefined ? body.incoterm_place : l.incoterm_place,
      valid_from: from ?? null,
      valid_to: to ?? null,
      notes: body.notes !== undefined ? body.notes : l.notes,
      status: body.status ?? l.status,
      buyer_ids: body.buyer_ids !== undefined ? [...new Set(body.buyer_ids ?? [])] : l.buyer_ids,
      countries: body.countries !== undefined ? [...new Set((body.countries ?? []).map((c) => c.toUpperCase()))].sort() : l.countries,
      version: l.version + 1,
      updated_at: nowIso(),
    };
    return mockResponse(detail(save(next)));
  },

  async saveLines(id, body, version) {
    const l = requireWritable(id);
    checkVersion(l.version, version);
    const built = builtLines(body.lines);
    return mockResponse(detail(save({ ...l, lines: built, version: l.version + 1, updated_at: nowIso() })));
  },

  async bulkUpdate(id, body, version) {
    const l = requireWritable(id);
    if (!body.preview) checkVersion(l.version, version);
    const preview = previewBulkUpdate(
      l.lines.map((x) => ({ id: x.id, product_id: x.product_id, sku: mockProduct(x.product_id)?.sku ?? "", category: mockProduct(x.product_id)?.category ?? null, unit_price: x.unit_price, breaks: x.breaks })),
      body,
    );
    if (!preview.ok) {
      const { code, params } = preview.issue;
      if (code === "nothing_matched") throw unprocessable(code, "No lines match this filter.");
      if (code === "price_negative") throw unprocessable(code, `The change would make ${params?.count} price(s) negative.`);
      throw fieldError(preview.issue.field ?? "value", code, code);
    }
    let current = l;
    if (!body.preview) {
      const byLine = new Map<string, Map<string | null, string>>();
      for (const c of preview.changes) {
        if (!byLine.has(c.line_id)) byLine.set(c.line_id, new Map());
        byLine.get(c.line_id)!.set(c.break_min_quantity, c.new_price);
      }
      const lines = l.lines.map((x) => {
        const m = byLine.get(x.id);
        if (!m) return x;
        return { ...x, unit_price: m.get(null) ?? x.unit_price, breaks: x.breaks.map((b) => ({ ...b, unit_price: m.get(b.min_quantity) ?? b.unit_price })) };
      });
      current = save({ ...l, lines, version: l.version + 1, updated_at: nowIso() });
    }
    return mockResponse({ applied: !body.preview, changes: preview.changes, price_list: read(current) });
  },

  async clone(id, body) {
    requirePermission("master:write");
    const src = requireList(id);
    const issues = checkClone(src.currency, { ...body, exchange_rate: body.exchange_rate as string | null });
    if (issues.length) {
      const i = issues[0];
      if (i.code === "rate_required") throw unprocessable(i.code, `Give the exchange rate from ${src.currency} to ${body.currency} to convert the prices.`);
      if (i.code === "rate_not_needed") throw unprocessable(i.code, "The currency doesn't change; leave out the exchange rate.");
      if (i.code === "validity_order") throw unprocessable(i.code, "The list can't end before it starts.");
      throw fieldError(i.field ?? "name", i.code, i.code);
    }
    const rate = body.exchange_rate === undefined || body.exchange_rate === null ? null : String(body.exchange_rate);
    const price = (p: string) => (rate ? toFixed(convertPrice(p, rate, body.rounding?.step as string | null | undefined, body.rounding?.mode)) : p);
    refSeq += 1;
    const now = nowIso();
    const live = src.lines.filter((x) => !mockProduct(x.product_id)?.archived_at && (!x.packing_id || !mockPacking(x.packing_id)?.archived_at));
    const l: StoredList = {
      ...structuredClone(src),
      id: newId(PL.list),
      ref: `PL-26-${String(refSeq).padStart(4, "0")}`,
      name: body.name.trim(),
      status: "draft",
      currency: body.currency || src.currency,
      valid_from: "valid_from" in body ? (body.valid_from ?? null) : src.valid_from,
      valid_to: "valid_to" in body ? (body.valid_to ?? null) : src.valid_to,
      buyer_ids: body.copy_buyers === false ? [] : [...src.buyer_ids],
      countries: body.copy_buyers === false ? [] : [...src.countries],
      cloned_from_id: src.id,
      version: 1,
      created_at: now,
      updated_at: now,
      archived_at: null,
      lines: live.map((x, position) => ({ ...x, id: newId(PL.line), position, unit_price: price(x.unit_price), breaks: x.breaks.map((b) => ({ ...b, unit_price: price(b.unit_price) })) })),
    };
    lists = [l, ...lists];
    return mockResponse(detail(l));
  },

  async archive(id, version) {
    requirePermission("master:write");
    const l = requireList(id);
    if (l.archived_at) throw conflict("subject_archived", "This price list is archived already.");
    checkVersion(l.version, version);
    save({ ...l, archived_at: nowIso(), version: l.version + 1, updated_at: nowIso() });
    await mockResponse(null);
  },

  async restore(id) {
    requirePermission("records:archived");
    const l = requireList(id);
    if (!l.archived_at) throw unprocessable("not_archived", "This record isn't archived.");
    return mockResponse(detail(save({ ...l, archived_at: null, version: l.version + 1, updated_at: nowIso() })));
  },

  async lookup(q) {
    requirePermission("master:read");
    const product = mockProduct(q.product);
    if (!product) throw notFound("Product");
    if (product.archived_at) throw conflict("subject_archived", "This product is archived. Restore it to price it.");
    const buyer = q.buyer ? partyById(q.buyer) : undefined;
    if (q.buyer && !buyer) throw notFound("Party");
    const unit = q.unit || product.unit;
    const on = q.date || todayIso();
    const quantity = q.qty === undefined || q.qty === null || q.qty === "" ? null : String(q.qty);
    const live = lists.filter((l) => !l.archived_at);
    const lineFacts: LineFacts[] = live.flatMap((l) => l.lines.filter((x) => x.product_id === product.id).map((x) => ({ id: x.id, price_list_id: l.id, packing_id: x.packing_id, unit: x.unit, moq: x.moq, unit_price: x.unit_price, breaks: x.breaks })));
    const converter = mockConverter(product.id)!;
    const result = evaluateLookup(
      { on, unit, quantity, buyer_id: buyer?.id ?? null, buyer_country: buyer?.country ?? null, packing_id: q.packing ?? null, currency: q.currency ?? null, incoterm: q.incoterm ?? null },
      live.map(facts),
      lineFacts,
      (n, from, to) => converter.convert(n, from, to),
    );
    return mockResponse({
      product_id: product.id,
      buyer_id: q.buyer ?? null,
      date: on,
      quantity,
      unit,
      currency: q.currency ?? null,
      incoterm: q.incoterm ?? null,
      packing_id: q.packing ?? null,
      found: !!result.match,
      match: result.match ? matchRead(result.match) : null,
      explanation: explain(result.match),
      candidates: result.candidates.map((c) => ({
        price_list_id: c.list.id,
        price_list_ref: c.list.ref,
        price_list_name: c.list.name,
        line_id: c.line.id,
        scope: c.scope,
        outcome: c.outcome,
        outcome_label: CANDIDATE_LABEL[c.outcome],
        unit: c.line.unit,
        unit_price: c.outcome === "matched" || c.outcome === "outranked" ? c.unit_price : null,
      })),
    });
  },
};
