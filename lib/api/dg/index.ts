/**
 * Dangerous goods declaration (Group H: SHP-20, P1).
 *
 *   import { useDgDeclaration, useFinalizeDgDeclaration, dgDescription, validateDgDeclaration } from "@/lib/api/dg";
 */
export type * from "./types";
export type { DgApi } from "./api";
export { httpDgApi } from "./api";
export { mockDgApi, dgRead } from "./mock";
export { dgApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
