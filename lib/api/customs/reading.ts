"use client";

/**
 * CUS-03 the two columns of the checklist comparison:
 *  - "Our data": what the shipment's invoice and packing data say (from the shipment and its declaration draft);
 *  - "Checklist": what the broker's checklist says, read by AI (`document_reading`): in http mode the document's
 *    extracted fields (`GET /documents/{id}/fields`), in mock mode a synthetic reading.
 * With AI off the person types the checklist column; nothing here runs.
 */
import { useQuery } from "@tanstack/react-query";
import { getApiMode } from "@/lib/api/core/config";
import { callOp } from "@/lib/api/core/ops";
import { mockResponse } from "@/lib/api/core/mock";
import { shipmentFacts } from "./directory";
import type { ShipmentOption } from "./lookup";

export interface ExpectedField {
  field: string;
  label: string;
  value: string | null;
  decimal?: boolean;
  tolerance?: string;
}

export interface ReadValue {
  value: string | null;
  confidence: number | null;
  quote: string | null;
}

const PORT_CODES: Record<string, string> = { INMUN: "INMUN1", INNSA: "INNSA1", INMAA: "INMAA1", INCOK: "INCOK1" };

/** What our records say for the fields a broker's checklist carries (the generic ones every pack has). */
export function expectedFromShipment(s: ShipmentOption, labels: Record<"value" | "currency" | "port" | "consignee" | "cargo", string>): ExpectedField[] {
  return [
    { field: "currency", label: labels.currency, value: s.currency },
    { field: "value", label: labels.value, value: s.value, decimal: true, tolerance: "0.01" },
    { field: "port_code", label: labels.port, value: s.portOfLoading ? (PORT_CODES[s.portOfLoading] ?? s.portOfLoading) : null },
    { field: "consignee", label: labels.consignee, value: s.counterparty },
    { field: "cargo", label: labels.cargo, value: s.cargo },
  ];
}

/** Synthetic readings of the seeded checklists (the EXP-0412 one carries a wrong FOB value). */
function mockReading(shipmentId: string): Record<string, ReadValue> {
  const s = shipmentFacts(shipmentId);
  if (!s) return {};
  const r = (value: string | null, confidence: number, quote: string): ReadValue => ({ value, confidence, quote });
  const fob = s.ref === "EXP-0412" ? "45200.00" : s.value;
  return {
    currency: r(s.currency, 0.99, `Currency: ${s.currency}`),
    value: r(fob, s.ref === "EXP-0412" ? 0.95 : 0.97, `FOB value ${s.currency} ${fob}`),
    port_code: r(PORT_CODES[s.port_of_loading] ?? s.port_of_loading, 0.98, `Port of loading ${PORT_CODES[s.port_of_loading] ?? s.port_of_loading}`),
    consignee: r(s.counterparty, 0.86, `Consignee: ${s.counterparty}`),
    cargo: r(s.cargo, 0.74, s.cargo),
  };
}

const KEY_MAP: Record<string, string> = { fob_value: "value", invoice_value: "value", total_value: "value", currency: "currency", port_of_loading: "port_code", port_code: "port_code", consignee: "consignee", consignee_name: "consignee", goods_description: "cargo", description: "cargo" };

export async function readChecklist(documentId: string, shipmentId: string): Promise<Record<string, ReadValue>> {
  if (getApiMode() !== "http") {
    await mockResponse(null);
    return mockReading(shipmentId);
  }
  const fields = await callOp("get_document_fields", { path: { document_id: documentId } });
  const out: Record<string, ReadValue> = {};
  for (const g of fields.groups) {
    for (const f of g.fields) {
      const key = KEY_MAP[f.key];
      if (!key || out[key]) continue;
      out[key] = { value: f.value, confidence: f.confidence, quote: f.evidence[0] && "quote" in f.evidence[0] ? (String((f.evidence[0] as { quote?: unknown }).quote ?? "") || null) : null };
    }
  }
  return out;
}

export function useChecklistReading(documentId: string | null | undefined, shipmentId: string, enabled: boolean) {
  return useQuery({ queryKey: ["customs-lookup", "checklist-reading", documentId, shipmentId], queryFn: () => readChecklist(documentId as string, shipmentId), enabled: enabled && !!documentId, staleTime: 5 * 60_000 });
}
