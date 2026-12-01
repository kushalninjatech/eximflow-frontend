import { DAY, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import type { Location } from "./api";

const at = fromNow(-200 * DAY);
const loc = (n: number, l: Omit<Location, "id" | "archived_at" | "created_at" | "updated_at" | "version">): Location => ({ id: fixtureId(44, n), archived_at: null, created_at: at, updated_at: at, version: 1, ...l });

export function locationFixtures(): Location[] {
  return [
    loc(1, { kind: "office", name: "Head office, Mumbai", address: { line1: "Unit 402, Trade Centre", line2: "Bandra Kurla Complex", city: "Mumbai", region: "Maharashtra", postal_code: "400051", country: "IN" }, tax_id_type: "GSTIN", tax_id: "27AAACM1234C1Z4", is_registered_office: true, default_port: "INNSA" }),
    loc(2, { kind: "factory", name: "Ankleshwar plant", address: { line1: "Plot 3207, GIDC Estate", city: "Ankleshwar", region: "Gujarat", postal_code: "393002", country: "IN" }, tax_id_type: null, tax_id: null, is_registered_office: false, default_port: "INMUN" }),
    loc(3, { kind: "warehouse", name: "Jebel Ali bonded store", address: { line1: "Warehouse 14, South Zone", city: "Dubai", region: "Dubai", country: "AE" }, tax_id_type: "TRN", tax_id: "100123456700003", is_registered_office: false, default_port: "AEJEA" }),
    loc(4, { kind: "warehouse", name: "Hamburg 3PL", address: { line1: "Am Ballinkai 1", city: "Hamburg", postal_code: "21129", country: "DE" }, tax_id_type: null, tax_id: null, is_registered_office: false, default_port: "DEHAM" }),
  ];
}

/** Open shipments that ship from a site (archive is refused while any do). */
export const LOCATION_USAGE: Record<string, string[]> = { [fixtureId(44, 2)]: ["EXP-0412", "EXP-0418"] };
