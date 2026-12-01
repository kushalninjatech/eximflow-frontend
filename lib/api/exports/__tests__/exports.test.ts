import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { allowedFilters, defaultColumns, exportFileName, exportsMock as m, formatBytes, isDownloadable, statusTone } from "@/lib/api/exports";

beforeEach(() => resetSetupMocks());
afterEach(() => vi.useRealTimers());

describe("exports", () => {
  it("helpers", async () => {
    const [parties] = await m.resources();
    expect(defaultColumns(parties)).toEqual(["legal_name", "display_name", "roles", "country", "default_currency", "payment_terms_days", "is_active"]);
    expect(defaultColumns(parties, ["country", "nope", "website"])).toEqual(["country", "website"]);
    expect(allowedFilters(parties, { q: "gmbh", status: ["x"], country: "" })).toEqual({ q: "gmbh" });
    expect(formatBytes(24_310)).toBe("24 KB");
    expect(formatBytes(2_500_000)).toBe("2.4 MB");
    expect(exportFileName("sales_orders", "xlsx", new Date("2026-12-02T10:00:00Z"))).toBe("sales-orders-2026-12-02.xlsx");
    expect(statusTone("failed")).toBe("block");
  });
  it("runs a job to a download link", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-02T10:00:00Z"), toFake: ["Date"] });
    const job = await m.create({ resource: "parties", format: "xlsx", filters: { country: "DE" } });
    expect(job.status).toBe("queued");
    vi.setSystemTime(Date.parse("2026-12-02T10:00:02Z"));
    expect((await m.get(job.id)).status).toBe("running");
    vi.setSystemTime(Date.parse("2026-12-02T10:00:05Z"));
    const ready = await m.get(job.id);
    expect(ready).toMatchObject({ status: "ready", row_count: 72, file_name: "parties-2026-12-02.xlsx" });
    expect(isDownloadable(ready)).toBe(true);
    expect((await m.list()).items[0].id).toBe(job.id);
  });
  it("checks columns, filters and the resource's permission", async () => {
    expect((await fails(m.create({ resource: "parties", columns: ["salary"] }))).status).toBe(422);
    expect((await fails(m.create({ resource: "products", filters: { customer_id: "x" } }))).status).toBe(422);
    setMockActor({ role: "sales" });
    expect((await fails(m.create({ resource: "invoices" }))).status).toBe(403);
  });
});
