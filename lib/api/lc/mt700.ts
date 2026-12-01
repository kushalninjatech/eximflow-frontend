/**
 * SWIFT MT700 (issue of a documentary credit) and MT707 (amendment) → typed LC terms. A port of the backend's
 * `app/rules/lc/mt700.py` (ADR 0034), used two ways:
 * - LC-02 "Paste MT700 to pre-fill": the dialog previews what will be read (fields, clauses, warnings) before the
 *   create call, and flags soft clauses as the person pastes.
 * - The mock adapter: `POST /letters-of-credit {mt700}` and `POST …/amendments {mt707}` parse like the server.
 *
 * Amounts stay decimal strings ("125000,50" → "125000.50"); dates are YYYY-MM-DD.
 */
import type { LCConditionKind, ShipmentTerm } from "./types";

export const UCP_DEFAULT_PRESENTATION_DAYS = 21; // UCP 600 Art. 14(c)
const MAX_TEXT = 100_000;

export class MT700ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MT700ParseError";
  }
}

export interface DocumentClause {
  position: number;
  document_type_code: string;
  originals: number | null;
  copies: number | null;
  full_set: boolean;
  issuer: string | null;
  required_fields: Record<string, string | boolean | number>;
  is_risky: boolean;
  raw_clause: string;
}

export interface ConditionClause {
  position: number;
  applies_to: string[];
  kind: LCConditionKind;
  params: Record<string, string | boolean | number>;
  is_risky: boolean;
  raw_clause: string;
}

/** An MT700 read into the LC's fields (names as in `LCCreate`). Tag numbers in comments. */
export interface ParsedLC {
  lc_number: string; // 20
  sequence: string | null; // 27
  form: string | null; // 40A
  issue_date: string | null; // 31C
  applicable_rules: string | null; // 40E
  expiry_date: string; // 31D
  expiry_place: string | null; // 31D
  issuing_bank: string | null; // 51a / 52a
  applicant: string | null; // 50
  beneficiary: string | null; // 59
  currency: string; // 32B
  amount: string; // 32B
  tolerance_plus_pct: string; // 39A
  tolerance_minus_pct: string; // 39A
  additional_amounts: string | null; // 39C
  available_with_by: string | null; // 41a
  draft_terms: string | null; // 42C
  drawee: string | null; // 42a
  mixed_payment: string | null; // 42M
  deferred_payment: string | null; // 42P
  partial_shipments: ShipmentTerm | null; // 43P
  partial_shipments_text: string | null;
  transhipment: ShipmentTerm | null; // 43T
  transhipment_text: string | null;
  place_of_receipt: string | null; // 44A
  port_of_loading: string | null; // 44E
  port_of_discharge: string | null; // 44F
  final_destination: string | null; // 44B
  latest_shipment_date: string | null; // 44C
  shipment_period: string | null; // 44D
  goods_description: string | null; // 45A
  documents_required_text: string | null; // 46A
  additional_conditions_text: string | null; // 47A
  charges: string | null; // 71D
  presentation_days: number; // 48
  presentation_text: string | null; // 48
  confirmation: string | null; // 49
  reimbursing_bank: string | null; // 53a
  advise_through: string | null; // 57a
  instructions: string | null; // 78
  sender_to_receiver: string | null; // 72Z
  tags: Record<string, string>;
  documents: DocumentClause[];
  conditions: ConditionClause[];
  warnings: string[];
}

/* ---------------------------------------------------------------- tag splitting */

const TAG_LINE = /^:(\d{2}[A-Z]?):(.*)$/;
const BLOCK4 = /\{4:\s*([\s\S]*?)\s*-\}/;
const DATE6 = /^(\d{2})(\d{2})(\d{2})/;
const AMOUNT = /^([A-Z]{3})\s*(\d[\d,.]*)$/;
const TOLERANCE = /^(\d{1,2})\s*\/\s*(\d{1,2})$/;

/** `{tag: value}` for block 4 plus warnings (a repeated tag keeps its first value). */
export function splitTags(text: string): { tags: Record<string, string>; warnings: string[] } {
  if (text.length > MAX_TEXT) throw new MT700ParseError("the message is too long");
  let body = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const block = BLOCK4.exec(body);
  if (block) body = block[1];
  const tags: Record<string, string> = {};
  const warnings: string[] = [];
  let current: string | null = null;
  let lines: string[] = [];
  const flush = () => {
    if (current === null) return;
    const value = lines.map((l) => l.trimEnd()).join("\n").trim();
    if (current in tags) warnings.push(`Tag ${current} appears more than once; the first one was used.`);
    else tags[current] = value;
  };
  for (const line of body.split("\n")) {
    const m = TAG_LINE.exec(line.trim());
    if (m) {
      flush();
      current = m[1];
      lines = [m[2]];
    } else if (current !== null) {
      if (line.trim() === "-}" || line.trim() === "-") continue;
      lines.push(line);
    }
  }
  flush();
  if (Object.keys(tags).length === 0) throw new MT700ParseError("no SWIFT tags (like :20:) were found");
  return { tags, warnings };
}

/** The value of tag `number` in any letter option (41A / 41D → "41"). */
function option(tags: Record<string, string>, number: string): string | null {
  for (const key of Object.keys(tags).sort()) {
    if (key.slice(0, 2) === number && (key.length === 2 || /^[A-Z]+$/.test(key.slice(2)))) return tags[key];
  }
  return null;
}

/** "261231" → "2026-12-31"; null when it isn't a real date. */
export function swiftDate(raw: string): string | null {
  const m = DATE6.exec(raw.trim());
  if (!m) return null;
  const y = 2000 + Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** SWIFT amounts use a comma as the decimal mark: "125000,50" → "125000.50". */
export function swiftAmount(raw: string): string | null {
  const text = raw.trim();
  if ((text.match(/,/g)?.length ?? 0) > 1 || (text.includes(",") && text.includes("."))) return null;
  const value = text.replace(",", ".");
  if (!/^\d+(\.\d*)?$/.test(value)) return null;
  return value.endsWith(".") ? value.slice(0, -1) : value;
}

export function shipmentTerm(raw: string | null | undefined): ShipmentTerm | null {
  if (raw === null || raw === undefined) return null;
  const text = raw.trim().toUpperCase();
  if (/^(NOT ALLOWED|PROHIBITED|NOT PERMITTED)/.test(text)) return "not_allowed";
  if (/^(ALLOWED|PERMITTED)/.test(text)) return "allowed";
  if (text.startsWith("CONDITIONAL")) return "conditional";
  return null;
}

function clean(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const v = value.trim();
  return v || null;
}

/* ---------------------------------------------------------------- 46A / 47A clauses */

const ITEM_START = /^\s*(?:\+|\d{1,2}[.)]\s|\(\d{1,2}\)\s?|[-*]\s)/;
const NUMBER_WORDS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, ELEVEN: 11, TWELVE: 12 };
const PLICATE: Record<string, number> = { DUPLICATE: 2, TRIPLICATE: 3, QUADRUPLICATE: 4, QUINTUPLICATE: 5 };
const COUNT = /(?<!\/)\b(\d{1,2}|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE)(?:\s*\(\s*\w+\s*\))?\s+(?:SIGNED\s+|FULL\s+)?(ORIGINALS?|COP(?:Y|IES))\b/g;

const DOC_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ["BC", /BENEFICIARY'?S?'? (?:SIGNED )?(?:CERTIFICATE|STATEMENT|DECLARATION)/],
  ["CI", /COMMERCIAL INVOICES?|\bINVOICES?\b/],
  ["PL", /PACKING LISTS?/],
  ["BL", /BILLS? OF LADING|\bB\/L\b|\bBL\b/],
  ["AWB", /AIR ?WAYBILLS?|\bAWB\b/],
  ["COO", /CERTIFICATES? OF ORIGIN|ORIGIN CERTIFICATE|\bGSP FORM A\b/],
  ["INS", /INSURANCE (?:POLICY|POLICIES|CERTIFICATES?)/],
  ["PHYTO", /PHYTOSANITARY/],
  ["HEALTH", /HEALTH CERTIFICATE/],
  ["FUMIG", /FUMIGATION/],
  ["INSP", /INSPECTION CERTIFICATE/],
  ["COA", /CERTIFICATES? OF ANALYSIS|ANALYSIS CERTIFICATE/],
  ["DGD", /DANGEROUS GOODS (?:DECLARATION|NOTE)/],
  ["SDS", /(?:MATERIAL )?SAFETY DATA SHEETS?|\bM?SDS\b/],
  ["HALAL", /\bHALAL\b/],
  ["SHIPPING_ADVICE", /SHIP(?:MENT|PING) ADVICE/],
  ["DRAFT", /BILLS? OF EXCHANGE|\bDRAFTS?\b/],
];
const PREFERENTIAL = /\bGSP\b|FORM A\b|EUR\.? ?1|PREFERENTIAL|\bFTA\b|\bCEPA\b|\bAIFTA\b/;
const SOFT_CLAUSE = /(?:ISSUED|SIGNED|COUNTERSIGNED|APPROVED|AUTHENTICATED|VERIFIED) BY (?:THE )?APPLICANT|APPLICANT'?S? (?:APPROVAL|SIGNATURE|CONFIRMATION|CONSENT)/;
const ISSUER = /\bISSUED BY ([A-Z0-9 &'./-]+?)(?=,|;|\.(?:\s|$)| CERTIFYING| STATING| SHOWING| INDICATING| EVIDENCING| IN \d| IN [A-Z]+ (?:ORIGINAL|COP)|$)/;
const TO_ORDER = /(?:MADE OUT|CONSIGNED|ISSUED) TO (?:THE )?ORDER(?: OF ([^,;]+?))?(?=,|;|\.(?:\s|$)| MARKED| NOTIFY| SHOWING| AND |$)/;
const NOTIFY = /\bNOTIFY(?:ING)?(?: PARTY)?:? ([^,;]+?)(?=,|;|\.(?:\s|$)| MARKED| SHOWING|$)/;
const FREIGHT = /FREIGHT (PREPAID|COLLECT|PAYABLE AT DESTINATION)/;
const COVERAGE = /(\d{2,3})\s?(?:PCT|PERCENT|%)\s+OF\s+(?:THE\s+)?(CIF|CIP|INVOICE)/;
const ICC = /INSTITUTE CARGO CLAUSES?\s*\(?([ABC])\)?/;

/** One string per item: items start with "+", "1.", "1)", "(1)" or "-". */
export function splitClauses(text: string | null | undefined): string[] {
  if (!text) return [];
  const items: string[][] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (ITEM_START.test(line) || items.length === 0) items.push([line.replace(ITEM_START, "").trim()]);
    else items[items.length - 1].push(line.trim());
  }
  return items.map((parts) => parts.join(" ").trim()).filter(Boolean);
}

/** The document a clause asks for: the earliest document name in it wins (longest on a tie). */
export function documentTypeOf(clause: string): string {
  const text = clause.toUpperCase();
  let best: [number, number, string] | null = null;
  for (const [code, pattern] of DOC_PATTERNS) {
    const m = pattern.exec(text);
    if (m && (best === null || m.index < best[0] || (m.index === best[0] && -m[0].length < best[1]))) best = [m.index, -m[0].length, code];
  }
  if (best === null) return "OTHER";
  if (best[2] === "COO" && PREFERENTIAL.test(text)) return "COO_PREF";
  return best[2];
}

export function mentionedTypes(clause: string): string[] {
  const text = clause.toUpperCase();
  return [...new Set(DOC_PATTERNS.filter(([, p]) => p.test(text)).map(([c]) => c))].sort();
}

const count = (token: string) => (/^\d+$/.test(token) ? Number(token) : NUMBER_WORDS[token]);

export function parseDocumentClause(position: number, clause: string): DocumentClause {
  const text = clause.toUpperCase().replace(/\s+/g, " ");
  let originals: number | null = null;
  let copies: number | null = null;
  for (const hit of text.matchAll(COUNT)) {
    const n = count(hit[1]);
    if (hit[2].startsWith("ORIGINAL")) originals ??= n;
    else copies ??= n;
  }
  const plicate = /\bIN (DUPLICATE|TRIPLICATE|QUADRUPLICATE|QUINTUPLICATE)\b/.exec(text);
  if (plicate && originals === null && copies === null) {
    // ISBP 821 A29: "in duplicate" etc. means at least one original, the rest copies.
    const total = PLICATE[plicate[1]];
    originals = 1;
    copies = total - 1;
  }
  let fullSet = text.includes("FULL SET");
  const fraction = /\b(\d)\/(\d)\b/.exec(text);
  if (fraction && Number(fraction[1]) <= Number(fraction[2])) {
    // "2/3 original B/L": two of the three originals issued.
    fullSet = fullSet || fraction[1] === fraction[2];
    originals = originals || Number(fraction[1]);
  }
  const fields: Record<string, string | boolean | number> = {};
  let m: RegExpExecArray | null;
  if ((m = TO_ORDER.exec(text))) fields.consignee = m[1] ? `TO ORDER OF ${m[1].trim()}` : "TO ORDER";
  if ((m = NOTIFY.exec(text))) fields.notify = m[1].trim();
  if ((m = FREIGHT.exec(text))) fields.freight = m[1];
  if (text.includes("CLEAN ON BOARD") || text.includes("CLEAN SHIPPED ON BOARD")) fields.clean_on_board = true;
  if (text.includes("BLANK ENDORSED") || text.includes("ENDORSED IN BLANK")) fields.endorsement = "blank";
  if ((m = COVERAGE.exec(text))) {
    fields.coverage_pct = Number(m[1]);
    fields.coverage_basis = m[2];
  }
  if ((m = ICC.exec(text))) fields.cargo_clauses = m[1];
  const issuer = ISSUER.exec(text);
  return {
    position,
    document_type_code: documentTypeOf(text),
    originals,
    copies,
    full_set: fullSet,
    issuer: issuer ? issuer[1].trim() : null,
    required_fields: fields,
    is_risky: SOFT_CLAUSE.test(text),
    raw_clause: clause,
  };
}

type Reader = (m: RegExpExecArray) => Record<string, string | boolean | number>;
/** (kind, pattern, params from the match, risky). The first pattern that matches wins. */
const CONDITIONS: readonly (readonly [LCConditionKind, RegExp, Reader, boolean])[] = [
  ["applicant_controlled", SOFT_CLAUSE, () => ({}), true],
  ["discrepancy_fee", /DISCREPAN\w*[^.]*?\b([A-Z]{3})\s?(\d[\d,]*(?:\.\d+)?)/, (m) => ({ currency: m[1], amount: m[2].replace(/,/g, "") }), false],
  ["discrepancy_fee", /\b([A-Z]{3})\s?(\d[\d,]*(?:\.\d+)?)[^.]*?DISCREPAN/, (m) => ({ currency: m[1], amount: m[2].replace(/,/g, "") }), false],
  ["must_show_field", /(?:BEAR|SHOW|INDICATE|MENTION|QUOTE)\w*\b[^.]*?\b(?:L\/C|LC|CREDIT)\s*(?:NO\b|NUMBER)/, () => ({ field: "lc.number" }), false],
  ["docs_before_issue_date", /DOCUMENTS? (?:DATED|ISSUED) (?:PRIOR TO|BEFORE|EARLIER THAN)[^.]*?(NOT )?ACCEPTABLE/, (m) => ({ acceptable: m[1] === undefined }), false],
  ["third_party_documents", /THIRD PARTY DOCUMENTS? (?:ARE |IS )?(NOT )?ACCEPTABLE/, (m) => ({ acceptable: m[1] === undefined }), false],
  ["vessel_age", /VESSEL[^.]*?(?:NOT (?:MORE|OLDER) THAN|LESS THAN|MAXIMUM) (\d{1,2}) YEARS/, (m) => ({ max_years: Number(m[1]) }), true],
  ["quantity_tolerance", /(?:\+\/-|PLUS\/MINUS|MORE OR LESS)\s?(\d{1,2})\s?(?:PCT|PERCENT|%)[^.]*QUANTIT/, (m) => ({ pct: Number(m[1]) }), false],
  ["language", /\bIN (?:THE )?([A-Z]+) LANGUAGE\b|MUST BE (?:ISSUED )?IN ([A-Z]+)\b/, (m) => ({ language: m[1] ?? m[2] }), false],
  ["not_acceptable", /(SHORT FORM|BLANK BACK|CHARTER PARTY|HOUSE|FORWARDER'?S?)[^.]*?NOT ACCEPTABLE/, (m) => ({ what: m[1] }), false],
];

export function parseConditionClause(position: number, clause: string): ConditionClause {
  const text = clause.toUpperCase().replace(/\s+/g, " ");
  const allDocs = /\bALL DOCUMENTS?\b|\bEACH DOCUMENT\b/.test(text);
  const mentioned = mentionedTypes(text);
  const appliesTo = allDocs ? ["ALL"] : mentioned.length ? mentioned : ["ALL"];
  let kind: LCConditionKind = "other";
  let params: Record<string, string | boolean | number> = {};
  let risky = false;
  for (const [candidate, pattern, read, isRisky] of CONDITIONS) {
    const m = pattern.exec(text);
    if (m) {
      kind = candidate;
      params = read(m);
      risky = isRisky;
      break;
    }
  }
  return { position, applies_to: appliesTo, kind, params, is_risky: risky, raw_clause: clause };
}

/* ---------------------------------------------------------------- MT700 */

function presentationDays(raw: string | null | undefined): number {
  if (!raw) return UCP_DEFAULT_PRESENTATION_DAYS;
  const m = /\d{1,3}/.exec(raw);
  return m ? Number(m[0]) : UCP_DEFAULT_PRESENTATION_DAYS;
}

export function parseMt700(text: string): ParsedLC {
  const { tags, warnings } = splitTags(text);
  const lcNumber = clean(tags["20"]);
  if (!lcNumber) throw new MT700ParseError("tag :20: (documentary credit number) is missing");
  const raw31d = tags["31D"];
  const expiry = raw31d !== undefined ? swiftDate(raw31d) : null;
  if (raw31d === undefined || expiry === null) throw new MT700ParseError("tag :31D: (date and place of expiry) is missing or not YYMMDD");
  const raw32b = (tags["32B"] ?? "").replace(/\s+/g, "");
  const am = AMOUNT.exec(raw32b);
  const amount = am ? swiftAmount(am[2]) : null;
  if (!am || amount === null) throw new MT700ParseError("tag :32B: (currency and amount) is missing or malformed");
  let plus = "0";
  let minus = "0";
  if ("39A" in tags) {
    const tol = TOLERANCE.exec(tags["39A"].trim());
    if (tol) {
      plus = String(Number(tol[1]));
      minus = String(Number(tol[2]));
    } else warnings.push("Tag 39A isn't in the nn/nn form; no tolerance was applied.");
  }
  const issue = "31C" in tags ? swiftDate(tags["31C"]) : null;
  if ("31C" in tags && issue === null) warnings.push("Tag 31C isn't a YYMMDD date.");
  const latest = "44C" in tags ? swiftDate(tags["44C"]) : null;
  if ("44C" in tags && latest === null) warnings.push("Tag 44C isn't a YYMMDD date.");
  if ("44C" in tags && "44D" in tags) warnings.push("Both 44C and 44D are present; SWIFT allows only one.");
  const partial = shipmentTerm(tags["43P"]);
  const tranship = shipmentTerm(tags["43T"]);
  for (const [tag, value] of [["43P", partial], ["43T", tranship]] as const) {
    if (tag in tags && value === null) warnings.push(`Tag ${tag} isn't ALLOWED, NOT ALLOWED or CONDITIONAL.`);
  }
  const docsText = clean(tags["46A"]);
  const condText = clean(tags["47A"]);
  return {
    lc_number: lcNumber,
    sequence: clean(tags["27"]),
    form: clean(tags["40A"]),
    issue_date: issue,
    applicable_rules: clean(tags["40E"]),
    expiry_date: expiry,
    expiry_place: clean(raw31d.slice(6)),
    issuing_bank: clean(option(tags, "51") ?? option(tags, "52")),
    applicant: clean(tags["50"]),
    beneficiary: clean(tags["59"]),
    currency: am[1],
    amount,
    tolerance_plus_pct: plus,
    tolerance_minus_pct: minus,
    additional_amounts: clean(tags["39C"]),
    available_with_by: clean(option(tags, "41")),
    draft_terms: clean(tags["42C"]),
    drawee: clean(tags["42A"] ?? tags["42D"]),
    mixed_payment: clean(tags["42M"]),
    deferred_payment: clean(tags["42P"]),
    partial_shipments: partial,
    partial_shipments_text: clean(tags["43P"]),
    transhipment: tranship,
    transhipment_text: clean(tags["43T"]),
    place_of_receipt: clean(tags["44A"]),
    port_of_loading: clean(tags["44E"]),
    port_of_discharge: clean(tags["44F"]),
    final_destination: clean(tags["44B"]),
    latest_shipment_date: latest,
    shipment_period: clean(tags["44D"]),
    goods_description: clean(tags["45A"]),
    documents_required_text: docsText,
    additional_conditions_text: condText,
    charges: clean(tags["71D"]),
    presentation_days: presentationDays(tags["48"]),
    presentation_text: clean(tags["48"]),
    confirmation: clean(tags["49"]),
    reimbursing_bank: clean(option(tags, "53")),
    advise_through: clean(option(tags, "57")),
    instructions: clean(tags["78"]),
    sender_to_receiver: clean(tags["72Z"]),
    tags,
    documents: splitClauses(docsText).map((c, i) => parseDocumentClause(i + 1, c)),
    conditions: splitClauses(condText).map((c, i) => parseConditionClause(i + 1, c)),
    warnings,
  };
}

/** `parseMt700` that answers the reason instead of throwing (live preview while pasting). */
export function tryParseMt700(text: string): { ok: true; value: ParsedLC } | { ok: false; reason: string } {
  try {
    return { ok: true, value: parseMt700(text) };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/* ---------------------------------------------------------------- MT707 (amendments) */

export type AmendmentValue = string | number;

export interface ParsedAmendment {
  number: number | null; // 26E
  date_of_amendment: string | null; // 30
  /** LC field names → new values (dates ISO, decimals as strings, terms as ShipmentTerm). */
  updates: Record<string, AmendmentValue>;
  amount_increase: string | null; // 32B
  amount_decrease: string | null; // 33B
  unsupported: string[];
  tags: Record<string, string>;
}

const REPALL = /^\/REPALL\/\s*/i;
const TEXT_UPDATES: Record<string, string> = { "44A": "place_of_receipt", "44E": "port_of_loading", "44F": "port_of_discharge", "44B": "final_destination", "44D": "shipment_period", "49": "confirmation", "71D": "charges" };
const REPLACE_ALL: Record<string, string> = { "45B": "goods_description", "46B": "documents_required_text", "47B": "additional_conditions_text" };
const IGNORED = new Set(["20", "21", "23", "26E", "27", "30", "31C", "52A", "52D", "50B", "22A", "72Z", "59"]);

export function parseMt707(text: string): ParsedAmendment {
  const { tags } = splitTags(text);
  const updates: Record<string, AmendmentValue> = {};
  const unsupported: string[] = [];
  let increase: string | null = null;
  let decrease: string | null = null;
  for (const tag of Object.keys(tags).sort()) {
    const value = tags[tag].trim();
    if (tag === "31E" || tag === "31D") {
      const expiry = swiftDate(value);
      if (expiry === null) throw new MT700ParseError(`tag :${tag}: isn't a YYMMDD date`);
      updates.expiry_date = expiry;
      if (tag === "31D" && value.slice(6).trim()) updates.expiry_place = value.slice(6).trim();
    } else if (tag === "32B" || tag === "33B") {
      const m = AMOUNT.exec(value.replace(/\s+/g, ""));
      const amount = m ? swiftAmount(m[2]) : null;
      if (!m || amount === null) throw new MT700ParseError(`tag :${tag}: isn't a currency and amount`);
      if (tag === "32B") increase = amount;
      else decrease = amount;
      updates.currency = m[1];
    } else if (tag === "39A") {
      const tol = TOLERANCE.exec(value);
      if (!tol) throw new MT700ParseError("tag :39A: isn't in the nn/nn form");
      updates.tolerance_plus_pct = String(Number(tol[1]));
      updates.tolerance_minus_pct = String(Number(tol[2]));
    } else if (tag === "44C") {
      const latest = swiftDate(value);
      if (latest === null) throw new MT700ParseError("tag :44C: isn't a YYMMDD date");
      updates.latest_shipment_date = latest;
    } else if (tag === "43P" || tag === "43T") {
      const term = shipmentTerm(value);
      if (term === null) throw new MT700ParseError(`tag :${tag}: isn't ALLOWED, NOT ALLOWED or CONDITIONAL`);
      const name = tag === "43P" ? "partial_shipments" : "transhipment";
      updates[name] = term;
      updates[`${name}_text`] = value;
    } else if (tag === "48") {
      updates.presentation_days = presentationDays(value);
      updates.presentation_text = value;
    } else if (tag in TEXT_UPDATES) {
      updates[TEXT_UPDATES[tag]] = value;
    } else if (tag in REPLACE_ALL) {
      if (REPALL.test(value)) updates[REPLACE_ALL[tag]] = value.replace(REPALL, "").trim();
      else unsupported.push(tag); // /ADD/ and /DELETE/ need a person to apply
    } else if (!IGNORED.has(tag)) {
      unsupported.push(tag);
    }
  }
  const n = (tags["26E"] ?? "").trim();
  return {
    number: /^\d+$/.test(n) ? Number(n) : null,
    date_of_amendment: "30" in tags ? swiftDate(tags["30"]) : null,
    updates,
    amount_increase: increase,
    amount_decrease: decrease,
    unsupported,
    tags,
  };
}
