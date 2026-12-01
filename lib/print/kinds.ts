/**
 * The twenty print layouts (SCREEN_INVENTORY group U): screen id, gallery group, phase and the backend's compose
 * document type where one exists (`ComposeDocType` in openapi.json).
 */
import type { components } from "@/lib/api/schema";
import type { Paper, PrintKind } from "./types";

export type ComposeDocType = components["schemas"]["ComposeDocType"];
export type PrintGroup = "sales" | "shipping" | "bank" | "compliance";

export interface KindMeta {
  kind: PrintKind;
  /** Screen id, e.g. "PRN-04". */
  screen: string;
  group: PrintGroup;
  phase: "C1" | "C2" | "C3" | "P1";
  compose?: ComposeDocType;
  /** Default paper when the sample doesn't say. */
  paper: Paper;
}

export const KIND_META: Record<PrintKind, KindMeta> = {
  quotation: { kind: "quotation", screen: "PRN-01", group: "sales", phase: "C1", compose: "QUOTATION", paper: "A4" },
  "proforma-invoice": { kind: "proforma-invoice", screen: "PRN-02", group: "sales", phase: "C1", compose: "PI", paper: "A4" },
  "purchase-order": { kind: "purchase-order", screen: "PRN-03", group: "sales", phase: "C1", compose: "SUPPLIER_PO", paper: "A4" },
  "commercial-invoice": { kind: "commercial-invoice", screen: "PRN-04", group: "sales", phase: "C3", compose: "CI", paper: "A4" },
  "packing-list": { kind: "packing-list", screen: "PRN-05", group: "shipping", phase: "C2", compose: "PL", paper: "A4" },
  "shipping-instructions": { kind: "shipping-instructions", screen: "PRN-06", group: "shipping", phase: "C2", compose: "SI", paper: "A4" },
  vgm: { kind: "vgm", screen: "PRN-07", group: "shipping", phase: "C2", compose: "VGM", paper: "A4" },
  "bill-of-exchange": { kind: "bill-of-exchange", screen: "PRN-08", group: "bank", phase: "C3", paper: "A4" },
  "bank-covering-letter": { kind: "bank-covering-letter", screen: "PRN-09", group: "bank", phase: "C3", compose: "LC_COVER", paper: "A4" },
  "beneficiary-certificate": { kind: "beneficiary-certificate", screen: "PRN-10", group: "bank", phase: "C3", paper: "A4" },
  "shipment-advice": { kind: "shipment-advice", screen: "PRN-11", group: "shipping", phase: "C3", paper: "A4" },
  "certificate-of-origin": { kind: "certificate-of-origin", screen: "PRN-12", group: "compliance", phase: "C3", compose: "COO", paper: "A4" },
  "non-hazardous-declaration": { kind: "non-hazardous-declaration", screen: "PRN-13", group: "compliance", phase: "C3", paper: "A4" },
  "cha-authority": { kind: "cha-authority", screen: "PRN-14", group: "compliance", phase: "C3", paper: "A4" },
  "dg-declaration": { kind: "dg-declaration", screen: "PRN-15", group: "compliance", phase: "P1", compose: "DGD", paper: "A4" },
  "insurance-declaration": { kind: "insurance-declaration", screen: "PRN-16", group: "shipping", phase: "P1", compose: "INS", paper: "A4" },
  "certificate-of-analysis": { kind: "certificate-of-analysis", screen: "PRN-17", group: "compliance", phase: "P1", paper: "A4" },
  "customs-invoice": { kind: "customs-invoice", screen: "PRN-18", group: "compliance", phase: "P1", paper: "Letter" },
  labels: { kind: "labels", screen: "PRN-19", group: "shipping", phase: "P1", paper: "A4" },
  "bank-letter": { kind: "bank-letter", screen: "PRN-20", group: "bank", phase: "P1", paper: "A4" },
};

export const PRINT_GROUPS: PrintGroup[] = ["sales", "shipping", "bank", "compliance"];

/** Paper sizes in millimetres. */
export const PAPER_MM: Record<Paper, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  Letter: { w: 215.9, h: 279.4 },
};

/** Page margins in millimetres (top, side, bottom) and the footer band inside the bottom margin. */
export const MARGIN_MM = { top: 14, side: 14, bottom: 12, footer: 7 };
