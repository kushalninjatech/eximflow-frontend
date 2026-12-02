/**
 * Verified gross mass (Group H: SHP-12): method 1 (weighbridge) and method 2 (sum of parts) per container.
 *
 *   import { useDeclareVgm, computeVgm, vgmProgress } from "@/lib/api/vgm";
 */
export type * from "./types";
export type { VgmApi } from "./api";
export { httpVgmApi } from "./api";
export { mockVgmApi, registerVgmMocks } from "./mock";
export { vgmApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
