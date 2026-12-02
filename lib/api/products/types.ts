/**
 * Products, HS classification, units, packing and dangerous goods (screen group E, PRD-*).
 * Every type that exists in the contract is the generated one; only P1 resources that are not in
 * openapi.json yet (specifications, approved suppliers) are written by hand and marked MOCK.
 */
import type { OpInit } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";

export type ProductRead = Schema<"ProductRead">;
export type ProductDetail = Schema<"ProductDetail">;
export type ProductCreate = Schema<"ProductCreate">;
export type ProductUpdate = Schema<"ProductUpdate">;
export type ProductDuplicate = Schema<"ProductDuplicate">;
export type ProductCategory = Schema<"ProductCategory">;
export type ProductGroupBy = Schema<"ProductGroupBy">;
export type ProductBoard = Schema<"ProductBoard">;
export type ProductGroup = Schema<"ProductGroup">;
export type ProductImage = Schema<"ProductImageRead">;
export type ProductPage = Schema<"Page_ProductRead_">;

export type ClassificationRead = Schema<"ClassificationRead">;
export type ClassificationWrite = Schema<"ClassificationWrite">;
export type TariffCodeRead = Schema<"TariffCodeRead">;
export type ExportPolicyRead = Schema<"ExportPolicyRead">;
export type IncentiveRateRead = Schema<"IncentiveRateRead">;

export type DGInfoRead = Schema<"DGInfoRead">;
export type DGInfoWrite = Schema<"DGInfoWrite">;

export type ProductUnitsRead = Schema<"ProductUnitsRead">;
export type ProductUnitsWrite = Schema<"ProductUnitsWrite">;
export type UnitConversionRead = Schema<"UnitConversionRead">;
export type UnitConversionWrite = Schema<"UnitConversionWrite">;

export type PackingRead = Schema<"PackingRead">;
export type PackingCreate = Schema<"PackingCreate">;
export type PackingUpdate = Schema<"PackingUpdate">;
export type ContainerFill = Schema<"ContainerFill">;

export type PriceHistoryPage = Schema<"PriceHistoryPage">;
export type PriceHistoryEntry = Schema<"PriceHistoryEntry">;
export type BuyerPriceSummary = Schema<"BuyerPriceSummary">;

/** Reference data the product screens read (owned by lib/api/reference; mock stand-ins live in ./reference). */
export type UnitRead = Schema<"UnitRead">;
export type UnitKind = Schema<"UnitKind">;
export type PackageTypeRead = Schema<"PackageTypeRead">;
export type ImdgClassRead = Schema<"ImdgClassRead">;
export type HsEntryRead = Schema<"HsEntryRead">;
export type HsLevel = Schema<"HsLevel">;
export type TariffLineRead = Schema<"TariffLineRead">;

export type ProductListQuery = NonNullable<OpInit<"list_products">["query"]>;
export type PriceHistoryQuery = NonNullable<OpInit<"get_product_price_history">["query"]>;

/* ---------------- P1 resources not in openapi.json yet (hand-written, MOCK) ---------------- */

/** One specification parameter (PRD-03e, PRD-06); used to generate a certificate of analysis. */
export interface ProductSpec {
  id: string;
  product_id: string;
  parameter: string;
  /** Test method, e.g. "ASTM D1209", "USP <921>". */
  method: string | null;
  unit: string | null;
  /** Numeric limits as decimal strings; either may be open. */
  min_value: string | null;
  max_value: string | null;
  /** A textual requirement when the limit isn't numeric ("Clear, colourless liquid"). */
  text_limit: string | null;
  position: number;
  version: number;
  updated_at: string;
}

export interface ProductSpecWrite {
  parameter: string;
  method?: string | null;
  unit?: string | null;
  min_value?: string | null;
  max_value?: string | null;
  text_limit?: string | null;
}

/** An approved supplier of a product (PRD-03g). */
export interface ProductSupplier {
  id: string;
  product_id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_country: string | null;
  /** Last purchase price per the product's unit. */
  last_price: string | null;
  currency: string | null;
  lead_time_days: number | null;
  moq: string | null;
  unit: string;
  preferred: boolean;
  approved_on: string | null;
  notes: string | null;
  version: number;
  updated_at: string;
}

export interface ProductSupplierWrite {
  supplier_id: string;
  last_price?: string | null;
  currency?: string | null;
  lead_time_days?: number | null;
  moq?: string | null;
  preferred?: boolean;
  approved_on?: string | null;
  notes?: string | null;
}

/** A party reference the mock fixtures use for buyers and suppliers (owned by the parties module). */
export interface PartyRef {
  id: string;
  name: string;
  country: string;
  role: "buyer" | "supplier";
  /** Every role, when the party has more than one. */
  roles?: ("buyer" | "supplier")[];
}
