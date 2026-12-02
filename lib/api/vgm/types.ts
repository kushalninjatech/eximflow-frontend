import type { Schema } from "@/lib/api/core/typed";

export type VgmDeclaration = Schema<"VgmDeclarationRead">;
export type VgmDeclare = Schema<"VgmDeclare">;
/** VgmDeclare with `mass_unit` optional (defaults to KGM). */
export type VgmDeclareInput = Omit<VgmDeclare, "mass_unit"> & Partial<Pick<VgmDeclare, "mass_unit">>;
export type VgmDeclarationResult = Schema<"VgmDeclarationResult">;
export type VgmMethod = Schema<"VgmMethod">;
export type VgmMassUnit = Schema<"VgmMassUnit">;
export type VgmSignatory = Schema<"VgmSignatory">;
