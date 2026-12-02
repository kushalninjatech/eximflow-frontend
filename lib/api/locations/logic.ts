/** Branches and locations (SET-05): site kinds, India's GSTIN-per-state check, registered-office rule. */
import { checkRegistrationNumber } from "@/lib/api/registrations/logic";
import type { Location, LocationInput, LocationKind } from "./api";
import { tSetup } from "@/lib/api/setup/copy";

export const KIND_LABELS: Record<LocationKind, string> = { office: "Office", factory: "Factory", warehouse: "Warehouse", branch: "Branch" };

/** GST state codes for the states the demo uses (the code is the GSTIN's first two digits). */
export const GST_STATE_CODES: Record<string, string> = {
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "19": "West Bengal",
  "24": "Gujarat",
  "27": "Maharashtra",
  "29": "Karnataka",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "36": "Telangana",
};

/** Does a GSTIN's state code match the site's state? Null when not applicable or matching. */
export function gstinStateMismatch(gstin: string | null | undefined, region: string | null | undefined): string | null {
  if (!gstin || !region) return null;
  const state = GST_STATE_CODES[gstin.slice(0, 2)];
  if (!state) return null;
  return state.toLowerCase() === region.trim().toLowerCase() ? null : tSetup("logic.locations.gstin_state", { state, region });
}

export function validateLocationForm(v: Partial<LocationInput>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.name?.trim()) e.name = tSetup("logic.locations.name");
  if (!v.address?.line1?.trim()) e["address.line1"] = tSetup("logic.common.street");
  if (!v.address?.city?.trim()) e["address.city"] = tSetup("logic.common.city");
  if (!/^[A-Z]{2}$/.test(v.address?.country ?? "")) e["address.country"] = tSetup("logic.common.country");
  if (v.tax_id && v.tax_id_type && v.address?.country) {
    const r = checkRegistrationNumber(v.address.country, v.tax_id_type, v.tax_id);
    if (!r.ok) e.tax_id = r.message;
    else if (v.tax_id_type === "GSTIN") {
      const m = gstinStateMismatch(r.value, v.address.region);
      if (m) e.tax_id = m;
    }
  }
  if (v.default_port && !/^[A-Z]{2}[A-Z2-9]{3}$/.test(v.default_port)) e.default_port = tSetup("logic.common.unlocode");
  return e;
}

/** Only one registered office: choosing one clears the others. */
export function withRegisteredOffice(list: readonly Location[], id: string): Location[] {
  return list.map((l) => ({ ...l, is_registered_office: l.id === id }));
}
