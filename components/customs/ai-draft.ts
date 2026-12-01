/**
 * "Draft with AI" for declarations (plan §6.3) in mock mode: the values a person would copy from the broker's
 * approved checklist or filed copy, each with its evidence on that document. The http adapter calls
 * `POST /ai/drafts` (lib/api/ai-drafts). Synthetic data only.
 */
import { registerDraftFixture } from "@/lib/api/ai-drafts";
import { documentsFor, shipmentFacts } from "@/lib/api/customs/directory";
import { baseValueOf } from "@/lib/api/customs";

const PORT_CODES: Record<string, string> = { INMUN: "INMUN1", INNSA: "INNSA1", INMAA: "INMAA1", INCOK: "INCOK1" };
const RATES: Record<string, string> = { "USD>INR": "84.25", "EUR>INR": "89.40", "JPY>INR": "0.5612", "AUD>INR": "55.10", "USD>EUR": "0.9230" };

registerDraftFixture("customs_declaration", (req) => {
  const shipmentId = req.subject?.id ?? "";
  const s = shipmentFacts(shipmentId);
  const cur = (req.current ?? {}) as Record<string, string | undefined>;
  const base = cur.base_currency ?? "INR";
  const country = cur.country ?? "IN";
  const docs = documentsFor(shipmentId);
  const source = docs.find((d) => d.document_type_code === "CUSTOMS_CHECKLIST") ?? docs.find((d) => d.document_type_code === "CI");
  const ev = (quote: string, bbox: [number, number, number, number]) => [{ document_id: source?.id ?? "doc_unknown", page: 1, bbox, quote, source_label: source?.file_name ?? "Broker's checklist" }];
  const currency = s?.currency ?? cur.currency ?? base;
  const value = s?.value ?? cur.value ?? "";
  const rate = currency === base ? "1" : (RATES[`${currency}>${base}`] ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const fields = [
    { path: "number", label: "Declaration number", value: country === "IN" ? "7419283" : country === "US" ? "X20261202004471" : "26DE402819374015E3", confidence: 0.96, evidence: ev("No. 7419283", [0.62, 0.08, 0.9, 0.12]), reasoning: "Printed in the header of the broker's checklist." },
    { path: "declaration_date", label: "Date", value: today, confidence: 0.91, evidence: ev(`Date ${today}`, [0.62, 0.13, 0.9, 0.16]) },
    ...(s && PORT_CODES[s.port_of_loading] ? [{ path: "customs_office", label: "Port code", value: PORT_CODES[s.port_of_loading], confidence: 0.98, evidence: ev(`Port of loading ${PORT_CODES[s.port_of_loading]}`, [0.08, 0.2, 0.4, 0.23] as [number, number, number, number]) }] : []),
    { path: "currency", label: "Currency", value: currency, confidence: 0.99, evidence: ev(`Invoice currency ${currency}`, [0.08, 0.32, 0.35, 0.35]) },
    ...(value ? [{ path: "value", label: "Value", value, confidence: 0.94, evidence: ev(`FOB ${currency} ${value}`, [0.5, 0.32, 0.9, 0.35]) }] : []),
    ...(rate ? [{ path: "exchange_rate", label: "Exchange rate", value: rate, confidence: rate === "1" ? 0.99 : 0.83, evidence: ev(`Exchange rate ${rate}`, [0.5, 0.36, 0.9, 0.39]), reasoning: rate === "1" ? undefined : "The customs notified rate on the checklist; check it against the filed copy." }] : []),
    ...(value && rate && rate !== "1" ? [{ path: "base_value", label: `Value in ${base}`, value: baseValueOf(value, rate, base), confidence: 0.9, evidence: ev(`FOB (${base}) ${baseValueOf(value, rate, base)}`, [0.5, 0.4, 0.9, 0.43]) }] : []),
    ...(country === "IN" ? [{ path: "data.igst_status", label: "IGST status", value: "lut", display: "Under LUT", confidence: 0.88, evidence: ev("Export under LUT", [0.08, 0.5, 0.45, 0.53]) }] : []),
    ...(country === "IN" ? [{ path: "data.lut_arn", label: "LUT ARN", value: "AD270326004812K", confidence: 0.72, evidence: ev("LUT ARN AD270326004812K", [0.08, 0.54, 0.6, 0.57]), reasoning: "Partly smudged on the scan. Check this." }] : []),
  ];
  return { fields, missing: [] };
});
