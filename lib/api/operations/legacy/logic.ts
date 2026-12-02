import type { ShipmentRow } from "./types";

/** In-page search over the Operations shipments: ref, customer, cargo and ports. */
export function searchRows(rows: ShipmentRow[], query: string): ShipmentRow[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = [r.ref, r.customer, r.cargo, r.cargo_tag, r.pol, r.pod].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
