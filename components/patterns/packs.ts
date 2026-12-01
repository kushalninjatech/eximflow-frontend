/**
 * Country-pack terms and the workspace's packs, as the patterns need them (pack-aware filter labels, PackForm).
 * Terms are pack data (they come from `GET /country-packs/{code}` in production), not UI strings.
 *
 * F0-STANDIN: replace with `lib/packs.ts` (usePacks / packTerm) once F0 core lands it.
 */
import { demoTenant } from "@/lib/auth/session";

/** term key → country code → the country's own name for it. `_` is the neutral term for global views. */
export const PACK_TERMS: Record<string, Record<string, string>> = {
  export_declaration: {
    _: "Export declaration",
    IN: "Shipping bill",
    US: "Electronic export information (EEI)",
    DE: "Export declaration (MRN)",
    NL: "Export declaration (MRN)",
    GB: "Export declaration (CDS)",
    AE: "Export declaration",
    BR: "DU-E",
    KE: "Export entry (iCMS)",
    VN: "Customs declaration (VNACCS)",
    CN: "Customs declaration form",
  },
  import_declaration: { _: "Import declaration", IN: "Bill of entry", US: "Entry summary (CBP 7501)", DE: "Import declaration (ATLAS)", BR: "DUIMP" },
  tax_id: {
    _: "Tax ID",
    IN: "GSTIN",
    US: "EIN",
    DE: "VAT ID (USt-IdNr.)",
    NL: "VAT number (btw-id)",
    GB: "VAT registration number",
    AE: "TRN",
    BR: "CNPJ",
    KE: "KRA PIN",
    VN: "Tax code (MST)",
    CN: "Unified social credit code",
  },
  trader_id: { _: "Trader registration", IN: "IEC", DE: "EORI", NL: "EORI", GB: "EORI", US: "Filer code", BR: "RADAR", AE: "Customs client code" },
  export_incentive: { _: "Export incentive", IN: "RoDTEP / drawback", BR: "Drawback", KE: "EPZ remission" },
  proceeds_realisation: { _: "Proceeds realisation", IN: "e-BRC", BR: "Câmbio settlement" },
};

export function packTerm(term: string, country?: string | null): string {
  const t = PACK_TERMS[term];
  if (!t) return term;
  return (country && t[country]) || t._ || term;
}

export interface WorkspacePacks {
  /** The workspace's home country pack. */
  home: string;
  enabled: string[];
}

/** Demo workspace: Meridian Exports, India pack at home, trading with several others. */
const DEMO_PACKS: WorkspacePacks = { home: "IN", enabled: ["IN", "US", "DE", "AE", "BR", "KE", "VN"] };

/** F0-STANDIN: the real hook reads `GET /country-packs` (enabled + home) through lib/packs. */
export function useWorkspacePacks(): WorkspacePacks {
  void demoTenant;
  return DEMO_PACKS;
}
