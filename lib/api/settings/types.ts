import type { Money } from "@/lib/api/core/types";

/** Roles from backend brief §5 (owner, admin, ops, finance, viewer) plus `docs` for documentation desks. */
export type RoleKey = "owner" | "admin" | "ops" | "docs" | "finance" | "viewer";

export interface RoleInfo {
  key: RoleKey;
  label: string;
  /** What the role can approve, in plain words. */
  can: string;
}

export const ROLES: RoleInfo[] = [
  { key: "owner", label: "Owner", can: "Everything, including billing and automations" },
  { key: "admin", label: "Admin", can: "Everything except billing" },
  { key: "ops", label: "Logistics lead", can: "Approve messages, bookings and documents" },
  { key: "docs", label: "Documentation", can: "Approve documents; drafts messages only" },
  { key: "finance", label: "Accounts", can: "Payments, realisation and incentives" },
  { key: "viewer", label: "Viewer", can: "Read only" },
];

export function roleInfo(key: RoleKey): RoleInfo {
  return ROLES.find((r) => r.key === key) ?? ROLES[ROLES.length - 1];
}

/** `GET /me` */
export interface Me {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: RoleKey;
}

/** One tax / trade identifier a country pack asks for (e.g. IN → GSTIN, AE → TRN, US → EIN). */
export interface TaxIdField {
  key: string;
  label: string;
  /** Regular expression source the value must match. */
  pattern: string;
  placeholder: string;
  hint?: string;
  required: boolean;
}

/** Country-pack reference data that shapes company forms. Served by `GET /country-packs`. */
export interface CountryPack {
  code: string;
  name: string;
  currency: string;
  time_zone: string;
  /** 1 = January. India's financial year starts in April (4). */
  fiscal_year_start_month: number;
  tax_ids: TaxIdField[];
  ports: { code: string; name: string }[];
  data_region: string;
}

export interface SecuritySettings {
  data_region: string;
  two_step: "required" | "optional";
  sso: "planned" | "on" | "off";
  model_training: "never";
  session_timeout_hours: number;
}

/** `GET/PATCH /tenant` — the company. */
export interface Tenant {
  id: string;
  legal_name: string;
  trading_name: string;
  country: string;
  tax_ids: Record<string, string>;
  address: string;
  base_currency: string;
  time_zone: string;
  /** UN/LOCODEs */
  main_ports: string[];
  /** Rule-pack ids picked during onboarding. */
  trade_lanes: string[];
  security: SecuritySettings;
}

export type TenantPatch = Partial<Omit<Tenant, "id" | "security">> & { security?: Partial<SecuritySettings> };

export interface TeamUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: RoleKey;
  status: "active" | "invited";
}

export interface InviteInput {
  email: string;
  name?: string;
  role: RoleKey;
}

export type ApprovalKind = "messages" | "documents" | "bookings" | "payments";

export const APPROVAL_KINDS: { key: ApprovalKind; label: string }[] = [
  { key: "messages", label: "Messages" },
  { key: "documents", label: "Documents" },
  { key: "bookings", label: "Bookings" },
  { key: "payments", label: "Payments" },
];

/** `GET/PUT /approval-limits` — what each role may approve, and up to what value. */
export interface ApprovalLimit {
  role: RoleKey;
  kinds: ApprovalKind[];
  /** Highest shipment / payment value the role may approve alone. `null` = no limit. */
  max_value: Money | null;
}

export type YearFormat = "none" | "yy" | "yyyy" | "fy";

/** `GET/PUT /numbering-series` */
export interface NumberingSeries {
  id: string;
  document: string;
  prefix: string;
  year_format: YearFormat;
  separator: "/" | "-";
  padding: number;
  next_number: number;
  /** Highest number already issued; the next number must be above it. */
  last_used: number;
  reset: "yearly" | "never";
}

export type AuditActor = "ai" | "person" | "system";

export interface AuditEntry {
  id: string;
  at: string;
  actor: AuditActor;
  actor_name: string | null;
  action: string;
  shipment_ref: string | null;
  approved_by: string | null;
}

export type ExportKind = "everything" | "shipments" | "documents" | "audit";

/** `POST /exports` */
export interface ExportRequest {
  id: string;
  kind: ExportKind;
  status: "queued";
  requested_at: string;
  email: string;
}

/** `GET /billing` */
export interface Billing {
  plan: string;
  price: Money;
  renews_at: string;
  shipments_used: number;
  shipments_included: number;
  ai_usage: string;
  invoices: { id: string; number: string; issued_at: string; amount: Money }[];
}
