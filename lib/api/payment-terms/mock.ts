import { defineMockOp } from "@/lib/api/core/ops";
import { act, actorCan, audit, checkIfMatch, checkIncludeArchived, hasDependents, invalidField, mockTable, mockUuid, nowIso, onMockReset, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { PaymentTermsApi } from "./api";
import { paymentTermFixtures, TERM_USAGE } from "./fixtures";
import { advancePercent, componentsProblem, creditDays, describeTerm, TERM_MESSAGES, type PaymentTerm, type TermComponent } from "./logic";

export const paymentTermsTable = mockTable(paymentTermFixtures, "Payment term");
let usage = { ...TERM_USAGE };
onMockReset(() => {
  usage = { ...TERM_USAGE };
});

function requireWrite() {
  if (!actorCan("settings:manage") && !actorCan("finance:write")) requirePermission("settings:manage");
}

function checkComponents(components: TermComponent[]) {
  const p = componentsProblem(components);
  if (p) throw invalidField("components", TERM_MESSAGES[p], p);
}

function checkName(name: string, exclude: string | null) {
  if (paymentTermsTable.all().some((t) => !t.archived_at && t.id !== exclude && t.name.trim().toLowerCase() === name.trim().toLowerCase())) {
    throw problem(409, `A payment term called ${name.trim()} already exists.`, { code: "name_taken" });
  }
}

function derived(components: TermComponent[], description?: string | null) {
  return {
    components: components.map((c) => ({ kind: c.kind, percent: String(c.percent), days: c.days ?? null, trigger: c.trigger ?? null, label: c.label?.trim() || null })),
    description: description?.trim() || describeTerm(components),
    advance_percent: advancePercent(components),
    credit_days: creditDays(components),
  };
}

export const paymentTermsMock: PaymentTermsApi = {
  async list(query = {}) {
    checkIncludeArchived(query.include_archived);
    const q = query.q?.trim().toLowerCase();
    const rows = paymentTermsTable
      .all()
      .filter((t) => query.include_archived || !t.archived_at)
      .filter((t) => !q || `${t.name} ${t.description}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    return respond(pageOf(rows, query.cursor, query.limit));
  },
  get: async (id) => respond(paymentTermsTable.find(id)),
  create: (body) =>
    act(() => {
      requireWrite();
      if (!body.name?.trim()) throw invalidField("name", "Give the payment term a name.");
      checkComponents(body.components);
      checkName(body.name, null);
      const now = nowIso();
      const row: PaymentTerm = { id: mockUuid(), name: body.name.trim(), ...derived(body.components, body.description), archived_at: null, created_at: now, updated_at: now, version: 1 };
      paymentTermsTable.insert(row);
      audit({ subject_type: "payment_term", subject_id: row.id, action: "create", summary: `Added payment term ${row.name}` });
      return row;
    }),
  update: (id, body, ifMatch) =>
    act(() => {
      requireWrite();
      const t = paymentTermsTable.find(id);
      checkIfMatch(t.version, ifMatch);
      if (t.archived_at) throw problem(409, "This record is archived. Restore it first.", { code: "subject_archived" });
      if (body.name) checkName(body.name, id);
      const components = (body.components ?? t.components) as TermComponent[];
      if (body.components) checkComponents(body.components);
      const next: PaymentTerm = { ...t, name: body.name?.trim() ?? t.name, ...derived(components, body.description === undefined ? (body.components ? null : t.description) : body.description), version: t.version + 1, updated_at: nowIso() };
      paymentTermsTable.put(next);
      audit({ subject_type: "payment_term", subject_id: id, action: "update", summary: `Updated payment term ${next.name}` });
      return next;
    }),
  archive: (id, ifMatch) =>
    act(() => {
      requireWrite();
      const t = paymentTermsTable.find(id);
      checkIfMatch(t.version, ifMatch);
      const using = usage[id] ?? 0;
      if (using) throw hasDependents(`${using} parties use this payment term as their default. Change them first.`, [{ subject_type: "party", label: "Parties with this default term", count: using, refs: [] }]);
      paymentTermsTable.put({ ...t, archived_at: nowIso(), version: t.version + 1 });
      audit({ subject_type: "payment_term", subject_id: id, action: "delete", summary: `Archived payment term ${t.name}` });
    }),
};

export function registerPaymentTermsMockOps(): void {
  defineMockOp("list_payment_terms", ({ query }) => paymentTermsMock.list(query));
  defineMockOp("get_payment_term", ({ path }) => paymentTermsMock.get(path!.payment_term_id));
  defineMockOp("create_payment_term", ({ body }) => paymentTermsMock.create(body!));
  defineMockOp("update_payment_term", ({ path, body, ifMatch }) => paymentTermsMock.update(path!.payment_term_id, body!, ifMatch ?? ""));
  defineMockOp("archive_payment_term", async ({ path, ifMatch }) => {
    await paymentTermsMock.archive(path!.payment_term_id, ifMatch ?? "");
    return undefined as never;
  });
}
registerPaymentTermsMockOps();
