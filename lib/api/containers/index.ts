/**
 * Containers and cargo allocation (Group H: SHP-03e, SHP-09, SHP-10), ISO 6346 numbers and size/types.
 *
 *   import { useContainers, useAddContent, validateContainerNumber, allocationByLine } from "@/lib/api/containers";
 */
export type * from "./types";
export type { ContainersApi } from "./api";
export { httpContainersApi } from "./api";
export { mockContainersApi, registerContainerMocks } from "./mock";
export { containersApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
