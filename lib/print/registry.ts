/**
 * The print registry: kind → layout component, typed data shape and synthetic samples. The preview route, the
 * gallery and tests all go through it, so a new layout is one entry here plus its component and samples.
 */
import type { ComponentType } from "react";
import { BankCoveringLetter } from "@/components/print/layouts/bank-covering-letter";
import { BankLetter } from "@/components/print/layouts/bank-letter";
import { BeneficiaryCertificate } from "@/components/print/layouts/beneficiary-certificate";
import { BillOfExchange } from "@/components/print/layouts/bill-of-exchange";
import { CertificateOfAnalysis } from "@/components/print/layouts/certificate-of-analysis";
import { CertificateOfOrigin } from "@/components/print/layouts/certificate-of-origin";
import { ChaAuthority } from "@/components/print/layouts/cha-authority";
import { CommercialInvoice } from "@/components/print/layouts/commercial-invoice";
import { CustomsInvoice } from "@/components/print/layouts/customs-invoice";
import { DgDeclaration } from "@/components/print/layouts/dg-declaration";
import { InsuranceDeclaration } from "@/components/print/layouts/insurance-declaration";
import { Labels } from "@/components/print/layouts/labels";
import { NonHazardousDeclaration } from "@/components/print/layouts/non-hazardous-declaration";
import { PackingList } from "@/components/print/layouts/packing-list";
import { ProformaInvoice } from "@/components/print/layouts/proforma-invoice";
import { PurchaseOrder } from "@/components/print/layouts/purchase-order";
import { Quotation } from "@/components/print/layouts/quotation";
import type { BuildFlow, LayoutProps } from "@/components/print/layouts/shared";
import { ShipmentAdvice } from "@/components/print/layouts/shipment-advice";
import { ShippingInstructions } from "@/components/print/layouts/shipping-instructions";
import { Vgm } from "@/components/print/layouts/vgm";
import { KIND_META, type KindMeta } from "./kinds";
import { samplesOf } from "./samples";
import { PRINT_KINDS, type PrintKind, type PrintSample } from "./types";

export interface RegistryEntry<K extends PrintKind> {
  meta: KindMeta;
  Component: ComponentType<LayoutProps<K>> & { build: BuildFlow<K> };
  samples: PrintSample<K>[];
}

type Registry = { [K in PrintKind]: RegistryEntry<K> };

function entry<K extends PrintKind>(kind: K, Component: RegistryEntry<K>["Component"]): RegistryEntry<K> {
  return { meta: KIND_META[kind], Component, samples: samplesOf(kind) as unknown as PrintSample<K>[] };
}

export const PRINT_REGISTRY: Registry = {
  quotation: entry("quotation", Quotation),
  "proforma-invoice": entry("proforma-invoice", ProformaInvoice),
  "purchase-order": entry("purchase-order", PurchaseOrder),
  "commercial-invoice": entry("commercial-invoice", CommercialInvoice),
  "packing-list": entry("packing-list", PackingList),
  "shipping-instructions": entry("shipping-instructions", ShippingInstructions),
  vgm: entry("vgm", Vgm),
  "bill-of-exchange": entry("bill-of-exchange", BillOfExchange),
  "bank-covering-letter": entry("bank-covering-letter", BankCoveringLetter),
  "beneficiary-certificate": entry("beneficiary-certificate", BeneficiaryCertificate),
  "shipment-advice": entry("shipment-advice", ShipmentAdvice),
  "certificate-of-origin": entry("certificate-of-origin", CertificateOfOrigin),
  "non-hazardous-declaration": entry("non-hazardous-declaration", NonHazardousDeclaration),
  "cha-authority": entry("cha-authority", ChaAuthority),
  "dg-declaration": entry("dg-declaration", DgDeclaration),
  "insurance-declaration": entry("insurance-declaration", InsuranceDeclaration),
  "certificate-of-analysis": entry("certificate-of-analysis", CertificateOfAnalysis),
  "customs-invoice": entry("customs-invoice", CustomsInvoice),
  labels: entry("labels", Labels),
  "bank-letter": entry("bank-letter", BankLetter),
};

export function registryEntry<K extends PrintKind>(kind: K): RegistryEntry<K> {
  return PRINT_REGISTRY[kind] as RegistryEntry<K>;
}

export const REGISTRY_KINDS: readonly PrintKind[] = PRINT_KINDS;
