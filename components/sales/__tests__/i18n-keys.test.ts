import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sales from "@/messages/en/sales.json";

/** Every literal `t("…")` key and every `tx(`prefix.${…}`)` prefix in the sales screens exists in messages/en/sales.json. */
const root = join(process.cwd(), "components/sales");
const files: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) {
      if (f !== "__tests__") walk(p);
    } else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(root);

const has = (key: string) => key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), sales) !== undefined;

describe("sales catalogue", () => {
  it("has every key the screens use", () => {
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) if (!has(m[1])) missing.push(`${m[1]} (${f.split("components/sales/")[1]})`);
      for (const m of src.matchAll(/\btx\(\s*`([a-zA-Z0-9_.]+)\.\$\{/g)) if (!has(m[1])) missing.push(`${m[1]}.* (${f.split("components/sales/")[1]})`);
    }
    expect(missing).toEqual([]);
  });

  it("names every status, source, payment method and Incoterm cost code the data layer can return", () => {
    for (const s of ["new", "analysing", "quoted", "won", "lost", "cancelled", "draft", "sent", "accepted", "rejected", "expired", "superseded", "pi_issued", "confirmed", "partially_shipped", "shipped", "closed"]) expect(has(`status.${s}`)).toBe(true);
    for (const s of ["email", "whatsapp", "phone", "portal", "manual"]) expect(has(`source.${s}`)).toBe(true);
    for (const m of ["advance", "lc_sight", "lc_usance", "cad", "dp", "da", "open_account", "mixed"]) expect(has(`paymentMethod.${m}`)).toBe(true);
    for (const c of ["goods", "packing", "main_freight", "insurance", "duties_taxes", "other"]) expect(has(`costing.codes.${c}`)).toBe(true);
  });
});
