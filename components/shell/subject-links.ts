import type { SubjectType } from "@/lib/api/core/keys";

/** Where a record opens. Record pages own their routes; this is the one map every shell surface uses. */
const ROUTE: Record<SubjectType | "approval", (id: string) => string> = {
  party: (id) => `/parties/${id}`,
  product: (id) => `/products/${id}`,
  requirement: (id) => `/sales/enquiries/${id}`,
  quotation: (id) => `/sales/quotations/${id}`,
  sales_order: (id) => `/sales/orders/${id}`,
  purchase_order: (id) => `/purchasing/orders/${id}`,
  shipment: (id) => `/shipments/${id}`,
  document: (id) => `/documents/${id}`,
  letter_of_credit: (id) => `/letters-of-credit/${id}`,
  invoice: (id) => `/payments/invoices/${id}`,
  payment: (id) => `/payments?id=${id}`,
  message_thread: (id) => `/inbox?thread=${id}`,
  task: (id) => `/tasks?id=${id}`,
  company_registration: () => `/settings/registrations`,
  invoice_note: (id) => `/payments/invoices?note=${id}`,
  inward_remittance: (id) => `/payments/receipts?id=${id}`,
  realisation_certificate: (id) => `/payments/realisation?id=${id}`,
  customs_declaration: (id) => `/customs?id=${id}`,
  bank_submission: (id) => `/bank-submissions?id=${id}`,
  price_list: (id) => `/price-lists/${id}`,
  approval: (id) => `/approvals?id=${id}`,
};

export function subjectHref(type: string | null | undefined, id: string | null | undefined): string | null {
  if (!type || !id) return null;
  const fn = ROUTE[type as SubjectType | "approval"];
  return fn ? fn(encodeURIComponent(id)) : null;
}
