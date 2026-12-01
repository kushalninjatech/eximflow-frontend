/**
 * Data shapes for printed documents (group U, PRN-01..PRN-20). One base every document shares (issuer letterhead,
 * number, date, signatory, pack declarations) plus a typed shape per kind. Free text (descriptions, addresses) is
 * data and prints as given; labels and fixed wording come from the document-language catalogue (`print` namespace).
 *
 * Money is a decimal string + ISO currency; quantities carry a unit; dates are ISO `YYYY-MM-DD`.
 */
import type { DocLang } from "./words";

export type { DocLang };
export type Paper = "A4" | "Letter";

export const PRINT_KINDS = [
  "quotation",
  "proforma-invoice",
  "purchase-order",
  "commercial-invoice",
  "packing-list",
  "shipping-instructions",
  "vgm",
  "bill-of-exchange",
  "bank-covering-letter",
  "beneficiary-certificate",
  "shipment-advice",
  "certificate-of-origin",
  "non-hazardous-declaration",
  "cha-authority",
  "dg-declaration",
  "insurance-declaration",
  "certificate-of-analysis",
  "customs-invoice",
  "labels",
  "bank-letter",
] as const;
export type PrintKind = (typeof PRINT_KINDS)[number];

export function isPrintKind(v: string): v is PrintKind {
  return (PRINT_KINDS as readonly string[]).includes(v);
}

// ---------------------------------------------------------------- shared parts

export interface Address {
  lines: string[];
  city: string;
  postcode?: string;
  region?: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
}

/** A registration or tax id as the pack names it: GSTIN, IEC, EORI, EIN, TRN, CNPJ, KRA PIN, MST, VAT… */
export interface TaxId {
  scheme: string;
  value: string;
}

export interface Contact {
  name?: string;
  phone?: string;
  email?: string;
}

export interface PrintParty {
  name: string;
  address: Address;
  taxIds?: TaxId[];
  contact?: Contact;
}

/** The issuing company: the letterhead. */
export interface Issuer extends PrintParty {
  /** Country pack the company files under, e.g. "IN", "EU", "US", "AE", "VN", "BR", "KE". */
  pack: string;
  website?: string;
  /** Two or three letters for the monogram when no logo file is set. */
  monogram: string;
}

export interface Quantity {
  value: string;
  unit: string;
}

export interface Port {
  name: string;
  /** UN/LOCODE, e.g. "INMUN". */
  code?: string;
  country: string;
}

export interface Incoterm {
  code: string;
  place: string;
  version?: string;
}

export type TransportMode = "sea" | "air" | "road" | "rail";

export interface Transport {
  mode: TransportMode;
  pol?: Port;
  pod?: Port;
  finalDestination?: string;
  vessel?: string;
  voyage?: string;
  carrier?: string;
  etd?: string;
  eta?: string;
  blNumber?: string;
  bookingNumber?: string;
}

export interface Container {
  number: string;
  seal: string;
  type: string;
  packages?: number;
  netKg?: string;
  grossKg?: string;
  cbm?: string;
  tareKg?: string;
}

export interface Signatory {
  name: string;
  title: string;
  place: string;
  date: string;
  /** Print the company seal ring next to the signature. */
  seal?: boolean;
  /** For "For <company>" line; defaults to the issuer's name. */
  forCompany?: string;
}

export interface BankDetails {
  beneficiary: string;
  bankName: string;
  bankAddress: string;
  account: string;
  /** IBAN when the account is one. */
  iban?: string;
  swift: string;
  /** National routing: IFSC, ABA, Sort code, BSB, CNAPS… */
  routing?: TaxId;
  intermediary?: { bankName: string; swift: string; account?: string };
}

/** A pack declaration printed on the document: catalogue key `decl.<code>` with its parameters. */
export interface Declaration {
  code: string;
  params?: Record<string, string>;
}

export interface Reference {
  /** Catalogue key under `doc.ref.*`. */
  label: string;
  value: string;
}

export interface DocBase {
  /** Document number, e.g. "CI/26-27/0042". */
  number: string;
  date: string;
  issuer: Issuer;
  /** The buyer's language: the document's default language. */
  lang: DocLang;
  paper: Paper;
  /** Extra references printed in the reference grid (buyer PO, LC, S/O…). */
  references?: Reference[];
  declarations: Declaration[];
  signatory: Signatory;
  /** Short free-text notes printed near the end. */
  notes?: string[];
}

// ---------------------------------------------------------------- commercial documents

export interface TradeLine {
  description: string;
  /** Second line: grade, specification, packing. */
  detail?: string;
  sku?: string;
  hs?: string;
  origin?: string;
  quantity: Quantity;
  unitPrice: string;
  /** Tax rate in percent where the pack prints it per line (IGST, VAT). */
  taxRate?: string;
}

export type ChargeKind = "freight" | "insurance" | "packing" | "discount" | "handling" | "tax" | "advance";

export interface Charge {
  kind: ChargeKind;
  /** Printed label override (catalogue key `doc.charge.<kind>` otherwise). Used for named taxes (IGST, VAT). */
  label?: string;
  /** Percent, printed next to the label. */
  rate?: string;
  /** Signed decimal: discounts and advances are negative. */
  amount: string;
}

export interface CommercialDoc extends DocBase {
  /** The other side: the buyer (quotation, PI, invoices) or the supplier (purchase order). */
  party: PrintParty;
  currency: string;
  lines: TradeLine[];
  charges: Charge[];
  incoterm?: Incoterm;
  transport?: Transport;
  paymentTerms: string;
  /** Totals in words with Indian grouping (INR documents from India). */
  wordsSystem?: "international" | "indian";
  bank?: BankDetails;
  terms?: string[];
}

export interface QuotationData extends CommercialDoc {
  kind: "quotation";
  validUntil: string;
  leadTime: string;
}

export interface ProformaData extends CommercialDoc {
  kind: "proforma-invoice";
  validUntil: string;
  advance?: { rate: string; amount: string };
  /** Details the buyer's bank needs to open an LC in the seller's favour. */
  lcBeneficiary?: { name: string; address: string; advisingBank: string; swift: string };
  consignee?: PrintParty;
}

export interface PurchaseOrderData extends CommercialDoc {
  kind: "purchase-order";
  deliverTo: PrintParty;
  deliveryDate: string;
  quoteRef?: string;
}

export interface CommercialInvoiceData extends CommercialDoc {
  kind: "commercial-invoice";
  consignee: PrintParty;
  notify?: PrintParty;
  countryOfOrigin: string;
  countryOfDestination: string;
  packages: string;
  netKg: string;
  grossKg: string;
  marks?: string;
}

export interface CustomsInvoiceData extends CommercialDoc {
  kind: "customs-invoice";
  /** Destination form variant, e.g. "CA" (Canada Customs Invoice), "generic". */
  variant: "CA" | "generic";
  consignee: PrintParty;
  countryOfOrigin: string;
  countryOfDestination: string;
  relatedParties: boolean;
  /** Valuation statements: what is included in the price. */
  includes: { transport: boolean; insurance: boolean; commissions: boolean; royalties: boolean };
  originalInvoice: string;
}

// ---------------------------------------------------------------- shipping documents

export interface PackingLine {
  description: string;
  detail?: string;
  marks?: string;
  /** "1–40" */
  packageRange: string;
  packageCount: number;
  packageType: string;
  quantity: Quantity;
  netKg: string;
  grossKg: string;
  cbm: string;
  batch?: string;
  container?: string;
}

export interface PackingListData extends DocBase {
  kind: "packing-list";
  buyer: PrintParty;
  consignee: PrintParty;
  invoiceRef: string;
  transport: Transport;
  lines: PackingLine[];
  containers: Container[];
  marks: string;
}

export interface ShippingInstructionsData extends DocBase {
  kind: "shipping-instructions";
  shipper: PrintParty;
  consignee: PrintParty;
  notify: PrintParty;
  carrier: string;
  transport: Transport;
  blType: "original" | "seaway" | "telex";
  originals: number;
  copies: number;
  freight: "prepaid" | "collect";
  freightPayableAt: string;
  goodsDescription: string[];
  marks: string;
  hs: string[];
  containers: Container[];
  totalPackages: string;
  specialInstructions?: string[];
}

export interface VgmData extends DocBase {
  kind: "vgm";
  shipper: PrintParty;
  bookingNumber: string;
  vessel: string;
  voyage: string;
  pol: Port;
  method: 1 | 2;
  weighbridge?: { name: string; certificate: string; date: string };
  containers: (Container & { cargoKg: string; vgmKg: string })[];
  maxGrossKg?: string;
}

export interface ShipmentAdviceData extends DocBase {
  kind: "shipment-advice";
  to: PrintParty;
  audience: "buyer" | "insurer";
  invoiceRef: string;
  lcRef?: string;
  policyRef?: string;
  transport: Transport;
  containers: Container[];
  goods: string;
  value: { amount: string; currency: string };
  packages: string;
  grossKg: string;
}

// ---------------------------------------------------------------- bank documents

export interface BillOfExchangeData extends DocBase {
  kind: "bill-of-exchange";
  amount: string;
  currency: string;
  /** Catalogue key `doc.tenor.<kind>` with days, e.g. sight | days-after-sight | days-after-bl. */
  tenor: { kind: "sight" | "days-after-sight" | "days-after-bl" | "days-after-invoice"; days?: number };
  drawee: PrintParty;
  payee: string;
  lcRef?: { number: string; date: string; bank: string };
  invoiceRef: string;
  /** Which of the set this is: first or second of exchange. */
  copy: "first" | "second";
  wordsSystem?: "international" | "indian";
}

export interface CoveringDocument {
  /** Catalogue key under `doc.docs.*` or free text. */
  name: string;
  originals: number;
  copies: number;
}

export interface BankCoveringLetterData extends DocBase {
  kind: "bank-covering-letter";
  bank: PrintParty;
  collection: "lc" | "dp" | "da";
  drawee: PrintParty;
  collectingBank?: { name: string; swift: string; address: string };
  invoiceRef: string;
  amount: string;
  currency: string;
  lcRef?: string;
  tenor: string;
  documents: CoveringDocument[];
  /** Catalogue keys under `doc.instr.*`. */
  instructions: string[];
  account: string;
  chargesAbroad: "drawee" | "drawer";
}

export interface BeneficiaryCertificateData extends DocBase {
  kind: "beneficiary-certificate";
  lcRef: { number: string; date: string; bank: string };
  invoiceRef: string;
  applicant: PrintParty;
  /** Catalogue keys under `doc.cert.*` with params. */
  statements: Declaration[];
}

export interface BankLetterData extends DocBase {
  kind: "bank-letter";
  variant: "realisation-extension" | "write-off" | "lc-amendment";
  bank: PrintParty;
  account: string;
  subjectRef: string;
  params: Record<string, string>;
  /** LC amendment: field changes requested. */
  changes?: { field: string; from: string; to: string }[];
}

// ---------------------------------------------------------------- compliance documents

export interface OriginItem {
  marks: string;
  packages: string;
  description: string;
  hs: string;
  /** Origin criterion, e.g. "WO", "PE", "CTH", "RVC 40%". */
  criterion: string;
  quantity: Quantity;
  invoiceRef: string;
}

export interface CertificateOfOriginData extends DocBase {
  kind: "certificate-of-origin";
  exporter: PrintParty;
  consignee: PrintParty;
  /** Trade agreement / form, e.g. "Non-preferential", "India–UAE CEPA", "EUR.1". */
  scheme: string;
  issuingBody: string;
  transport: Transport;
  items: OriginItem[];
  countryOfOrigin: string;
  countryOfDestination: string;
}

export interface NonHazardousData extends DocBase {
  kind: "non-hazardous-declaration";
  to: string;
  products: { name: string; cas?: string; hs: string; quantity: Quantity; packing: string }[];
  transport: Transport;
  bookingNumber: string;
  containers: string[];
  invoiceRef: string;
}

export interface ChaAuthorityData extends DocBase {
  kind: "cha-authority";
  broker: PrintParty & { licence: string };
  customsStation: string;
  shipmentRef: string;
  invoiceRef: string;
  /** Catalogue keys under `doc.scope.*`. */
  scope: string[];
  validUntil: string;
}

export interface DgDeclarationData extends DocBase {
  kind: "dg-declaration";
  shipper: PrintParty;
  consignee: PrintParty;
  carrier: string;
  transport: Transport;
  bookingNumber: string;
  containers: Container[];
  goods: {
    un: string;
    properName: string;
    cls: string;
    subsidiary?: string;
    packingGroup: string;
    flashPoint?: string;
    marinePollutant: boolean;
    ems: string;
    packages: string;
    netKg: string;
    grossKg: string;
    limitedQuantity?: boolean;
  }[];
  emergency: { name: string; phone: string };
  packingCertificate: { name: string; place: string; date: string };
}

export interface InsuranceDeclarationData extends DocBase {
  kind: "insurance-declaration";
  insurer: PrintParty;
  policyNumber: string;
  declarationNumber: string;
  insured: string;
  subject: string;
  packages: string;
  transport: Transport;
  invoiceValue: { amount: string; currency: string };
  /** Percent uplift, usually 10. */
  uplift: string;
  clauses: string[];
  claimsPayableAt: string;
}

export interface CoaTest {
  parameter: string;
  method: string;
  unit: string;
  spec: string;
  result: string;
  pass: boolean;
}

export interface CertificateOfAnalysisData extends DocBase {
  kind: "certificate-of-analysis";
  buyer: PrintParty;
  product: string;
  grade: string;
  batch: string;
  quantity: Quantity;
  manufactured: string;
  expiry: string;
  invoiceRef: string;
  tests: CoaTest[];
  analyst: string;
}

export interface LabelsData extends DocBase {
  kind: "labels";
  consignee: PrintParty;
  orderRef: string;
  destination: Port;
  product: string;
  sku: string;
  labels: { from: number; to: number; netKg: string; grossKg: string; batch: string; dims: string }[];
  totalPackages: number;
  handling: ("fragile" | "this-way-up" | "keep-dry" | "no-hooks")[];
  perSheet: 2 | 4 | 6;
}

// ---------------------------------------------------------------- union

export type PrintData =
  | QuotationData
  | ProformaData
  | PurchaseOrderData
  | CommercialInvoiceData
  | PackingListData
  | ShippingInstructionsData
  | VgmData
  | BillOfExchangeData
  | BankCoveringLetterData
  | BeneficiaryCertificateData
  | ShipmentAdviceData
  | CertificateOfOriginData
  | NonHazardousData
  | ChaAuthorityData
  | DgDeclarationData
  | InsuranceDeclarationData
  | CertificateOfAnalysisData
  | CustomsInvoiceData
  | LabelsData
  | BankLetterData;

export type PrintDataOf<K extends PrintKind> = Extract<PrintData, { kind: K }>;

/** A sample in the gallery and the mock adapter: id + the data. */
export interface PrintSample<K extends PrintKind = PrintKind> {
  id: string;
  /** One line for the gallery: "India → Germany, LUT". */
  summary: string;
  data: PrintDataOf<K>;
}
