"use client";

/**
 * Lookups the risk, claims and share-link forms need from other domains: parties (screen a party, a claim's
 * counterparty), shipments (a claim's or a declaration's shipment, a share link's shipment) and a shipment's
 * documents (which ones a share link may show). In http mode these are the real, typed endpoints
 * (`list_parties`, `list_shipments`, `list_documents`); in mock mode they read the shared synthetic world the risk
 * and portal mocks are built on, so ids line up with screenings, claims, declarations and links.
 */
import { useQuery } from "@tanstack/react-query";
import { getApiMode } from "@/lib/api/core/config";
import { callOp } from "@/lib/api/core/ops";
import { PARTIES, SHIPMENTS, partyById, shipmentById, type WorldShipment } from "./mock/world";
import { shipmentDocuments } from "./mock/records";

export interface PartyOption {
  id: string;
  name: string;
  country: string;
  roles: string[];
}

export interface ShipmentOption {
  id: string;
  ref: string;
  buyer_id: string | null;
  buyer_name: string | null;
  buyer_country: string | null;
  origin: string | null;
  destination: string | null;
  mode: "sea" | "air" | "road" | null;
  etd: string | null;
  incoterm: string | null;
  goods: string | null;
  sales_order_ref: string | null;
  invoice_ref: string | null;
  buyer_po_ref: string | null;
}

export interface ShipmentDocumentOption {
  id: string;
  shipment_id: string;
  type_label: string;
  number: string | null;
  status: string;
  /** Commercial invoice, insurance certificate: shown only on links that allow prices and values. */
  commercial: boolean;
}

const COMMERCIAL_TYPES = new Set(["commercial_invoice", "proforma_invoice", "insurance_certificate", "insurance_policy"]);

const has = (q: string, ...v: (string | null | undefined)[]) => {
  const s = q.trim().toLowerCase();
  return !s || v.some((x) => x?.toLowerCase().includes(s));
};

function worldShipment(s: WorldShipment): ShipmentOption {
  const b = PARTIES[s.buyer];
  return {
    id: s.id,
    ref: s.ref,
    buyer_id: b.id,
    buyer_name: b.name,
    buyer_country: b.country,
    origin: s.origin.name,
    destination: s.destination.name,
    mode: s.mode,
    etd: s.etd,
    incoterm: s.incoterm,
    goods: s.goods,
    sales_order_ref: s.sales_order_ref,
    invoice_ref: s.invoice_ref,
    buyer_po_ref: s.buyer_po_ref,
  };
}

export async function searchParties(q: string, role?: string): Promise<PartyOption[]> {
  if (getApiMode() === "http") {
    const page = await callOp("list_parties", { query: { q: q || undefined, role: role as never, limit: 20 } });
    const items = "items" in page ? page.items : page.groups.flatMap((g) => g.items);
    return items.map((p) => ({ id: p.id, name: p.display_name || p.legal_name, country: p.country, roles: (p.roles ?? []) as string[] }));
  }
  return Object.values(PARTIES)
    .filter((p) => (!role || p.role === role) && has(q, p.name, p.country))
    .map((p) => ({ id: p.id, name: p.name, country: p.country, roles: [p.role] }));
}

export async function searchShipments(q: string): Promise<ShipmentOption[]> {
  if (getApiMode() === "http") {
    const page = await callOp("list_shipments", { query: { q: q || undefined, limit: 20 } });
    return page.items.map((s) => ({
      id: s.id,
      ref: s.ref,
      buyer_id: s.customer_id ?? null,
      buyer_name: s.customer_name ?? null,
      buyer_country: s.destination_country ?? null,
      origin: s.pol ?? null,
      destination: s.pod ?? null,
      mode: null,
      etd: s.etd ? s.etd.slice(0, 10) : null,
      incoterm: null,
      goods: null,
      sales_order_ref: null,
      invoice_ref: null,
      buyer_po_ref: null,
    }));
  }
  return SHIPMENTS.filter((s) => has(q, s.ref, PARTIES[s.buyer].name, s.destination.name)).map(worldShipment);
}

export async function shipmentDocumentOptions(shipmentId: string): Promise<ShipmentDocumentOption[]> {
  if (getApiMode() === "http") {
    const page = await callOp("list_documents", { query: { shipment_id: shipmentId, limit: 100 } });
    return page.items.map((d) => ({
      id: d.id,
      shipment_id: shipmentId,
      type_label: d.document_type_code.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()),
      number: d.doc_number ?? null,
      status: d.status,
      commercial: COMMERCIAL_TYPES.has(d.document_type_code),
    }));
  }
  return shipmentDocuments(shipmentId).map((d) => ({ id: d.id, shipment_id: d.shipment_id, type_label: d.type_label, number: d.number, status: d.status, commercial: d.commercial }));
}

export function usePartySearch(q: string, role?: string) {
  return useQuery({ queryKey: ["risk-lookups", "parties", q, role ?? ""], queryFn: () => searchParties(q, role), staleTime: 60_000 });
}

export function useShipmentSearch(q: string) {
  return useQuery({ queryKey: ["risk-lookups", "shipments", q], queryFn: () => searchShipments(q), staleTime: 60_000 });
}

export function useShipmentDocumentOptions(shipmentId: string | null | undefined) {
  return useQuery({ queryKey: ["risk-lookups", "documents", shipmentId ?? ""], queryFn: () => shipmentDocumentOptions(shipmentId as string), enabled: !!shipmentId });
}

/** Mock-mode only: a shipment by id from the synthetic world (prefill from a link like `?shipment_id=`). */
export function worldShipmentOption(id: string): ShipmentOption | null {
  const s = shipmentById(id);
  return s ? worldShipment(s) : null;
}

export function worldPartyOption(id: string): PartyOption | null {
  const p = partyById(id);
  return p ? { id: p.id, name: p.name, country: p.country, roles: [p.role] } : null;
}
