/**
 * Country-pack terms and the workspace's packs for the patterns (pack-aware filter labels, PackForm),
 * on top of F0 core's lib/packs and the /country-packs hooks.
 */
import { useCountryPacks } from "@/lib/api/me";
import { packTerm as corePackTerm, type PackTerm } from "@/lib/packs";

export type { PackTerm };

/** The pack's word for a term in a country: packTerm("exportDeclaration", "IN") → "Shipping bill". */
export function packTerm(term: string, country?: string | null): string {
  return corePackTerm(country ?? null, term as PackTerm);
}

export interface WorkspacePacks {
  /** The workspace's home country pack ("" while loading → generic terms). */
  home: string;
  enabled: string[];
}

export function useWorkspacePacks(): WorkspacePacks {
  const q = useCountryPacks();
  return { home: q.data?.home ?? "", enabled: q.data?.enabled ?? [] };
}
